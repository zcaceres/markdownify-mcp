import path from "node:path";
import { fileURLToPath } from "node:url";
import {
	convertGitRepo,
	parseGitRepoLimits,
	validateGitRepoRequest,
} from "./git-repo-conversion/verbs.js";
import { createLiveFilesystem } from "./integrations/filesystem/live.js";
import { createLiveMarkitdown } from "./integrations/markitdown/live.js";
import { createLiveNetwork } from "./integrations/network/live.js";
import { createLiveRepomix } from "./integrations/repomix/live.js";
import {
	convertLocalFile,
	parseLocalFileLimits,
	resolveFileAccessPolicy,
	validateLocalFileRequest,
} from "./local-file-conversion/verbs.js";
import {
	retrieveMarkdownFile,
	validateMarkdownRetrievalRequest,
} from "./markdown-retrieval/verbs.js";
import type { Result } from "./shared/types.js";
import {
	convertWebUrl,
	parseWebLimits,
	validateWebRequest,
} from "./web-conversion/verbs.js";

const DEFAULT_PROJECT_ROOT = path.resolve(
	path.dirname(fileURLToPath(import.meta.url)),
	"..",
);

export type LiveMarkdownResult = {
	readonly path?: string;
	readonly text: string;
};

export type LiveFileAccessOptions = {
	readonly env?: Readonly<Record<string, string | undefined>>;
	readonly transport?: "stdio" | "http";
	readonly allowUnrestrictedPaths?: boolean;
};

export type LiveRuntime = {
	readonly convertWeb: (
		tool: string,
		url: unknown,
		env?: Readonly<Record<string, string | undefined>>,
	) => Promise<Result<LiveMarkdownResult, string>>;
	readonly convertLocalFile: (
		tool: string,
		filePath: unknown,
		options?: LiveFileAccessOptions,
	) => Promise<Result<LiveMarkdownResult, string>>;
	readonly convertGitRepo: (
		repoUrl: unknown,
		branch: unknown,
		compress: unknown,
		env?: Readonly<Record<string, string | undefined>>,
	) => Promise<Result<LiveMarkdownResult, string>>;
	readonly retrieveMarkdown: (
		filePath: unknown,
		options?: LiveFileAccessOptions,
	) => Promise<Result<LiveMarkdownResult, string>>;
};

/** Production composition root wiring bounded contexts directly to live adapters (D65). */
export const createLiveRuntime = (
	projectRoot: string = DEFAULT_PROJECT_ROOT,
): LiveRuntime => {
	const network = createLiveNetwork();
	const filesystem = createLiveFilesystem();
	const markitdown = createLiveMarkitdown(projectRoot);
	const repomix = createLiveRepomix(projectRoot);

	return {
		convertWeb: async (tool, url, env = process.env) => {
			const validated = validateWebRequest(tool, url);
			if (!validated.ok) return validated;
			const limits = parseWebLimits(env);
			if (!limits.ok) return limits;
			return convertWebUrl(
				validated.value,
				{
					resolveHost: network.resolveHost,
					fetchWebUrl: network.fetchWebUrl,
					stageTempFile: filesystem.stageTempFile,
					cleanupTempFile: filesystem.cleanupTempFile,
					convertWithMarkitdown: markitdown.convert,
				},
				limits.value,
			);
		},

		convertLocalFile: async (tool, filePath, options = {}) => {
			const env = options.env ?? process.env;
			const validated = validateLocalFileRequest(tool, filePath);
			if (!validated.ok) return validated;
			const policy = resolveFileAccessPolicy(env, filesystem.expandHome, {
				...(options.transport !== undefined
					? { transport: options.transport }
					: {}),
				...(options.allowUnrestrictedPaths !== undefined
					? { allowUnrestrictedPaths: options.allowUnrestrictedPaths }
					: {}),
			});
			if (!policy.ok) return policy;
			const limits = parseLocalFileLimits(env);
			if (!limits.ok) return limits;
			return convertLocalFile(
				validated.value,
				{
					expandHome: filesystem.expandHome,
					resolveRealpath: filesystem.resolveRealpath,
					statFile: filesystem.statFile,
					convertWithMarkitdown: markitdown.convert,
				},
				{
					accessPolicy: policy.value,
					markitdownTimeoutMs: limits.value.markitdownTimeoutMs,
				},
			);
		},

		convertGitRepo: async (repoUrl, branch, compress, env = process.env) => {
			const validated = validateGitRepoRequest(repoUrl, branch, compress);
			if (!validated.ok) return validated;
			const limits = parseGitRepoLimits(env);
			if (!limits.ok) return limits;
			return convertGitRepo(
				validated.value,
				{
					resolveHost: network.resolveHost,
					runRepomix: repomix.run,
				},
				{ repomixTimeoutMs: limits.value.repomixTimeoutMs },
			);
		},

		retrieveMarkdown: async (filePath, options = {}) => {
			const env = options.env ?? process.env;
			const validated = validateMarkdownRetrievalRequest(filePath);
			if (!validated.ok) return validated;
			const policy = resolveFileAccessPolicy(env, filesystem.expandHome, {
				...(options.transport !== undefined
					? { transport: options.transport }
					: {}),
				...(options.allowUnrestrictedPaths !== undefined
					? { allowUnrestrictedPaths: options.allowUnrestrictedPaths }
					: {}),
			});
			if (!policy.ok) return policy;
			return retrieveMarkdownFile(
				validated.value,
				{
					expandHome: filesystem.expandHome,
					resolveRealpath: filesystem.resolveRealpath,
					statFile: filesystem.statFile,
					readTextFile: filesystem.readTextFile,
				},
				{ accessPolicy: policy.value },
			);
		},
	};
};

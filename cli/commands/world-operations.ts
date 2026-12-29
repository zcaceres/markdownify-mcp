import {
	convertGitRepo,
	parseGitRepoLimits,
	validateGitRepoRequest,
} from "../../src/git-repo-conversion/verbs.ts";
import type { LocalFileTool } from "../../src/local-file-conversion/nouns.ts";
import {
	convertLocalFile,
	parseLocalFileLimits,
	resolveFileAccessPolicy,
	validateLocalFileRequest,
} from "../../src/local-file-conversion/verbs.ts";
import {
	retrieveMarkdownFile,
	validateMarkdownRetrievalRequest,
} from "../../src/markdown-retrieval/verbs.ts";
import { ok, type Result } from "../../src/shared/types.ts";
import type { WebUrlTool } from "../../src/web-conversion/nouns.ts";
import {
	convertWebUrl,
	parseWebLimits,
	validateWebRequest,
} from "../../src/web-conversion/verbs.ts";
import type { World } from "../world.ts";

export type WorldFileAccessOptions = {
	readonly transport?: "stdio" | "http";
};

const worldDelimiter = (world: World): string | undefined =>
	world.mode === "mock" ? ":" : undefined;

export const executeWorldWebConversion = async (
	world: World,
	tool: string,
	url: unknown,
): Promise<
	Result<{ readonly tool: WebUrlTool; readonly text: string }, string>
> => {
	const validated = validateWebRequest(tool, url);
	if (!validated.ok) return validated;
	const limits = parseWebLimits(world.env);
	if (!limits.ok) return limits;
	const result = await convertWebUrl(
		validated.value,
		{
			resolveHost: world.network.resolveHost,
			fetchWebUrl: world.network.fetchWebUrl,
			stageTempFile: world.filesystem.stageTempFile,
			cleanupTempFile: world.filesystem.cleanupTempFile,
			convertWithMarkitdown: world.markitdown.convert,
		},
		limits.value,
	);
	if (!result.ok) return result;
	return ok({ tool: validated.value.tool, text: result.value.text });
};

export const executeWorldLocalFileConversion = async (
	world: World,
	tool: string,
	filePath: unknown,
	options: WorldFileAccessOptions = {},
): Promise<
	Result<{ readonly tool: LocalFileTool; readonly text: string }, string>
> => {
	const validated = validateLocalFileRequest(tool, filePath);
	if (!validated.ok) return validated;
	const delimiter = worldDelimiter(world);
	const policy = resolveFileAccessPolicy(
		world.env,
		world.filesystem.expandHome,
		{
			...(options.transport !== undefined
				? { transport: options.transport }
				: {}),
			delimiter,
		},
	);
	if (!policy.ok) return policy;
	const limits = parseLocalFileLimits(world.env);
	if (!limits.ok) return limits;
	const result = await convertLocalFile(
		validated.value,
		{
			expandHome: world.filesystem.expandHome,
			resolveRealpath: world.filesystem.resolveRealpath,
			statFile: world.filesystem.statFile,
			convertWithMarkitdown: world.markitdown.convert,
		},
		{
			accessPolicy: policy.value,
			markitdownTimeoutMs: limits.value.markitdownTimeoutMs,
			pathDelimiter: delimiter,
		},
	);
	if (!result.ok) return result;
	return ok({ tool: validated.value.tool, text: result.value.text });
};

export const executeWorldGitRepoConversion = async (
	world: World,
	repoUrl: unknown,
	branch: string | undefined,
	compress: boolean,
): Promise<Result<{ readonly text: string }, string>> => {
	const validated = validateGitRepoRequest(repoUrl, branch, compress);
	if (!validated.ok) return validated;
	const limits = parseGitRepoLimits(world.env);
	if (!limits.ok) return limits;
	return convertGitRepo(
		validated.value,
		{
			resolveHost: world.network.resolveHost,
			runRepomix: world.repomix.run,
		},
		{ repomixTimeoutMs: limits.value.repomixTimeoutMs },
	);
};

export const executeWorldMarkdownRetrieval = async (
	world: World,
	filePath: unknown,
	options: WorldFileAccessOptions = {},
): Promise<
	Result<{ readonly path: string; readonly text: string }, string>
> => {
	const validated = validateMarkdownRetrievalRequest(filePath);
	if (!validated.ok) return validated;
	const delimiter = worldDelimiter(world);
	const policy = resolveFileAccessPolicy(
		world.env,
		world.filesystem.expandHome,
		{
			...(options.transport !== undefined
				? { transport: options.transport }
				: {}),
			delimiter,
		},
	);
	if (!policy.ok) return policy;
	return retrieveMarkdownFile(
		validated.value,
		{
			expandHome: world.filesystem.expandHome,
			resolveRealpath: world.filesystem.resolveRealpath,
			statFile: world.filesystem.statFile,
			readTextFile: world.filesystem.readTextFile,
		},
		{ accessPolicy: policy.value, pathDelimiter: delimiter },
	);
};

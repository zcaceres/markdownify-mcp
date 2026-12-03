import {
	convertGitRepo,
	parseGitRepoLimits,
	validateGitRepoRequest,
} from "../../src/git-repo-conversion/verbs.ts";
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
import { serverMetadata } from "../../src/mcp-contract/queries.ts";
import { ok } from "../../src/shared/types.ts";
import {
	parseCliInvocation,
	runStandaloneCli,
} from "../../src/standalone-cli/verbs.ts";
import {
	convertWebUrl,
	parseWebLimits,
	validateWebRequest,
} from "../../src/web-conversion/verbs.ts";
import type { Command } from "../command.ts";

export const cli: Command = {
	kind: "domain",
	usage:
		"cli [web <url> | file <path> | repo <url|owner/repo> [--branch <ref>] [--compress] | read <path>] [--json] [--help] [--version]",
	summary: "run the standalone mcp-markdownify CLI against the harness world",
	run: async (args, world) => {
		const version = serverMetadata().version;
		const delimiter = world.mode === "mock" ? ":" : undefined;
		const cwd = world.mode === "mock" ? "/work" : process.cwd();

		const parsed = parseCliInvocation(args);
		const result = await runStandaloneCli(args, {
			version,
			cwd,
			env: world.env,
			convertWeb: async (url) => {
				const validated = validateWebRequest("convert-web-url", url);
				if (!validated.ok) return validated;
				const limits = parseWebLimits(world.env);
				if (!limits.ok) return limits;
				return convertWebUrl(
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
			},
			convertFile: async (filePath) => {
				const validated = validateLocalFileRequest(
					"convert-local-file",
					filePath,
				);
				if (!validated.ok) return validated;
				const policy = resolveFileAccessPolicy(
					world.env,
					world.filesystem.expandHome,
					{ transport: "stdio", delimiter },
				);
				if (!policy.ok) return policy;
				const limits = parseLocalFileLimits(world.env);
				if (!limits.ok) return limits;
				return convertLocalFile(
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
			},
			convertRepo: async (repoUrl, branch, compress) => {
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
			},
			readMarkdown: async (filePath) => {
				const validated = validateMarkdownRetrievalRequest(filePath);
				if (!validated.ok) return validated;
				const policy = resolveFileAccessPolicy(
					world.env,
					world.filesystem.expandHome,
					{ transport: "stdio", delimiter },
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
			},
		});

		if (result.exitCode === 1) {
			return ok(["exit: 1", `stderr: ${result.stderr.trimEnd()}`]);
		}

		if (parsed.ok && parsed.value.kind === "help") {
			return ok(["exit: 0", `stdout: mcp-markdownify v${version} (help)`]);
		}
		if (parsed.ok && parsed.value.kind === "version") {
			return ok(["exit: 0", `stdout: ${result.stdout.trimEnd()}`]);
		}
		if (parsed.ok && "json" in parsed.value && parsed.value.json) {
			return ok(["exit: 0", `stdout: ${result.stdout.trimEnd()}`]);
		}
		if (result.stdout === "") {
			return ok(["exit: 0", "stdout: (empty)"]);
		}
		return ok([
			"exit: 0",
			"stdout:",
			...result.stdout.split("\n").map((line) => `| ${line}`),
		]);
	},
};

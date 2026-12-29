import { serverMetadata } from "../../src/mcp-contract/queries.ts";
import { ok } from "../../src/shared/types.ts";
import {
	parseCliInvocation,
	runStandaloneCli,
} from "../../src/standalone-cli/verbs.ts";
import type { Command } from "../command.ts";
import {
	executeWorldGitRepoConversion,
	executeWorldLocalFileConversion,
	executeWorldMarkdownRetrieval,
	executeWorldWebConversion,
} from "./world-operations.ts";

export const cli: Command = {
	kind: "domain",
	usage:
		"cli [web <url> | file <path> | repo <url|owner/repo> [--branch <ref>] [--compress] | read <path>] [--json] [--help] [--version]",
	summary: "run the standalone mcp-markdownify CLI against the harness world",
	run: async (args, world) => {
		const version = serverMetadata().version;
		const cwd = world.mode === "mock" ? "/work" : process.cwd();

		const parsed = parseCliInvocation(args);
		const result = await runStandaloneCli(args, {
			version,
			cwd,
			env: world.env,
			convertWeb: async (url) => {
				const converted = await executeWorldWebConversion(
					world,
					"convert-web-url",
					url,
				);
				return converted.ok ? ok({ text: converted.value.text }) : converted;
			},
			convertFile: async (filePath) => {
				const converted = await executeWorldLocalFileConversion(
					world,
					"convert-local-file",
					filePath,
					{ transport: "stdio" },
				);
				return converted.ok ? ok({ text: converted.value.text }) : converted;
			},
			convertRepo: (repoUrl, branch, compress) =>
				executeWorldGitRepoConversion(world, repoUrl, branch, compress),
			readMarkdown: (filePath) =>
				executeWorldMarkdownRetrieval(world, filePath, { transport: "stdio" }),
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

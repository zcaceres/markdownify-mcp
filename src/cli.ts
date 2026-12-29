#!/usr/bin/env node

import { createLiveRuntime } from "./live-runtime.js";
import { serverMetadata } from "./mcp-contract/queries.js";
import { runStandaloneCli } from "./standalone-cli/verbs.js";

const formatError = (error: unknown): string =>
	error instanceof Error ? error.message : String(error);

async function main(): Promise<void> {
	process.env.PYTHONUTF8 = "1";
	const runtime = createLiveRuntime();

	const result = await runStandaloneCli(process.argv.slice(2), {
		version: serverMetadata().version,
		cwd: process.cwd(),
		env: process.env,
		convertWeb: (url) => runtime.convertWeb("convert-web-url", url),
		convertFile: (filePath) =>
			runtime.convertLocalFile("convert-local-file", filePath, {
				transport: "stdio",
			}),
		convertRepo: (repoUrl, branch, compress) =>
			runtime.convertGitRepo(repoUrl, branch, compress),
		readMarkdown: (filePath) =>
			runtime.retrieveMarkdown(filePath, { transport: "stdio" }),
	});

	if (result.stdout.length > 0) {
		process.stdout.write(result.stdout);
	}
	if (result.stderr.length > 0) {
		process.stderr.write(result.stderr);
	}
	process.exit(result.exitCode);
}

main().catch((error: unknown) => {
	process.stderr.write(`${formatError(error)}\n`);
	process.exit(1);
});

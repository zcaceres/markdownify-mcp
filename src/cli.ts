#!/usr/bin/env node

import { validateGitRepoRequest } from "./git-repo-conversion/verbs.js";
import {
	resolveFileAccessPolicy,
	validateLocalFileRequest,
} from "./local-file-conversion/verbs.js";
import { Markdownify } from "./Markdownify.js";
import { validateMarkdownRetrievalRequest } from "./markdown-retrieval/verbs.js";
import { serverMetadata } from "./mcp-contract/queries.js";
import { err, ok } from "./shared/types.js";
import { runStandaloneCli } from "./standalone-cli/verbs.js";
import { expandHome } from "./utils.js";
import { validateWebRequest } from "./web-conversion/verbs.js";

const formatError = (error: unknown): string =>
	error instanceof Error ? error.message : String(error);

async function main(): Promise<void> {
	process.env.PYTHONUTF8 = "1";

	const result = await runStandaloneCli(process.argv.slice(2), {
		version: serverMetadata().version,
		cwd: process.cwd(),
		env: process.env,
		convertWeb: async (url) => {
			const validated = validateWebRequest("convert-web-url", url);
			if (!validated.ok) return validated;
			try {
				const md = await Markdownify.toMarkdown({ url: validated.value.url });
				return ok(md);
			} catch (e: unknown) {
				return err(formatError(e));
			}
		},
		convertFile: async (filePath) => {
			const validated = validateLocalFileRequest(
				"convert-local-file",
				filePath,
			);
			if (!validated.ok) return validated;
			const policy = resolveFileAccessPolicy(process.env, expandHome, {
				transport: "stdio",
			});
			if (!policy.ok) return policy;
			try {
				const md = await Markdownify.toMarkdown({
					filePath: validated.value.filePath,
				});
				return ok(md);
			} catch (e: unknown) {
				return err(formatError(e));
			}
		},
		convertRepo: async (repoUrl, branch, compress) => {
			const validated = validateGitRepoRequest(repoUrl, branch, compress);
			if (!validated.ok) return validated;
			try {
				const md = await Markdownify.fromRepo({
					repoUrl: validated.value.repoUrl,
					branch: validated.value.branch,
					compress: validated.value.compress,
				});
				return ok(md);
			} catch (e: unknown) {
				return err(formatError(e));
			}
		},
		readMarkdown: async (filePath) => {
			const validated = validateMarkdownRetrievalRequest(filePath);
			if (!validated.ok) return validated;
			const policy = resolveFileAccessPolicy(process.env, expandHome, {
				transport: "stdio",
			});
			if (!policy.ok) return policy;
			try {
				const md = await Markdownify.get({
					filePath: validated.value.filePath,
				});
				return ok(md);
			} catch (e: unknown) {
				return err(formatError(e));
			}
		},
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

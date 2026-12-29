import { GIT_REPO_TOOLS } from "../../src/git-repo-conversion/nouns.ts";
import { LOCAL_FILE_TOOLS } from "../../src/local-file-conversion/nouns.ts";
import { err, ok } from "../../src/shared/types.ts";
import { WEB_URL_TOOLS } from "../../src/web-conversion/nouns.ts";
import type { Command } from "../command.ts";
import {
	executeWorldGitRepoConversion,
	executeWorldLocalFileConversion,
	executeWorldWebConversion,
} from "./world-operations.ts";

const formatOutput = (tool: string, text: string): readonly string[] => {
	const header = `ok: ${tool} (path: none)`;
	if (text === "") {
		return [header, "(empty)"];
	}
	const bodyLines = text.split("\n").map((line) => `| ${line}`);
	return [header, ...bodyLines];
};

export const convert: Command = {
	kind: "domain",
	usage: "convert <tool> [url|filepath] [--branch=<ref>] [--compress]",
	summary:
		"convert a Web URL, Local File, or Git Repository into a Markdown Result",
	run: async (args, world) => {
		const [tool = "", target, ...rest] = args;

		if ((GIT_REPO_TOOLS as readonly string[]).includes(tool)) {
			let branch: string | undefined;
			let compress = false;
			for (const flag of rest) {
				if (flag.startsWith("--branch=")) {
					branch = flag.slice("--branch=".length);
				} else if (flag === "--compress") {
					compress = true;
				} else {
					return err(`usage: ${convert.usage}`);
				}
			}
			const result = await executeWorldGitRepoConversion(
				world,
				target,
				branch,
				compress,
			);
			if (!result.ok) return err(result.error);
			return ok(formatOutput(tool, result.value.text));
		}

		if (args.length > 2) {
			return err(`usage: ${convert.usage}`);
		}

		if ((LOCAL_FILE_TOOLS as readonly string[]).includes(tool)) {
			const result = await executeWorldLocalFileConversion(world, tool, target);
			if (!result.ok) return err(result.error);
			return ok(formatOutput(result.value.tool, result.value.text));
		}

		if ((WEB_URL_TOOLS as readonly string[]).includes(tool)) {
			const result = await executeWorldWebConversion(world, tool, target);
			if (!result.ok) return err(result.error);
			return ok(formatOutput(result.value.tool, result.value.text));
		}

		return err(`Unknown conversion tool "${tool}"`);
	},
};

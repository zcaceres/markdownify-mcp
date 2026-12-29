import { err, ok } from "../../src/shared/types.ts";
import type { Command } from "../command.ts";
import { executeWorldMarkdownRetrieval } from "./world-operations.ts";

const formatOutput = (
	resolvedPath: string,
	text: string,
): readonly string[] => {
	const header = `ok: get-markdown-file (path: ${resolvedPath})`;
	if (text === "") {
		return [header, "(empty)"];
	}
	const bodyLines = text.split("\n").map((line) => `| ${line}`);
	return [header, ...bodyLines];
};

export const retrieve: Command = {
	kind: "domain",
	usage: "retrieve [filepath]",
	summary: "retrieve an existing local Markdown File into a Markdown Result",
	run: async (args, world) => {
		if (args.length > 1) {
			return err(`usage: ${retrieve.usage}`);
		}
		const [target] = args;
		const result = await executeWorldMarkdownRetrieval(world, target);
		if (!result.ok) return err(result.error);
		return ok(formatOutput(result.value.path, result.value.text));
	},
};

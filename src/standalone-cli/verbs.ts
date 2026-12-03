import path from "node:path";
import { validateConversionLimits } from "../server-config/verbs.js";
import { isAbsoluteOrHomePath } from "../shared/local-access.js";
import { err, ok, type Result } from "../shared/types.js";
import {
	CLI_SUBCOMMANDS,
	type CliExecutionResult,
	type CliInvocation,
	type CliMarkdownResult,
	type CliSubcommand,
} from "./nouns.js";
import { formatCliOutput, formatCliUsage } from "./queries.js";

export type StandaloneCliDeps = {
	readonly version: string;
	readonly cwd: string;
	readonly env: Readonly<Record<string, string | undefined>>;
	readonly convertWeb: (
		url: string,
	) => Promise<Result<CliMarkdownResult, string>>;
	readonly convertFile: (
		filePath: string,
	) => Promise<Result<CliMarkdownResult, string>>;
	readonly convertRepo: (
		repoUrl: string,
		branch: string | undefined,
		compress: boolean,
	) => Promise<Result<CliMarkdownResult, string>>;
	readonly readMarkdown: (
		filePath: string,
	) => Promise<Result<CliMarkdownResult, string>>;
};

const TARGET_LABEL: Readonly<Record<CliSubcommand, string>> = {
	web: "URL",
	file: "path",
	repo: "repository",
	read: "path",
};

const isCliSubcommand = (value: string): value is CliSubcommand =>
	(CLI_SUBCOMMANDS as readonly string[]).includes(value);

/** Parse standalone CLI arguments strictly per subcommand (D60, D63). */
export const parseCliInvocation = (
	argv: readonly string[],
): Result<CliInvocation, string> => {
	if (argv.length === 0) {
		return ok({ kind: "help" });
	}

	// Scan for --help / --version before "--" end-of-options sentinel
	const sentinelIdx = argv.indexOf("--");
	const flagsRegion = sentinelIdx === -1 ? argv : argv.slice(0, sentinelIdx);
	if (flagsRegion.includes("--help")) {
		return ok({ kind: "help" });
	}
	if (flagsRegion.includes("--version")) {
		return ok({ kind: "version" });
	}

	const rawSub = argv[0];
	if (rawSub === undefined || !isCliSubcommand(rawSub)) {
		return err(
			`Unknown command "${rawSub ?? ""}". Supported commands: ${CLI_SUBCOMMANDS.join(", ")}`,
		);
	}

	let json = false;
	let branch: string | undefined;
	let compress = false;
	let afterSentinel = false;
	const positionals: string[] = [];

	for (let i = 1; i < argv.length; i++) {
		const token = argv[i];
		if (token === undefined) continue;

		if (afterSentinel) {
			positionals.push(token);
			continue;
		}
		if (token === "--") {
			afterSentinel = true;
			continue;
		}
		if (token === "--json") {
			json = true;
			continue;
		}
		if (token === "--compress") {
			if (rawSub !== "repo") {
				return err(
					'Flag "--compress" is only supported for the "repo" command',
				);
			}
			compress = true;
			continue;
		}
		if (token === "--branch") {
			if (rawSub !== "repo") {
				return err('Flag "--branch" is only supported for the "repo" command');
			}
			const next = argv[i + 1];
			if (next === undefined || next.startsWith("--")) {
				return err('Missing value for flag "--branch"');
			}
			branch = next;
			i++;
			continue;
		}
		if (token.startsWith("--branch=")) {
			if (rawSub !== "repo") {
				return err('Flag "--branch" is only supported for the "repo" command');
			}
			branch = token.slice("--branch=".length);
			continue;
		}
		if (token.startsWith("-")) {
			return err(`Unknown flag "${token}"`);
		}
		positionals.push(token);
	}

	if (positionals.length === 0) {
		return err(
			`Missing required ${TARGET_LABEL[rawSub]} argument for "${rawSub}"`,
		);
	}
	if (positionals.length > 1) {
		return err(`Unexpected extra argument "${positionals[1]}" for "${rawSub}"`);
	}

	const target = positionals[0] ?? "";
	switch (rawSub) {
		case "web":
			return ok({ kind: "web", url: target, json });
		case "file":
			return ok({ kind: "file", filePath: target, json });
		case "repo":
			return ok({ kind: "repo", repoUrl: target, branch, compress, json });
		case "read":
			return ok({ kind: "read", filePath: target, json });
	}
};

/** Resolve relative local paths against cwd while preserving absolute and ~/ paths (D61). */
export const resolveCliPath = (rawPath: string, cwd: string): string => {
	const trimmed = rawPath.trim();
	if (trimmed === "") {
		return "";
	}
	if (trimmed === "~" || isAbsoluteOrHomePath(trimmed)) {
		return trimmed;
	}
	return path.resolve(cwd, trimmed);
};

const fail = (message: string): CliExecutionResult => ({
	exitCode: 1,
	stdout: "",
	stderr: `${message.replace(/\r?\n/g, " ").trim()}\n`,
});

/** Execute a standalone CLI invocation end to end over injected domain ports (D56, D60..D63). */
export const runStandaloneCli = async (
	argv: readonly string[],
	deps: StandaloneCliDeps,
): Promise<CliExecutionResult> => {
	const parsed = parseCliInvocation(argv);
	if (!parsed.ok) {
		return fail(parsed.error);
	}

	const invocation = parsed.value;
	if (invocation.kind === "help") {
		return {
			exitCode: 0,
			stdout: formatCliUsage(deps.version),
			stderr: "",
		};
	}
	if (invocation.kind === "version") {
		return {
			exitCode: 0,
			stdout: `${deps.version}\n`,
			stderr: "",
		};
	}

	const limitsCheck = validateConversionLimits(deps.env);
	if (!limitsCheck.ok) {
		return fail(limitsCheck.error);
	}

	let outcome: Result<CliMarkdownResult, string>;
	switch (invocation.kind) {
		case "web":
			outcome = await deps.convertWeb(invocation.url);
			break;
		case "file": {
			const resolved = resolveCliPath(invocation.filePath, deps.cwd);
			outcome = await deps.convertFile(resolved);
			break;
		}
		case "repo":
			outcome = await deps.convertRepo(
				invocation.repoUrl,
				invocation.branch,
				invocation.compress,
			);
			break;
		case "read": {
			const resolved = resolveCliPath(invocation.filePath, deps.cwd);
			outcome = await deps.readMarkdown(resolved);
			break;
		}
	}

	if (!outcome.ok) {
		return fail(outcome.error);
	}

	return {
		exitCode: 0,
		stdout: formatCliOutput(outcome.value, invocation.json),
		stderr: "",
	};
};

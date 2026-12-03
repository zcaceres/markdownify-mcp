import { describe, expect, test } from "bun:test";
import { spawnSync } from "node:child_process";
import { realpathSync } from "node:fs";
import { resolve } from "node:path";
import { err, ok } from "../shared/types.js";
import { formatCliOutput, formatCliUsage } from "./queries.js";
import {
	parseCliInvocation,
	resolveCliPath,
	runStandaloneCli,
	type StandaloneCliDeps,
} from "./verbs.js";

describe("parseCliInvocation (CL-1, CL-2, D60, D63)", () => {
	test("handles no-arg, --help, and --version", () => {
		expect(parseCliInvocation([])).toEqual(ok({ kind: "help" }));
		expect(parseCliInvocation(["--help"])).toEqual(ok({ kind: "help" }));
		expect(parseCliInvocation(["repo", "--help"])).toEqual(
			ok({ kind: "help" }),
		);
		expect(parseCliInvocation(["--version"])).toEqual(ok({ kind: "version" }));
	});

	test("parses web, file, repo, read with flags and -- sentinel", () => {
		expect(parseCliInvocation(["web", "https://example.com"])).toEqual(
			ok({ kind: "web", url: "https://example.com", json: false }),
		);
		expect(
			parseCliInvocation(["web", "https://example.com", "--json"]),
		).toEqual(ok({ kind: "web", url: "https://example.com", json: true }));
		expect(parseCliInvocation(["file", "./report.pdf"])).toEqual(
			ok({ kind: "file", filePath: "./report.pdf", json: false }),
		);
		expect(parseCliInvocation(["file", "--", "-weird.pdf"])).toEqual(
			ok({ kind: "file", filePath: "-weird.pdf", json: false }),
		);
		expect(parseCliInvocation(["read", "./notes.md", "--json"])).toEqual(
			ok({ kind: "read", filePath: "./notes.md", json: true }),
		);
		expect(
			parseCliInvocation([
				"repo",
				"octocat/Hello-World",
				"--branch",
				"main",
				"--compress",
				"--json",
			]),
		).toEqual(
			ok({
				kind: "repo",
				repoUrl: "octocat/Hello-World",
				branch: "main",
				compress: true,
				json: true,
			}),
		);
		expect(
			parseCliInvocation(["repo", "--branch=dev", "octocat/Hello-World"]),
		).toEqual(
			ok({
				kind: "repo",
				repoUrl: "octocat/Hello-World",
				branch: "dev",
				compress: false,
				json: false,
			}),
		);
	});

	test("rejects unknown commands, unknown/misplaced flags, missing values, and missing/extra args", () => {
		expect(parseCliInvocation(["unknown", "https://example.com"])).toEqual(
			err(
				'Unknown command "unknown". Supported commands: web, file, repo, read',
			),
		);
		expect(parseCliInvocation(["web"])).toEqual(
			err('Missing required URL argument for "web"'),
		);
		expect(parseCliInvocation(["file"])).toEqual(
			err('Missing required path argument for "file"'),
		);
		expect(parseCliInvocation(["read"])).toEqual(
			err('Missing required path argument for "read"'),
		);
		expect(parseCliInvocation(["repo"])).toEqual(
			err('Missing required repository argument for "repo"'),
		);
		expect(
			parseCliInvocation(["web", "https://example.com", "--bogus"]),
		).toEqual(err('Unknown flag "--bogus"'));
		expect(
			parseCliInvocation(["web", "https://example.com", "--branch", "main"]),
		).toEqual(err('Flag "--branch" is only supported for the "repo" command'));
		expect(parseCliInvocation(["file", "./report.pdf", "--compress"])).toEqual(
			err('Flag "--compress" is only supported for the "repo" command'),
		);
		expect(
			parseCliInvocation(["repo", "octocat/Hello-World", "--branch"]),
		).toEqual(err('Missing value for flag "--branch"'));
		expect(
			parseCliInvocation(["repo", "octocat/Hello-World", "--branch", "--json"]),
		).toEqual(err('Missing value for flag "--branch"'));
		expect(parseCliInvocation(["read", "notes.md", "extra.md"])).toEqual(
			err('Unexpected extra argument "extra.md" for "read"'),
		);
	});
});

describe("resolveCliPath & formatCliOutput (CL-3, CL-7, D61, D62)", () => {
	test("resolves relative paths against cwd while preserving absolute and ~/ paths", () => {
		expect(resolveCliPath("./report.pdf", "/work")).toBe("/work/report.pdf");
		expect(resolveCliPath("../docs/a.md", "/work/sub")).toBe("/work/docs/a.md");
		expect(resolveCliPath("/abs/file.pdf", "/work")).toBe("/abs/file.pdf");
		expect(resolveCliPath("~/notes.md", "/work")).toBe("~/notes.md");
		expect(resolveCliPath("~", "/work")).toBe("~");
		expect(resolveCliPath("   ", "/work")).toBe("");
	});

	test("formats raw Markdown verbatim and --json matching MCP structuredContent", () => {
		expect(formatCliOutput({ text: "# Title\nBody" }, false)).toBe(
			"# Title\nBody",
		);
		expect(formatCliOutput({ text: "" }, false)).toBe("");
		expect(formatCliOutput({ text: "# Title" }, true)).toBe(
			'{"markdown":"# Title"}\n',
		);
		expect(
			formatCliOutput({ path: "/work/notes.md", text: "# Notes\n" }, true),
		).toBe('{"path":"/work/notes.md","markdown":"# Notes\\n"}\n');
		expect(formatCliUsage("2.0.0")).toContain("mcp-markdownify v2.0.0");
	});
});

describe("runStandaloneCli (CL-1..CL-7, D56, D60..D63)", () => {
	const makeDeps = (
		overrides: Partial<StandaloneCliDeps> = {},
	): StandaloneCliDeps => ({
		version: "2.0.0",
		cwd: "/work",
		env: {},
		convertWeb: async (url) => ok({ text: `# Web ${url}` }),
		convertFile: async (filePath) => ok({ text: `# File ${filePath}` }),
		convertRepo: async (repoUrl, branch, compress) =>
			ok({
				text: `# Repo ${repoUrl} branch=${branch ?? "default"} compress=${compress}`,
			}),
		readMarkdown: async (filePath) =>
			ok({ path: filePath, text: `# Read ${filePath}` }),
		...overrides,
	});

	test("executes help/version, fails fast on invalid MD_* limits, and formats stdout/stderr cleanly", async () => {
		const help = await runStandaloneCli(
			["--help"],
			makeDeps({ env: { MD_FETCH_TIMEOUT_MS: "bad" } }),
		);
		expect(help.exitCode).toBe(0);
		expect(help.stdout).toContain("mcp-markdownify v2.0.0");
		expect(help.stderr).toBe("");

		const badEnv = await runStandaloneCli(
			["file", "./report.pdf"],
			makeDeps({ env: { MD_FETCH_TIMEOUT_MS: "bad" } }),
		);
		expect(badEnv).toEqual({
			exitCode: 1,
			stdout: "",
			stderr: 'Invalid MD_FETCH_TIMEOUT_MS "bad": must be a positive integer\n',
		});

		const relFile = await runStandaloneCli(
			["file", "./report.pdf"],
			makeDeps(),
		);
		expect(relFile).toEqual({
			exitCode: 0,
			stdout: "# File /work/report.pdf",
			stderr: "",
		});

		const readJson = await runStandaloneCli(
			["read", "./notes.md", "--json"],
			makeDeps(),
		);
		expect(readJson).toEqual({
			exitCode: 0,
			stdout: '{"path":"/work/notes.md","markdown":"# Read /work/notes.md"}\n',
			stderr: "",
		});

		const failure = await runStandaloneCli(
			["web", "https://example.com", "--json"],
			makeDeps({ convertWeb: async () => err("HTTP 404 Not Found") }),
		);
		expect(failure).toEqual({
			exitCode: 1,
			stdout: "",
			stderr: "HTTP 404 Not Found\n",
		});
	});
});

describe("src/cli.ts real subprocess smoke (CL-1, CL-2, CL-3, CL-5, CL-7)", () => {
	const cliEntry = resolve(import.meta.dir, "..", "cli.ts");
	const sampleDir = resolve(import.meta.dir, "..", "sample-data");

	test("supports --version, --help, relative read/--json, MD_ALLOWED_PATHS, and fail-fast MD_* limits", () => {
		const ver = spawnSync(process.execPath, [cliEntry, "--version"], {
			encoding: "utf-8",
		});
		expect(ver.status).toBe(0);
		expect(ver.stdout.trim()).toBe("2.0.0");
		expect(ver.stderr).toBe("");

		const help = spawnSync(process.execPath, [cliEntry, "--help"], {
			encoding: "utf-8",
		});
		expect(help.status).toBe(0);
		expect(help.stdout).toContain("mcp-markdownify");

		const readRaw = spawnSync(
			process.execPath,
			[cliEntry, "read", "./test.md"],
			{
				cwd: sampleDir,
				encoding: "utf-8",
			},
		);
		expect(readRaw.status).toBe(0);
		expect(readRaw.stdout).toContain("# Test Markdown Sample");
		expect(readRaw.stderr).toBe("");

		const readJson = spawnSync(
			process.execPath,
			[cliEntry, "read", "./test.md", "--json"],
			{ cwd: sampleDir, encoding: "utf-8" },
		);
		expect(readJson.status).toBe(0);
		const parsed = JSON.parse(readJson.stdout) as {
			path: string;
			markdown: string;
		};
		expect(parsed.path).toBe(realpathSync(resolve(sampleDir, "test.md")));
		expect(parsed.markdown).toContain("# Test Markdown Sample");

		const blocked = spawnSync(
			process.execPath,
			[cliEntry, "read", "./test.md"],
			{
				cwd: sampleDir,
				encoding: "utf-8",
				env: { ...process.env, MD_ALLOWED_PATHS: "/nonexistent-allowed-dir" },
			},
		);
		expect(blocked.status).toBe(1);
		expect(blocked.stdout).toBe("");
		expect(blocked.stderr).toContain("outside the allowed directories");

		const badLimit = spawnSync(
			process.execPath,
			[cliEntry, "read", "./test.md"],
			{
				cwd: sampleDir,
				encoding: "utf-8",
				env: { ...process.env, MD_FETCH_TIMEOUT_MS: "bad" },
			},
		);
		expect(badLimit.status).toBe(1);
		expect(badLimit.stdout).toBe("");
		expect(badLimit.stderr).toContain(
			'Invalid MD_FETCH_TIMEOUT_MS "bad": must be a positive integer',
		);
	});
});

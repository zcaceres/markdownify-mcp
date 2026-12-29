import { execFile } from "node:child_process";
import { access } from "node:fs/promises";
import { join } from "node:path";
import { promisify } from "node:util";
import type {
	CaseOutcome,
	E2eMcpTool,
} from "../../src/e2e-verification/nouns.ts";
import { REPOMIX_MAX_BUFFER_BYTES } from "../../src/shared/process.ts";
import {
	type ActiveCliFormFactor,
	envRecord,
	type ProvisionContext,
	type ResolvedAdHocFile,
} from "./driver-shared.ts";

const execFileAsync = promisify(execFile);

const buildCliArgsForTool = (
	tool: E2eMcpTool,
	args: Readonly<Record<string, string | boolean>>,
): { readonly cliArgs: string[]; readonly parseJsonOutput: boolean } => {
	switch (tool) {
		case "youtube-to-markdown":
		case "bing-search-to-markdown":
		case "webpage-to-markdown":
		case "convert-web-url":
			return {
				cliArgs: ["web", String(args.url ?? "")],
				parseJsonOutput: false,
			};
		case "pdf-to-markdown":
		case "image-to-markdown":
		case "audio-to-markdown":
		case "docx-to-markdown":
		case "xlsx-to-markdown":
		case "pptx-to-markdown":
		case "convert-local-file":
			return {
				cliArgs: ["file", "--", String(args.filepath ?? "")],
				parseJsonOutput: false,
			};
		case "git-repo-to-markdown":
		case "convert-git-repo": {
			const cliArgs = ["repo", String(args.url ?? "")];
			if (typeof args.branch === "string" && args.branch.length > 0) {
				cliArgs.push(`--branch=${args.branch}`);
			}
			if (args.compress === true) {
				cliArgs.push("--compress");
			}
			return { cliArgs, parseJsonOutput: false };
		}
		case "get-markdown-file":
			return {
				cliArgs: ["read", "--json", "--", String(args.filepath ?? "")],
				parseJsonOutput: true,
			};
	}
};

const runCliSubprocess = async (
	distCliEntry: string,
	cliArgs: readonly string[],
	env: Record<string, string>,
	timeoutMs: number,
): Promise<{
	readonly exitCode: number;
	readonly stdout: string;
	readonly stderr: string;
	readonly timedOut: boolean;
}> => {
	try {
		const { stdout, stderr } = await execFileAsync(
			"node",
			[distCliEntry, ...cliArgs],
			{
				env,
				timeout: timeoutMs,
				maxBuffer: REPOMIX_MAX_BUFFER_BYTES,
			},
		);
		return { exitCode: 0, stdout, stderr, timedOut: false };
	} catch (error: unknown) {
		const errObj = error as NodeJS.ErrnoException & {
			code?: number | string;
			killed?: boolean;
			signal?: string | null;
			stdout?: string;
			stderr?: string;
		};
		const timedOut = Boolean(errObj.killed && errObj.signal === "SIGTERM");
		const exitCode = typeof errObj.code === "number" ? errObj.code : 1;
		return {
			exitCode,
			stdout: errObj.stdout ?? "",
			stderr:
				errObj.stderr ??
				(error instanceof Error ? error.message : String(error)),
			timedOut,
		};
	}
};

export const provisionCli = async (
	ctx: ProvisionContext,
	distCliEntry: string,
	localAllowedPaths: string,
	adHoc?: ResolvedAdHocFile,
): Promise<ActiveCliFormFactor> => {
	await access(distCliEntry);
	const cliEnv = envRecord({ MD_ALLOWED_PATHS: localAllowedPaths });
	return {
		kind: "cli",
		formFactor: "cli",
		sampleDirPath: ctx.sampleDir,
		...(adHoc ? { adHocTargetPath: adHoc.resolvedPath } : {}),
		runCliContractChecks: async (): Promise<CaseOutcome[]> => {
			const outcomes: CaseOutcome[] = [];
			const sampleMd = join(ctx.sampleDir, "test.md");

			// 1. --version and --help exit 0 cleanly (CL-1, D58)
			const t0 = Date.now();
			const ver = await runCliSubprocess(
				distCliEntry,
				["--version"],
				cliEnv,
				10_000,
			);
			const help = await runCliSubprocess(
				distCliEntry,
				["--help"],
				cliEnv,
				10_000,
			);
			const helpOk =
				ver.exitCode === 0 &&
				ver.stdout.trim().length > 0 &&
				ver.stderr === "" &&
				help.exitCode === 0 &&
				help.stdout.includes("mcp-markdownify") &&
				help.stderr === "";
			outcomes.push({
				formFactor: "cli",
				caseId: "cli-help-version",
				category: "contract",
				tool: "mcp-markdownify",
				status: helpOk ? "PASS" : "FAIL",
				durationMs: Date.now() - t0,
				detail: helpOk
					? `verified --version (${ver.stdout.trim()}) and --help exit 0 cleanly`
					: `version exit=${ver.exitCode} help exit=${help.exitCode}`,
			});

			// 2. Raw read vs --json structured output (CL-5, CL-7, D58)
			const t1 = Date.now();
			const rawRead = await runCliSubprocess(
				distCliEntry,
				["read", sampleMd],
				cliEnv,
				10_000,
			);
			const jsonRead = await runCliSubprocess(
				distCliEntry,
				["read", sampleMd, "--json"],
				cliEnv,
				10_000,
			);
			let jsonMatches = false;
			if (jsonRead.exitCode === 0 && jsonRead.stderr === "") {
				try {
					const parsed = JSON.parse(jsonRead.stdout) as {
						path?: unknown;
						markdown?: unknown;
					};
					jsonMatches =
						typeof parsed.path === "string" &&
						parsed.path.length > 0 &&
						parsed.markdown === rawRead.stdout;
				} catch {
					jsonMatches = false;
				}
			}
			const readOk =
				rawRead.exitCode === 0 &&
				rawRead.stderr === "" &&
				rawRead.stdout.includes("# Test Markdown Sample") &&
				jsonMatches;
			outcomes.push({
				formFactor: "cli",
				caseId: "cli-read-and-json",
				category: "contract",
				tool: "mcp-markdownify",
				status: readOk ? "PASS" : "FAIL",
				durationMs: Date.now() - t1,
				detail: readOk
					? "verified raw verbatim stdout and --json { path, markdown } parity (D58)"
					: `raw exit=${rawRead.exitCode} json exit=${jsonRead.exitCode}`,
			});

			// 3. MD_ALLOWED_PATHS enforcement and fail-fast MD_* limits (CL-2, CL-3, D7, D58)
			const t2 = Date.now();
			const blocked = await runCliSubprocess(
				distCliEntry,
				["read", sampleMd],
				envRecord({ MD_ALLOWED_PATHS: "/nonexistent-allowed-dir" }),
				10_000,
			);
			const badLimit = await runCliSubprocess(
				distCliEntry,
				["read", sampleMd],
				envRecord({
					MD_ALLOWED_PATHS: localAllowedPaths,
					MD_FETCH_TIMEOUT_MS: "bad",
				}),
				10_000,
			);
			const guardsOk =
				blocked.exitCode === 1 &&
				blocked.stdout === "" &&
				blocked.stderr.includes("outside the allowed directories") &&
				badLimit.exitCode === 1 &&
				badLimit.stdout === "" &&
				badLimit.stderr.includes('Invalid MD_FETCH_TIMEOUT_MS "bad"');
			outcomes.push({
				formFactor: "cli",
				caseId: "cli-guards-and-limits",
				category: "transport",
				tool: "mcp-markdownify",
				status: guardsOk ? "PASS" : "FAIL",
				durationMs: Date.now() - t2,
				detail: guardsOk
					? "verified MD_ALLOWED_PATHS containment and fail-fast MD_* startup limits (D7, D58)"
					: `blocked exit=${blocked.exitCode} badLimit exit=${badLimit.exitCode}`,
			});

			return outcomes;
		},
		runCliCase: async (tool, expandedArgs, timeoutMs) => {
			const started = Date.now();
			const { cliArgs, parseJsonOutput } = buildCliArgsForTool(
				tool,
				expandedArgs,
			);
			const run = await runCliSubprocess(
				distCliEntry,
				cliArgs,
				cliEnv,
				timeoutMs,
			);
			if (run.timedOut) {
				return {
					isError: true,
					text: "",
					hasOutputPath: false,
					durationMs: Date.now() - started,
					timedOut: true,
				};
			}
			if (run.exitCode !== 0) {
				return {
					isError: true,
					text: run.stderr.trim() || run.stdout.trim(),
					hasOutputPath: false,
					durationMs: Date.now() - started,
				};
			}
			if (parseJsonOutput) {
				try {
					const parsed = JSON.parse(run.stdout) as {
						path?: unknown;
						markdown?: unknown;
					};
					return {
						isError: false,
						text: typeof parsed.markdown === "string" ? parsed.markdown : "",
						hasOutputPath:
							typeof parsed.path === "string" && parsed.path.length > 0,
						durationMs: Date.now() - started,
					};
				} catch (error) {
					return {
						isError: true,
						text: "",
						hasOutputPath: false,
						durationMs: Date.now() - started,
						transportError: `Invalid --json output from CLI: ${error instanceof Error ? error.message : String(error)}`,
					};
				}
			}
			return {
				isError: false,
				text: run.stdout,
				hasOutputPath: false,
				durationMs: Date.now() - started,
			};
		},
		close: async () => {},
	};
};

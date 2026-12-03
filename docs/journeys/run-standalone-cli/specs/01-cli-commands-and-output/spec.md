# Slice 01: Standalone CLI Commands and Output

Part of the [Run Standalone CLI plan](../../plan.md). Decisions referenced as D# / U# / I# are in
[`REQUIREMENTS.md`](../../../../../REQUIREMENTS.md).

Covers [acceptance criteria](../../acceptance-criteria.md) CL-1, CL-2, CL-3, CL-4, CL-5, CL-6, and CL-7.

## Goal

Build the standalone `mcp-markdownify` local CLI over the shared domain core:

1. Parse CLI invocations (`web <url>`, `file <path>`, `repo <url|owner/repo> [--branch <ref>] [--compress]`,
   `read <path>`, optional `--json` on all four subcommands, `--` end-of-options sentinel, and `--help` / no-arg /
   `--version`) in `src/standalone-cli/verbs.ts`, failing fast on unknown subcommands, unknown or misplaced flags,
   missing flag values, missing or extra positional targets, and invalid `MD_*` conversion limits (**D56, D60, D63**).
2. Resolve relative local file paths against `cwd` (`process.cwd()` in live runs, deterministic `/work` in mock harness)
   and enforce MCP `stdio`-matching `MD_ALLOWED_PATHS` policy (**D6, D21, D24, D61, I2**).
3. Delegate `web`, `file`, `repo`, and `read` directly to `convertWebUrl`, `convertLocalFile`, `convertGitRepo`, and
   `retrieveMarkdownFile` (and `Markdownify` live adapters in `src/cli.ts`), emitting verbatim Markdown or `--json`
   structured output (`{ markdown }` / `{ path, markdown }`) to `stdout` (exit `0`) and concise single-line errors to
   `stderr` with empty `stdout` (exit `1`) (**D14, D16, D17, D26, D27, D28–D31, D49, D50, D62, I1–I4**).
4. Expose `bin["mcp-markdownify"]: "dist/cli.js"` in `package.json`, add `src/cli.ts`, and wire the `cli` command in
   the DD harness (`cli/commands/standalone-cli.ts`).

**Done when:** unit tests (`src/standalone-cli/standalone-cli.test.ts`), real subprocess smoke checks on `src/cli.ts` /
`dist/cli.js`, `bun run lint`, `bun run build`, `bun test`, and
`bun run harness run scenarios/run-standalone-cli/01-cli-commands-and-output.txt` all pass.

## Scope

**In:** `src/standalone-cli/` (`nouns.ts`, `queries.ts`, `verbs.ts`, `standalone-cli.test.ts`), `src/cli.ts`,
`package.json` (`bin["mcp-markdownify"]`), `cli/commands/standalone-cli.ts`, `cli/commands/index.ts`, and
`scenarios/run-standalone-cli/01-cli-commands-and-output.txt`.

**Out:**

- Adding `"cli"` as the 7th Form Factor in `src/e2e-verification/`, `cli/e2e/runner.ts`, CI, and updating `README.md` /
  `site/` — waits for Slice 02 (`02-cli-e2e-form-factor-and-docs`, CL-8).

## Vocabulary

- **CLI User**, **Web URL**, **Local File**, **Git Repository**, **Markdown File**, **Markdown Result** _(derived)_,
  **Allowed Paths**, **File Access Policy** _(derived)_, **Temporary File**, **convert**, **retrieve**, **validate**.

## What it reads and writes

| Payload              | Shape                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| -------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `CliSubcommand`      | `"web" \| "file" \| "repo" \| "read"`                                                                                                                                                                                                                                                                                                                                                                                                      |
| `CliInvocation`      | `{ readonly kind: "help" } \| { readonly kind: "version" } \| { readonly kind: "web"; readonly url: string; readonly json: boolean } \| { readonly kind: "file"; readonly filePath: string; readonly json: boolean } \| { readonly kind: "repo"; readonly repoUrl: string; readonly branch?: string; readonly compress: boolean; readonly json: boolean } \| { readonly kind: "read"; readonly filePath: string; readonly json: boolean }` |
| `CliMarkdownResult`  | `{ readonly path?: string; readonly text: string }`                                                                                                                                                                                                                                                                                                                                                                                        |
| `CliExecutionResult` | `{ readonly exitCode: 0; readonly stdout: string; readonly stderr: "" } \| { readonly exitCode: 1; readonly stdout: ""; readonly stderr: string }`                                                                                                                                                                                                                                                                                         |

## Verbs (`src/standalone-cli/verbs.ts`)

| Function                       | Rule                                                                                                                                                                                                                             | Error                                                                                                                                                                                                                                                                                              |
| ------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `parseCliInvocation(argv)`     | No args or `--help` → `help`; `--version` → `version`; parses `web`, `file`, `repo`, `read`, `--json`, `repo`-only `--branch`/`--compress`, and `--` sentinel (D60, D63)                                                         | `Unknown command "<cmd>". Supported commands: web, file, repo, read` / `Unknown flag "<flag>"` / `Flag "<flag>" is only supported for the "repo" command` / `Missing value for flag "<flag>"` / `Missing required <target> argument for "<cmd>"` / `Unexpected extra argument "<arg>" for "<cmd>"` |
| `resolveCliPath(rawPath, cwd)` | Trims input; preserves `~`, `~/...`, `~\...`, and absolute paths (POSIX `/` or Windows drive/UNC); resolves relative paths via `path.resolve(cwd, trimmed)` (D61)                                                                | _(infallible string transform; blank input passes through to domain validator)_                                                                                                                                                                                                                    |
| `runStandaloneCli(argv, deps)` | Parses invocation (`help`/`version` exit `0` immediately), validates `MD_*` startup limits via `validateConversionLimits` (D56), resolves paths & `MD_ALLOWED_PATHS` (D61), invokes shared domain core, and formats output (D62) | Returns `{ exitCode: 1, stdout: "", stderr: "<error>\n" }`                                                                                                                                                                                                                                         |

## Queries (`src/standalone-cli/queries.ts`)

| Function                        | Definition                                                                                                                                                                          |
| ------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `formatCliUsage(version)`       | Renders concise usage text for `mcp-markdownify v<version>` listing `web`, `file`, `repo`, `read`, `--json`, `--branch`, `--compress`, `--help`, `--version` (D60, D63).            |
| `formatCliOutput(result, json)` | When `json === false`, returns verbatim `result.text`; when `json === true`, returns `JSON.stringify({ markdown })` or `JSON.stringify({ path, markdown }) + "\n"` (D49, D50, D62). |

## Harness

| Command         | Kind   | What it does                                                                                                                                             |
| --------------- | ------ | -------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `cli [args...]` | domain | Runs `runStandaloneCli` against the harness world (`cwd: "/work"` in mock mode, `process.cwd()` in live mode) and prints exit code + stdout/stderr lines |

## Placeholders

_(None — all rules are settled by D2, D6, D14, D16, D17, D21, D24, D26–D31, D49, D50, D56, D58, D60–D63, and I1–I4.)_

## Tests

- **Example tests** (`src/standalone-cli/standalone-cli.test.ts`): unit tests for `parseCliInvocation` (help/no-arg/version, all 4 subcommands, `--branch`/`--compress` `=` and space forms, `--` sentinel, unknown/misplaced flags, missing/extra args), `resolveCliPath` (relative, `./`, `../`, `~/`, absolute), `formatCliOutput` (raw, empty, `--json` with/without `path`), `runStandaloneCli` (end-to-end against mocks including `MD_*` fail-fast and `MD_ALLOWED_PATHS`), and real `spawnSync` checks against `src/cli.ts` (`--version`, `--help`, `file`, `read`, `--json`, invalid `MD_*`).
- **Scenario:** `scenarios/run-standalone-cli/01-cli-commands-and-output.txt`.

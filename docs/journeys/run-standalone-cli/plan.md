# Run Standalone CLI: Plan

How the journey is built, slice by slice. What it must do is in its [acceptance criteria](acceptance-criteria.md);
decisions (D#) and questions (U#) are in [`REQUIREMENTS.md`](../../../REQUIREMENTS.md).

## Sources

The designs and reference implementations behind this journey, from its design session (2026-12-01).

- Sibling `fetch-mcp` CLI (`src/cli.ts`, `mcp-fetch`): local CLI conventions for subcommands, stdout/stderr hygiene, `--help`, `--version`, and strict per-subcommand flag scoping.
- [src/web-conversion/](../../../src/web-conversion/), [src/local-file-conversion/](../../../src/local-file-conversion/), [src/git-repo-conversion/](../../../src/git-repo-conversion/), [src/markdown-retrieval/](../../../src/markdown-retrieval/), [src/server-config/](../../../src/server-config/): existing shared domain contexts reused directly by the standalone CLI.
- [src/e2e-verification/](../../../src/e2e-verification/) and [cli/e2e/runner.ts](../../../cli/e2e/runner.ts): existing multi-Form-Factor E2E runner extended to add the 7th `cli` Form Factor.

## Shape

A **CLI User** invokes `mcp-markdownify` (`dist/cli.js`) from a terminal or script with one of four explicit subcommands
mirroring the default `compact` Toolset (`web <url>`, `file <path>`, `repo <url|owner/repo> [--branch <ref>]
[--compress]`, `read <path>`), optional `--json`, `--` end-of-options sentinel, or `--help`/`--version` (**D58, D60,
D63**). Startup validates flags strictly per subcommand and validates all five `MD_*` conversion limits fail-fast
(**D56, D63**). For `file` and `read`, relative paths are resolved against `process.cwd()` before delegating to the
shared domain core under MCP `stdio`-matching `MD_ALLOWED_PATHS` semantics (**D6, D21, D24, D61, I2**). Execution
reuses the exact domain verbs and ports (`web-conversion`, `local-file-conversion`, `git-repo-conversion`,
`markdown-retrieval`, **D14, I1–I4**), writing verbatim Markdown (or single-line JSON matching MCP `structuredContent`
under `--json`) to `stdout` with exit `0`, or a concise single-line error to `stderr` with empty `stdout` and exit `1`
(**D49, D50, D62**). The built `dist/cli.js` binary is verified as the 7th **Form Factor** (`cli`) in `bun run harness
e2e`, PR CI, and Node 22/24 smoke checks (**D37, D64**).

## Contexts, verbs and queries

Pure CLI argument parsing, path resolution, output formatting, and execution orchestration live in a dedicated
`src/standalone-cli/` context delegating directly to the existing conversion and retrieval contexts.

| Context                 | Nouns                                                  | Verbs                                                                              | Queries                             | Harness commands       |
| ----------------------- | ------------------------------------------------------ | ---------------------------------------------------------------------------------- | ----------------------------------- | ---------------------- |
| `src/standalone-cli/`   | `CliSubcommand`, `CliInvocation`, `CliExecutionResult` | `parseCliInvocation`, `resolveCliPath`, `runStandaloneCli`                         | `formatCliUsage`, `formatCliOutput` | `cli [args...]`        |
| `src/e2e-verification/` | `FormFactor` (adds `"cli"`)                            | `parseE2eOptions`, `describeFormFactor` (extended in Slice 02 for 7th Form Factor) | `verificationReport`                | `e2e parse --form=cli` |

## External systems

No new external systems — the standalone CLI reuses the exact same `network`, `markitdown`, `repomix`, `filesystem`,
`clock`, and `config` integrations and mocks already wired into `cli/world.ts`.

| System       | What we need from it                                                            | World commands                                                                                  |
| ------------ | ------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------- |
| `config`     | `MD_ALLOWED_PATHS` and `MD_*` conversion limit env vars                         | `config set <VAR> <value>`, `config clear <VAR>`                                                |
| `network`    | DNS resolution and HTTP fetch stubs for `web` and `repo`                        | `network dns ...`, `network stub ...`, `network fail ...`                                       |
| `filesystem` | Mock local files, directories, symlinks, unreadable files, and temp file counts | `filesystem put ...`, `filesystem mkdir ...`, `filesystem symlink ...`, `filesystem temp-count` |
| `markitdown` | Mock `markitdown` output, empty output, failure, or missing binary              | `markitdown stub ...`, `markitdown empty`, `markitdown fail ...`, `markitdown missing`          |
| `repomix`    | Mock `repomix` output, empty output, failure, or `last-args` inspection         | `repomix stub ...`, `repomix empty`, `repomix fail ...`, `repomix last-args`                    |

## Slices

Each slice is one capability, wired through every part of the system with a scenario or verification suite.

### Done

1. **01-cli-commands-and-output** _(tracer bullet)_ — Built `src/standalone-cli/` (`parseCliInvocation`, `resolveCliPath`, `formatCliUsage`, `formatCliOutput`, `runStandaloneCli`), wired `src/cli.ts` entrypoint and `package.json` `bin["mcp-markdownify"]`, added the `cli` DD harness command (`cli/commands/standalone-cli.ts`), added unit & subprocess tests, and passed `scenarios/run-standalone-cli/01-cli-commands-and-output.txt`. Covers **CL-1, CL-2, CL-3, CL-4, CL-5, CL-6, CL-7** (D2, D56, D58, D60, D61, D62, D63).
   ([spec](specs/01-cli-commands-and-output/spec.md), `scenarios/run-standalone-cli/01-cli-commands-and-output.txt`)
2. **02-cli-e2e-form-factor-and-docs** — Added `"cli"` as the 7th Form Factor in `src/e2e-verification/` and `cli/e2e/drivers.ts` / `cli/e2e/runner.ts` (running `node dist/cli.js` across corpus categories, `--json`, `MD_ALLOWED_PATHS`, `--help`/`--version`, and invalid `MD_*` limits; verifying `mcp-markdownify` bin in `npm-package`), updated `.github/workflows/ci.yml` (PR `local-binary` + Node 22/24 smoke checks), and documented `mcp-markdownify` in `README.md`, `site/index.html`, and `site/llms.txt`. Covers **CL-8** (D37, D44, D45, D46, D58, D64).
   ([spec](specs/02-cli-e2e-form-factor-and-docs/spec.md))

### Next

_(None — all planned slices for Run Standalone CLI are complete.)_

## Deferred

- Smart single-argument auto-detection without an explicit subcommand (`D60` keeps explicit `web`, `file`, `repo`, `read`).
- File-writing `--output <file>` flag (standard shell redirection `>` suffices).
- Custom `--header` or `--proxy` flags (`D14` direct egress, `D59` unauthenticated Web URLs).
- Output windowing / pagination (`--start-index`, `--max-length`; `D50` returns full untruncated Markdown).

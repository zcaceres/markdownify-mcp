# Slice 02: `cli` E2E Form Factor, CI, and Documentation

Part of the [Run Standalone CLI plan](../../plan.md). Decisions referenced as D# / U# / I# are in
[`REQUIREMENTS.md`](../../../../../REQUIREMENTS.md).

Covers [acceptance criteria](../../acceptance-criteria.md) CL-8.

## Goal

Wire `mcp-markdownify` (`dist/cli.js`) as the 7th **Form Factor** (`cli`) across `bun run harness e2e`, PR CI, Node
22/24 smoke checks, and user documentation:

1. Extend `FORM_FACTORS` and `describeFormFactor` in `src/e2e-verification/` with `"cli"` (`transport: "cli"`,
   `profile: "full"`, **D37, D46, D58, D64**).
2. Add the `"cli"` driver in `cli/e2e/drivers.ts` & `cli/e2e/runner.ts` that runs `node dist/cli.js` for corpus cases
   (mapping MCP tools to `web`, `file`, `repo`, and `read --json`), plus contract checks for `--version`, `--help`, raw
   `read`, `MD_ALLOWED_PATHS` enforcement, and fail-fast invalid `MD_*` limits. Also verify `npm-package` installs the
   `mcp-markdownify` bin alongside `mcp-markdownify-server`.
3. Update `.github/workflows/ci.yml` (`--form=node-stdio,bun-stdio,local-http,cli --category=local-binary` + Node 22/24
   `dist/cli.js` smoke checks) and document `mcp-markdownify` in `README.md`, `site/index.html`, and `site/llms.txt`.

**Done when:** `bun run lint`, `bun run build`, `bun test`, `bun run harness run scenarios`, and
`bun run harness e2e --form=cli --category=local-binary` all pass.

## Scope

**In:** `src/e2e-verification/{nouns,queries,e2e-verification.test}.ts`, `cli/e2e/{drivers,runner}.ts`,
`scenarios/verify-across-form-factors/01-e2e-domain-and-corpus.txt`, `.github/workflows/ci.yml`, `README.md`,
`site/index.html`, `site/llms.txt`, and `docs/journeys/run-standalone-cli/plan.md`.

**Out:** None — completes all planned slices for Run Standalone CLI.

## Placeholders

_(None — all rules are settled by D37, D44–D46, D58, and D60–D64.)_

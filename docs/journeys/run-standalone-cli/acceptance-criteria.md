# Run Standalone CLI: Acceptance Criteria

A **CLI User** invokes `mcp-markdownify` (`web`, `file`, `repo`, `read`, `--json`, `--help`, `--version`) from a
terminal or script over the shared domain core and receives raw Markdown (or structured JSON with `--json`) on `stdout`
with exit code `0`, or a concise single-line error on `stderr` with exit code `1` ([plan](plan.md)).

Rules that hold whichever journey is involved, and the decisions (D#), questions (U#) and invariants (I#) cited here,
are in [`REQUIREMENTS.md`](../../../REQUIREMENTS.md). These criteria say what the **CLI User** and **Operator** can do
and see; they cite rules rather than restate them. Each slice's [spec](specs/) names the criteria it covers.

Each criterion is one or more Gherkin scenarios tagged with its id (`@CL-1`) and the decisions, questions and
invariants it cites. Scenarios that share an id make up one criterion.

## Steps

1. **Parse CLI invocation & validate startup limits.** Parse `web`, `file`, `repo`, `read`, `--json`, `repo`-only `--branch`/`--compress`, `--` end-of-options sentinel, and `--help` / no-arg / `--version`, failing fast on invalid flags, missing/extra args, or invalid `MD_*` env limits.
2. **Resolve local paths & File Access Policy.** Resolve relative paths for `file` and `read` against `process.cwd()` and enforce `stdio`-matching `MD_ALLOWED_PATHS` containment.
3. **Execute shared domain conversion or retrieval.** Delegate directly to the shared `web-conversion`, `local-file-conversion`, `git-repo-conversion`, and `markdown-retrieval` domain cores with all SSRF, IP-pinning, timeout, and file guards intact.
4. **Emit output & exit cleanly.** Write verbatim Markdown (or `--json` payload matching MCP `structuredContent`) to `stdout` with exit `0`, or a single-line error to `stderr` with empty `stdout` and exit `1`.
5. **Verify as the `cli` Form Factor.** Verify `node dist/cli.js` as the 7th Form Factor in `bun run harness e2e` and CI.

## 1. Parse CLI invocation & validate startup limits

```gherkin
@CL-1 @D2 @D58 @D60 @D63
Scenario: No arguments, --help, and --version print usage or version to stdout and exit 0
  Given a CLI User invokes "mcp-markdownify" with no arguments, with "--help" (standalone or with a subcommand), or with "--version"
  When the CLI parses the invocation
  Then it prints usage text or the package version to stdout, writes nothing to stderr, and exits 0 (D60, D63)

@CL-2 @D13 @D28 @D56 @D60 @D63
Scenario: Unknown subcommands, unknown/misplaced flags, missing/extra args, and invalid MD_* limits fail fast
  Given a CLI User invokes "mcp-markdownify" with an unknown subcommand, an unknown flag, "--branch" or "--compress" on web/file/read, a missing flag value, a missing or extra positional target, or an invalid non-empty MD_* limit env var
  When the CLI validates the invocation and startup limits
  Then it writes a concise single-line error to stderr, writes nothing to stdout, and exits 1 without touching the network, filesystem, or external CLIs (D56, D63)

@CL-2 @D60 @D63
Scenario: End-of-options sentinel "--" permits targets starting with "-"
  Given a CLI User invokes "mcp-markdownify file -- -report.pdf"
  When the CLI parses the invocation
  Then "-report.pdf" is parsed as the positional file path rather than an unknown flag (D63)
```

## 2. Resolve local paths & File Access Policy

```gherkin
@CL-3 @D6 @D18 @D21 @D24 @D25 @D61 @I2
Scenario: Relative paths resolve against cwd and follow MCP stdio MD_ALLOWED_PATHS semantics
  Given a CLI User invokes "mcp-markdownify file ./report.pdf" or "mcp-markdownify read ./notes.md" from a working directory
  When the CLI resolves the target path and evaluates MD_ALLOWED_PATHS
  Then relative paths resolve against process.cwd() before domain execution, unset MD_ALLOWED_PATHS permits the read, configured MD_ALLOWED_PATHS enforces realpath containment before existence checks, and empty or delimiter-only MD_ALLOWED_PATHS fails closed (D6, D21, D24, D61, I2)
```

## 3. Execute shared domain conversion or retrieval

```gherkin
@CL-4 @D14 @D58 @D60 @I1 @I3 @I4
Scenario: "web" converts a public Web URL through the shared SSRF/IP-pinning pipeline and refuses disallowed URLs
  Given a CLI User invokes "mcp-markdownify web <url>"
  When the target is a public http(s) Web URL
  Then it delegates to web-conversion, cleans up any Temporary File, and succeeds; private/disallowed URLs or non-2xx responses fail cleanly to stderr with exit 1 (D14, D60, I1, I3, I4)

@CL-5 @D17 @D22 @D26 @D27 @D58 @D60 @D61 @I2 @I3
Scenario: "file" converts a Local File and "read" retrieves a Markdown File verbatim
  Given a CLI User invokes "mcp-markdownify file <path>" or "mcp-markdownify read <path>"
  When the target passes path resolution, File Access Policy, and file validation
  Then "file" converts via markitdown (surfacing D22 hints on missing extras) and "read" returns verbatim UTF-8 text and resolved realpath; missing files, directories, unreadable files, or non-Markdown files for "read" fail cleanly to stderr with exit 1 (D17, D22, D26, D27, D60, D61, I2, I3)

@CL-6 @D14 @D28 @D29 @D30 @D31 @D58 @D60 @D63 @I1 @I3
Scenario: "repo" converts a public Git Repository with optional --branch and --compress
  Given a CLI User invokes "mcp-markdownify repo <url|owner/repo> [--branch <ref>] [--compress]"
  When the repository identifier and optional branch pass validation
  Then it delegates to git-repo-conversion via repomix with explicit argument arrays and proxy-pinned outbound connections; embedded credentials, unsafe branches, private hosts, or empty output fail cleanly to stderr with exit 1 (D14, D28, D29, D30, D31, D60, D63, I1, I3)
```

## 4. Emit output & exit cleanly

```gherkin
@CL-7 @D8 @D16 @D27 @D49 @D50 @D62
Scenario: Raw stdout output vs --json structured output and clean error handling
  Given a CLI User runs any subcommand with or without "--json"
  When execution succeeds
  Then without "--json" stdout receives verbatim untruncated Markdown (exit 0) with no extra header lines (including empty output for D16/D27); with "--json" stdout receives a single JSON line matching MCP structuredContent ({ markdown } for web/file/repo; { path, markdown } for read) and exit 0 (D16, D27, D49, D50, D62)

@CL-7 @D8 @D62
Scenario: Failure writes a single-line error to stderr with empty stdout and exit 1
  Given any validation, policy, or conversion failure during a CLI invocation (with or without "--json")
  When execution fails
  Then stdout is empty, stderr receives a concise single-line error message, and the process exits 1 (D8, D62)
```

## 5. Verify as the `cli` Form Factor

```gherkin
@CL-8 @D37 @D44 @D45 @D46 @D58 @D64
Scenario: Standalone CLI is verified as the 7th Form Factor ("cli") in harness e2e and CI
  Given an Operator runs "bun run harness e2e --form=cli" (or "--all") or CI runs PR checks and the Node 22/24 smoke matrix
  When verification executes against the built "dist/cli.js" binary
  Then "cli" passes local-binary, "--json", MD_ALLOWED_PATHS, "--help"/"--version", and fail-fast MD_* limit checks alongside the six MCP Form Factors (D37, D44, D45, D46, D58, D64)
```

# Run Standalone CLI: Acceptance Criteria

A **CLI User** invokes `mcp-markdownify` (`web`, `file`, `repo`, `read`, `--json`, `--help`, `--version`) from a
terminal or script over the shared domain core and receives raw Markdown (or structured JSON with `--json`) on `stdout`
with exit code `0`, or a concise single-line error on `stderr` with exit code `1` ([plan](plan.md)).

Rules that hold whichever journey is involved, and the decisions (D#), questions (U#) and invariants (I#) cited here,
are in [`REQUIREMENTS.md`](../../../REQUIREMENTS.md). These criteria say what the **CLI User** and **Operator** can do
and see; they cite rules rather than restate them.

Each criterion is one or more Gherkin scenarios tagged with its id (`@CL-1`) and the decisions, questions and
invariants it cites. Scenarios that share an id make up one criterion.

## Steps

1. **Parse CLI invocation & validate startup limits.** Parse `web`, `file`, `repo`, `read`, `--json`, `repo`-only `--branch`/`--compress`, `--` end-of-options sentinel, and `--help` / no-arg / `--version`, failing fast on invalid flags, missing/extra args, or invalid conversion limit overrides.
2. **Resolve local paths & File Access Policy.** Resolve relative paths for `file` and `read` against the current working directory and enforce `stdio`-matching `MD_ALLOWED_PATHS` containment.
3. **Execute shared domain conversion or retrieval.** Delegate directly to the shared conversion and retrieval domain logic with all SSRF, IP-pinning, timeout, and file guards intact.
4. **Emit output & exit cleanly.** Write verbatim Markdown (or `--json` payload matching MCP `structuredContent`) to `stdout` with exit `0`, or a single-line error to `stderr` with empty `stdout` and exit `1`.

## 1. Parse CLI invocation & validate startup limits

```gherkin
@CL-1 @D58
Scenario: No arguments, --help, and --version print usage or version to stdout and exit 0
  Given a CLI User invokes "mcp-markdownify" with no arguments, with "--help" (standalone or with a subcommand), or with "--version"
  When the CLI parses the invocation
  Then it prints usage text or the package version to stdout, writes nothing to stderr, and exits 0

@CL-2 @D58
Scenario: Unknown subcommands, unknown or misplaced flags, and missing or extra args fail fast
  Given a CLI User invokes "mcp-markdownify" with an unknown subcommand, an unknown flag, "--branch" or "--compress" on web/file/read, a missing flag value, or a missing or extra positional target
  When the CLI validates the invocation
  Then it writes a concise single-line error to stderr, writes nothing to stdout, and exits 1 without touching the network, filesystem, or external CLIs

@CL-2 @D7 @D58
Scenario: Invalid MD_* conversion limit overrides fail fast before execution
  Given a CLI User invokes "mcp-markdownify" with an invalid non-empty MD_* limit environment variable
  When the CLI validates startup limits
  Then it writes a concise single-line error to stderr, writes nothing to stdout, and exits 1 without touching the network, filesystem, or external CLIs

@CL-2 @D58
Scenario: End-of-options sentinel "--" permits targets starting with "-"
  Given a CLI User invokes "mcp-markdownify file -- -report.pdf"
  When the CLI parses the invocation
  Then "-report.pdf" is parsed as the positional file path rather than an unknown flag
```

## 2. Resolve local paths & File Access Policy

```gherkin
@CL-3 @D6 @D17 @D58 @I2
Scenario: Relative paths resolve against the current working directory and enforce Allowed Paths
  Given a CLI User invokes "mcp-markdownify file ./report.pdf" or "mcp-markdownify read ./notes.md" from a working directory
  When the CLI resolves the target path and evaluates MD_ALLOWED_PATHS
  Then relative paths resolve against the current working directory, unset MD_ALLOWED_PATHS permits the read, and configured MD_ALLOWED_PATHS enforces symlink-resolved containment before existence checks

@CL-3 @D6 @D8 @D58
Scenario: Explicitly set empty or delimiter-only MD_ALLOWED_PATHS fails closed
  Given MD_ALLOWED_PATHS is explicitly set to an empty, whitespace-only, or delimiter-only value
  When a CLI User invokes "mcp-markdownify file" or "mcp-markdownify read"
  Then the CLI fails closed with a concise configuration error on stderr and exit 1
```

## 3. Execute shared domain conversion or retrieval

```gherkin
@CL-4 @D14 @D58 @I1 @I3 @I4
Scenario: "web" converts a public Web URL through the shared SSRF/IP-pinning pipeline
  Given a CLI User invokes "mcp-markdownify web <url>" with a public http(s) Web URL
  When the CLI converts the Web URL
  Then it runs the shared web conversion pipeline with connect-time IP pinning, deletes any Temporary File, and succeeds

@CL-4 @D8 @D12 @D14 @D58 @I1 @I4
Scenario: "web" refuses disallowed URLs and non-2xx responses cleanly
  Given a CLI User invokes "mcp-markdownify web <url>" with a private/disallowed URL or a URL returning a non-2xx HTTP status
  When the CLI validates or fetches the Web URL
  Then it cleans up any Temporary File, writes a concise single-line error to stderr with empty stdout, and exits 1

@CL-5 @D17 @D22 @D26 @D58 @I2 @I3
Scenario: "file" converts a Local File and "read" retrieves a Markdown File verbatim
  Given a CLI User invokes "mcp-markdownify file <path>" on a readable Local File or "mcp-markdownify read <path>" on a readable Markdown File
  When the target passes path resolution, File Access Policy, and file validation
  Then "file" converts via markitdown (including an actionable slim-profile hint if optional format dependencies are missing) and "read" returns verbatim UTF-8 text and the resolved canonical path

@CL-5 @D8 @D17 @D26 @D58
Scenario: "file" and "read" reject missing, directory, unreadable, or non-Markdown targets cleanly
  Given a CLI User invokes "mcp-markdownify file" or "mcp-markdownify read" on a missing file, directory, unreadable file, or (for "read") a non-Markdown file
  When the CLI validates the target
  Then it writes a concise single-line error to stderr with empty stdout and exits 1

@CL-6 @D7 @D14 @D58 @I1 @I3
Scenario: "repo" converts a public Git Repository with optional --branch and --compress
  Given a CLI User invokes "mcp-markdownify repo <url|owner/repo> [--branch <ref>] [--compress]" with a valid public repository and branch
  When the CLI converts the Git Repository
  Then it invokes repomix without a shell over proxy-pinned outbound connections and succeeds

@CL-6 @D8 @D14 @D29 @D30 @D58 @I1 @I3
Scenario: "repo" refuses embedded credentials, unsafe branches, private hosts, and empty output cleanly
  Given a CLI User invokes "mcp-markdownify repo" with embedded credentials, an unsafe branch ref, a private host, or receives empty repomix output
  When the CLI validates or runs conversion
  Then it writes a concise single-line error to stderr with empty stdout and exits 1
```

## 4. Emit output & exit cleanly

```gherkin
@CL-7 @D16 @D26 @D49 @D58
Scenario: Default output writes verbatim untruncated Markdown to stdout and exits 0
  Given a CLI User runs any subcommand without "--json"
  When execution succeeds (including empty output on empty files or visionless images)
  Then stdout receives verbatim untruncated Markdown with no extra header lines, stderr is empty, and the process exits 0

@CL-7 @D49 @D58
Scenario: "--json" writes a single JSON line matching MCP structuredContent to stdout and exits 0
  Given a CLI User runs any subcommand with "--json"
  When execution succeeds
  Then stdout receives a single JSON line matching MCP structuredContent ({ markdown } for web/file/repo; { path, markdown } for read), stderr is empty, and the process exits 0

@CL-7 @D8 @D58
Scenario: Failure writes a single-line error to stderr with empty stdout and exit 1
  Given any validation, policy, or conversion failure during a CLI invocation (with or without "--json")
  When execution fails
  Then stdout is empty, stderr receives a concise single-line error message, and the process exits 1
```

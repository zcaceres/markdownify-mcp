# Convert Git Repository: Acceptance Criteria

An **MCP Client** invokes `git-repo-to-markdown` (or `convert-git-repo` in the default `compact` **Toolset**) with
`{ url, branch?, compress? }` and receives a derived **Markdown Result** (text only, no path) or a structured MCP tool
error (`isError: true`). Built as the MCP server and DD CLI harness ([plan](plan.md)).

Rules that hold whichever journey is involved, and the decisions (D#), questions (U#) and invariants (I#) cited here,
are in [`REQUIREMENTS.md`](../../../REQUIREMENTS.md). These criteria say what the **MCP Client** can do and see; they
cite rules rather than restate them.

Each criterion is one or more Gherkin scenarios tagged with its id (`@GR-1`) and the decisions, questions and
invariants it cites. Scenarios that share an id make up one criterion.

## Steps

1. **Validate request, repository identifier, and branch.** The server validates the MCP Client's arguments, requires a public `http(s)` URL (without embedded credentials) or GitHub `owner/repo` shorthand, and validates optional branch/tag/commit syntax.
2. **Validate destination (SSRF).** For explicit `http(s)` repository URLs, the server resolves DNS and blocks localhost, `.local`/`.internal`, private/reserved IPs, or unresolvable hosts before invoking `repomix`.
3. **Invoke `repomix` within resource bounds.** The server runs `repomix` without a shell within the configured or default timeout and stdout buffer limits.
4. **Return Markdown Result.** The server rejects empty or whitespace-only `repomix` stdout, formats missing-binary/timeout/non-zero failures cleanly, and returns the derived Markdown Result text (no path) or a structured MCP tool error.

## 1. Validate request, repository identifier, and branch

```gherkin
@GR-1 @D8 @D51
Scenario: Missing, blank, or invalid git repository tool arguments are refused
  Given an MCP Client calls a Git repository conversion tool with a missing, blank, or non-string url, or non-string branch / non-boolean compress
  When the server validates the request
  Then it refuses the request with a structured MCP tool error without invoking repomix

@GR-2 @D8 @D29 @I1 @I3
Scenario: Unsafe schemes, embedded credentials, and injection inputs are refused
  Given an MCP Client passes a file:// or ssh:// URL, scp-style SSH shorthand (git@host:owner/repo), an http(s) URL with embedded credentials, shell metacharacters, or a flag like "--help"
  When the server validates the Git Repository identifier
  Then it refuses the request before DNS resolution or repomix invocation

@GR-3 @D8 @I3
Scenario: Unsafe branch, tag, or commit ref syntax is refused
  Given an MCP Client passes a branch that is blank, starts with "-", contains "..", "@{", whitespace, or ends with ".lock"
  When the server validates the branch name
  Then it refuses the request before invoking repomix
```

## 2. Validate destination (SSRF)

```gherkin
@GR-4 @D8 @D14 @I1
Scenario: Explicit http(s) repository URLs targeting localhost, private IPs, or DNS resolving to private IPs are refused
  Given an MCP Client passes an explicit http(s) Git Repository URL pointing to localhost, a private/reserved IP, a hostname resolving to a private/reserved IP, or an unresolvable host
  When the server validates the destination
  Then it refuses the request before invoking repomix

@GR-4 @D14 @I1
Scenario: Outbound repomix/git connections are validated and IP-pinned through an ephemeral loopback proxy
  Given an MCP Client converts a Git Repository over http(s) or GitHub shorthand
  When the server invokes repomix
  Then outbound TCP connections from repomix/git route through an ephemeral authenticated loopback proxy that resolves DNS once per host, blocks private/reserved IPs (including after redirects), and dials only the validated public IP
```

## 3. Invoke `repomix` within resource bounds

```gherkin
@GR-5 @D51 @I3
Scenario: Valid Git Repository converts via repomix with optional branch and compression
  Given a valid Git Repository URL or GitHub shorthand, optionally with branch and compress
  When the MCP Client converts the Git Repository
  Then the server invokes repomix without a shell (passing branch and compression options only when requested) and returns the derived Markdown Result text with no output path

@GR-7 @D7 @D8
Scenario: repomix exceeding the conversion timeout is aborted
  Given repomix runs longer than the configured or default conversion timeout
  When the MCP Client converts a Git Repository
  Then the server aborts the conversion and returns a structured timeout error

@GR-7 @D7 @D8
Scenario: Invalid repomix timeout configuration is refused
  Given MD_REPOMIX_TIMEOUT_MS is set to an invalid non-empty value
  When the MCP Client converts a Git Repository
  Then the server refuses the request with a structured configuration error

@GR-8 @D6
Scenario: Git repository conversion remains available in HTTP mode when Allowed Paths is unset
  Given the server runs in HTTP mode with Allowed Paths unset (local file tools disabled)
  When an MCP Client calls a Git repository conversion tool
  Then the server does not block the request under local File Access Policy
```

## 4. Return Markdown Result

```gherkin
@GR-6 @D8 @D30
Scenario: Missing repomix binary, non-zero exit, and empty/whitespace stdout return structured errors
  Given repomix is missing, exits non-zero, or exits 0 with empty or whitespace-only stdout
  When the MCP Client converts a Git Repository
  Then the server returns a clean structured MCP tool error
```

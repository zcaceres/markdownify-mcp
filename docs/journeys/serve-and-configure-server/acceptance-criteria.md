# Serve & Configure Server: Acceptance Criteria

An **Operator** configures CLI flags and environment variables and serves Markdownify MCP over `stdio`, stateless
Streamable HTTP, or the slim Docker container, and an **MCP Client** discovers the active **Toolset** (`compact` 4-tool
default or opt-in `classic` 11-tool mode) and invokes tools under HTTP `Host` and `Origin` guards ([plan](plan.md)).

Rules that hold whichever journey is involved, and the decisions (D#), questions (U#) and invariants (I#) cited here,
are in [`REQUIREMENTS.md`](../../../REQUIREMENTS.md). These criteria say what the **Operator** and **MCP Client** can
do and see; they cite rules rather than restate them.

Each criterion is one or more Gherkin scenarios tagged with its id (`@SC-1`) and the decisions, questions and
invariants it cites. Scenarios that share an id make up one criterion.

## Steps

1. **Parse Server Configuration & validate startup limits.** The server parses CLI flags and environment variables (with CLI flags overriding environment variables) and fails fast on invalid values, missing flag values, unknown flags, or invalid conversion limit overrides.
2. **Start transport & emit startup diagnostics.** The server selects `stdio` (default) or Streamable HTTP (`127.0.0.1:3000` default) and emits accurate startup notices and warnings for File Access Policy and non-loopback binding.
3. **Guard HTTP requests & serve stateless MCP.** Streamable HTTP routes `POST /mcp` and `POST /` exclusively, validates `Host` and `Origin` headers (HTTP 403), rejects non-POST methods (HTTP 405), and serves stateless MCP `tools/list` (rejecting unrecognized pagination cursors with `-32602`) and `tools/call`.
4. **Run packaged slim container runtime.** The slim Docker container serves the default Toolset over MCP, converts PDFs, enforces Allowed Paths, and surfaces a slim-profile hint on formats requiring full optional dependencies.

## 1. Parse Server Configuration

```gherkin
@SC-1 @D1 @D6 @D51
Scenario: Default configuration selects stdio on 127.0.0.1:3000 with compact Toolset
  Given no CLI flags or MCP_* environment variables are set
  When the server parses Server Configuration
  Then transport is "stdio", host is "127.0.0.1", port is 3000, unrestricted paths are disabled, and toolset is "compact"

@SC-1 @D6 @D32 @D51
Scenario: CLI flags override environment variables in both = and space-separated forms with normalized enums
  Given MCP_* environment variables and CLI flags (--transport, --http, --host, --port, --allow-unrestricted-paths, --toolset)
  When the server parses Server Configuration
  Then CLI flag values (both "--flag=value" and "--flag value", plus "--http" shorthand) override env vars, enum values are trimmed and lowercased with blank env fallback, and comma-separated host/origin lists are trimmed

@SC-1 @D32
Scenario: Help and version flags exit cleanly with usage or version output
  Given an Operator starts the server with "--help" or "--version"
  When the server parses startup arguments
  Then it prints usage text or the package version and exits cleanly without starting a transport

@SC-2 @D32
Scenario: Invalid Server Configuration or unknown CLI flags fail fast at startup
  Given an Operator passes an unknown transport, out-of-range or non-numeric port, empty host, unknown flag, missing flag value, or unexpected positional argument
  When the server starts and validates Server Configuration
  Then startup fails fast with a clear configuration error on stderr and exit code 1 before serving tools/list

@SC-2 @D7
Scenario: Invalid MD_* conversion limit overrides fail fast at startup
  Given an Operator sets a non-empty invalid value on any MD_* conversion limit environment variable
  When the server starts and validates startup limits
  Then startup fails fast with a clear configuration error on stderr and exit code 1 before serving tools/list
```

## 2. Start transport & emit startup diagnostics

```gherkin
@SC-7 @D6 @D33
Scenario: HTTP startup notices and warnings accurately reflect File Access Policy and non-loopback binding
  Given HTTP transport configuration with MD_ALLOWED_PATHS unset, empty, or unrestricted opt-in enabled, and loopback or non-loopback host binding
  When HTTP startup diagnostics are emitted
  Then they report disabled local file tools, unrestricted opt-in warning, invalid MD_ALLOWED_PATHS warning, and non-loopback reverse-proxy warning as applicable
```

## 3. Guard HTTP requests & serve stateless MCP

```gherkin
@SC-3 @D1 @D51
Scenario: MCP server exposes the active Toolset on tools/list
  Given a connected MCP Client over stdio or Streamable HTTP
  When the client calls tools/list
  Then tools/list returns the 4 compact tools by default, or all 11 classic tools when opted in

@SC-3 @D51
Scenario: MCP server rejects unrecognized tools/list pagination cursors
  Given a connected MCP Client over stdio or Streamable HTTP
  When the client calls tools/list with an unrecognized cursor string
  Then the server rejects the request with JSON-RPC error code -32602

@SC-3 @D1 @D8 @D51
Scenario: MCP server returns structured single-line errors on unknown tools or invalid arguments
  Given a connected MCP Client over stdio or Streamable HTTP
  When the client invokes an unknown tool or passes an invalid argument type
  Then the server returns a concise single-line isError: true response

@SC-4 @D1 @D33
Scenario: Streamable HTTP routes POST /mcp and POST / exclusively
  Given a Streamable HTTP request targeting an unknown path or using a non-POST method (such as GET or DELETE)
  When the HTTP guard evaluates the request
  Then unknown paths return JSON-RPC HTTP 404 and non-POST methods return JSON-RPC HTTP 405 with Allow: POST

@SC-5 @D1 @D33 @I5
Scenario: Streamable HTTP enforces Host header DNS-rebinding protection
  Given a Streamable HTTP server bound to loopback (or configured with MCP_ALLOWED_HOSTS)
  When a request arrives with a missing, malformed, or disallowed Host header
  Then the server rejects the request with JSON-RPC HTTP 403

@SC-6 @D1 @D33 @I5
Scenario: Streamable HTTP enforces Origin header browser CSRF protection
  Given a Streamable HTTP server bound to loopback or non-loopback (optionally with MCP_ALLOWED_ORIGINS)
  When a request arrives without an Origin, with a loopback Origin, or with a disallowed cross-origin Origin
  Then omitted Origins are allowed, loopback Origins are allowed on loopback bind, and disallowed Origins are rejected with JSON-RPC HTTP 403

@SC-8 @D1 @D6 @D51 @I5
Scenario: Live Streamable HTTP server handles real HTTP requests on an ephemeral loopback port
  Given a live Streamable HTTP server listening on an ephemeral loopback port
  When an HTTP client sends POST /mcp and POST / tools/list, invalid Host/Origin requests, and local-file tool calls without MD_ALLOWED_PATHS
  Then tools/list succeeds with the active Toolset, bad Host/Origin returns HTTP 403, and local file tools fail closed with isError: true
```

## 4. Run packaged slim container runtime

```gherkin
@SC-9 @D4 @D22 @D37 @D51 @I2
Scenario: Slim Docker container converts PDFs, enforces Allowed Paths, and surfaces slim-profile hints
  Given the slim Docker container runs over MCP stdio with a data directory mounted at "/data" and MD_ALLOWED_PATHS set to "/data"
  When an MCP Client lists tools and invokes convert-local-file on a PDF in "/data", on "/etc/passwd", and on a DOCX file in "/data"
  Then the 4 default compact tools are exposed, the PDF converts cleanly, "/etc/passwd" is blocked by Allowed Paths, and the DOCX fails with an actionable hint explaining that the format requires the full local install rather than the slim Docker profile
```

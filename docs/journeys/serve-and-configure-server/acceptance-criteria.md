# Serve & Configure Server: Acceptance Criteria

An **Operator** configures CLI flags and environment variables and serves Markdownify MCP over `stdio`, stateless
Streamable HTTP, or the slim Docker container, and an **MCP Client** discovers the active **Toolset** (`compact` 4-tool
default or opt-in `classic` 11-tool mode) and invokes tools under HTTP `Host` and `Origin` guards ([plan](plan.md)).

Rules that hold whichever journey is involved, and the decisions (D#), questions (U#) and invariants (I#) cited here,
are in [`REQUIREMENTS.md`](../../../REQUIREMENTS.md). These criteria say what the **Operator** and **MCP Client** can
do and see; they cite rules rather than restate them. Each slice's [spec](specs/) names the criteria it covers.

Each criterion is one or more Gherkin scenarios tagged with its id (`@SC-1`) and the decisions, questions and
invariants it cites. Scenarios that share an id make up one criterion.

## Steps

1. **Parse Server Configuration & validate startup limits.** The server parses CLI flags (`--flag=value`, `--flag value`, `--http`, `--help`, `--version`) and `MCP_*` environment variables (CLI flags override env vars) and fails fast on invalid values, missing flag values, unknown CLI flags, or invalid `MD_*` conversion limit overrides (`D32`, `D56`).
2. **Start transport & emit Startup Diagnostics.** The server selects `stdio` (default) or Streamable HTTP (`127.0.0.1:3000` default) and emits accurate Startup Diagnostics for File Access Policy and non-loopback binding.
3. **Guard HTTP requests & serve stateless MCP.** Streamable HTTP routes `POST /mcp` and `POST /` exclusively, validates `Host` and `Origin` headers (HTTP 403), rejects non-POST methods (HTTP 405), and serves stateless MCP `tools/list` (active Toolset, defaulting to 4 `compact` tools, rejecting unrecognized `cursor` values with `-32602` per `D57`) and `tools/call`.
4. **Verify packaged container runtime.** The Operator verifies the slim Docker image (`Dockerfile`) over MCP stdio via `bun run harness docker`.

## 1. Parse Server Configuration

```gherkin
@SC-1 @D1 @D2 @D6 @D23 @D51
Scenario: Default configuration selects stdio on 127.0.0.1:3000 with compact Toolset and CLI flags override environment variables
  Given no CLI flags or MCP_* environment variables are set
  When the server parses Server Configuration
  Then transport is "stdio", host is "127.0.0.1", port is 3000, allowUnrestrictedPaths is false, and toolset is "compact" (D1, D2, D23, D51)

@SC-1 @D2 @D6 @D23 @D32 @D51 @D53
Scenario: CLI flags take precedence over MCP_* environment variables in both = and space-separated forms, with --http, --help, and --version
  Given MCP_TRANSPORT, MCP_HOST, MCP_PORT, MCP_ALLOWED_HOSTS, MCP_ALLOWED_ORIGINS, MCP_TOOLSET, and CLI flags (--transport, --http, --host, --port, --allow-unrestricted-paths, --toolset, --help, --version)
  When the server parses Server Configuration or startup action
  Then CLI flag values (both --flag=value and --flag value, plus --http shorthand) override env vars, enum values (transport, toolset) are trimmed and lowercased with blank env fallback, comma-separated host/origin lists are trimmed, and --help / --version exit cleanly with usage or version output (D2, D23, D32, D51, D53)

@SC-2 @D2 @D13 @D28 @D32 @D56
Scenario: Invalid transport, port, empty host, unknown/missing CLI flags, or invalid MD_* conversion limits fail fast at startup
  Given an Operator passes an unknown transport, out-of-range or non-numeric port, empty host, unknown flag, missing space-separated flag value, unexpected positional argument, or an invalid non-empty MD_* conversion limit env var
  When the server starts and validates Server Configuration and startup limits
  Then startup fails fast with a clear configuration error on stderr and exit code 1 before serving tools/list (D13, D28, D32, D56)
```

## 2. Start transport & emit Startup Diagnostics

```gherkin
@SC-7 @D6 @D9 @D23 @D24 @D33 @D35 @D36
Scenario: HTTP Startup Diagnostics accurately reflect File Access Policy and non-loopback binding
  Given HTTP transport configuration with MD_ALLOWED_PATHS unset, empty (D24), or opted out (D23), and loopback or non-loopback host binding
  When Startup Diagnostics are computed
  Then Startup Diagnostics report disabled local file tools (D9), unrestricted opt-in warning (D23), invalid MD_ALLOWED_PATHS warning (D24), and non-loopback reverse-proxy warning (D33, D35, D36)
```

## 3. Guard HTTP requests & serve stateless MCP

```gherkin
@SC-3 @D1 @D3 @D8 @D51 @D57
Scenario: MCP server exposes the active Toolset, rejects invalid tools/list cursors with -32602, and returns structured errors on unknown tools or invalid arguments
  Given a connected MCP Client over stdio or Streamable HTTP
  When the client calls tools/list (with or without an unrecognized cursor) and invokes an unknown tool or invalid argument type
  Then tools/list returns the 4 compact tools by default (or all 11 classic tools when opted in per D3, D51), rejects any unrecognized cursor string with JSON-RPC -32602 (D57), and invalid calls return concise single-line isError: true responses (D8, D51)

@SC-4 @D1 @D33
Scenario: Streamable HTTP routes POST /mcp and POST / exclusively
  Given a Streamable HTTP request targeting an unknown path or using a non-POST method (such as GET or DELETE)
  When the HTTP guard evaluates the request
  Then unknown paths return JSON-RPC HTTP 404 and non-POST methods return JSON-RPC HTTP 405 with Allow: POST (D33)

@SC-5 @D1 @D33 @I5
Scenario: Streamable HTTP enforces Host header DNS-rebinding protection
  Given a Streamable HTTP server bound to loopback (or configured with MCP_ALLOWED_HOSTS)
  When a request arrives with a missing, malformed, or disallowed Host header
  Then the server rejects the request with JSON-RPC HTTP 403 (D33, I5)

@SC-6 @D1 @D33 @I5
Scenario: Streamable HTTP enforces Origin header browser CSRF protection
  Given a Streamable HTTP server bound to loopback or non-loopback (optionally with MCP_ALLOWED_ORIGINS)
  When a request arrives without an Origin, with a loopback Origin, or with a disallowed cross-origin Origin
  Then omitted Origins are allowed, loopback Origins are allowed on loopback bind, and disallowed Origins are rejected with JSON-RPC HTTP 403 (D33, I5)

@SC-8 @D1 @D3 @D9 @D23 @D51 @I5
Scenario: Live Streamable HTTP server handles real HTTP requests on an ephemeral loopback port
  Given a live Streamable HTTP server listening on 127.0.0.1:0
  When an HTTP client sends POST /mcp and POST / tools/list, invalid Host/Origin requests, and local-file tool calls without MD_ALLOWED_PATHS
  Then tools/list succeeds with the active Toolset (4 compact tools by default, or 11 classic tools when opted in), bad Host/Origin returns HTTP 403, and local file tools fail closed with isError: true (D3, D9, D51, I5)
```

## 4. Verify packaged container runtime

```gherkin
@SC-9 @D4 @D11 @D22 @D34 @D51 @I2
Scenario: Slim Docker image converts PDFs, enforces Allowed Paths, and surfaces D22 hint via harness docker
  Given Docker is available and the Operator runs "bun run harness docker" (or "bash scripts/docker-smoke-test.sh")
  When the harness builds Dockerfile and communicates with the container over MCP StdioClientTransport with src/sample-data mounted at /data and MD_ALLOWED_PATHS=/data
  Then the 4 default compact tools are exposed, convert-local-file /data/test.pdf succeeds, convert-local-file /etc/passwd is blocked by Allowed Paths, and converting /data/test.docx fails with the D22 slim-Docker hint (D4, D11, D22, D34, D51, I2)
```

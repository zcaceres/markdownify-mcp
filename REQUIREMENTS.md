# Markdownify MCP Requirements

<!-- Next ids: D65 · U7 · I6 (earlier ids compacted; see git log --grep <id>) -->

What is true however Markdownify MCP is used: terminology, rules, invariants (I#), decisions (D#) and open questions (U#).
One numbering covers every journey; a new decision, question or invariant takes the next number, whichever journey
raised it. Everything here says what's true now; git keeps how it got there (`git log --grep D7`). Ids never move: a
number is never reused, and a withdrawn decision keeps its heading as one line.

What each journey's users can do and see is in its acceptance criteria, which cite these rules:

- **Convert Web URL:** MCP Client converts a Web URL (webpage, YouTube video, Bing search, or hosted document) into a Markdown Result ([acceptance criteria](docs/journeys/convert-web-url/acceptance-criteria.md)).
- **Convert Local File:** MCP Client converts a Local File (PDF, image, audio, DOCX, XLSX, PPTX) within Allowed Paths into a Markdown Result ([acceptance criteria](docs/journeys/convert-local-file/acceptance-criteria.md)).
- **Retrieve Markdown File:** MCP Client retrieves an existing local Markdown File (`.md` or `.markdown`, case-insensitive) within Allowed Paths and receives its resolved path and verbatim UTF-8 text as a Markdown Result ([acceptance criteria](docs/journeys/retrieve-markdown-file/acceptance-criteria.md)).
- **Convert Git Repository:** MCP Client converts a public remote Git Repository (`http(s)` URL or GitHub `owner/repo` shorthand, with optional branch/tag/commit and Tree-sitter compression) into a Markdown Result via `repomix` ([acceptance criteria](docs/journeys/convert-git-repo/acceptance-criteria.md)).
- **Serve & Configure Server:** Operator configures and runs Markdownify MCP over `stdio`, stateless Streamable HTTP, or slim Docker, and MCP Client discovers the active Toolset (`compact` 4-tool default or opt-in `classic` 11-tool mode) and invokes tools under HTTP `Host`/`Origin` guards ([acceptance criteria](docs/journeys/serve-and-configure-server/acceptance-criteria.md)).
- **Verify Across Form Factors:** Operator (or coding agent) verifies Markdownify MCP end-to-end across all seven supported Form Factors (`node-stdio`, `bun-stdio`, `local-http`, `docker-stdio`, `docker-http`, `npm-package`, `cli`) and a curated real-world Verification Corpus (plus ad-hoc URL/file probes), producing a three-state Verification Report (`PASS`/`FAIL`/`BLOCKED`, exit `0`/`1`/`2`) ([acceptance criteria](docs/journeys/verify-across-form-factors/acceptance-criteria.md)).
- **Discover & Align MCP:** MCP Client discovers server identity, `instructions`, `cacheHints`, complete `ToolAnnotations`, rich tool descriptions, Gemini-safe schemas with strict runtime argument validation, typed `outputSchema`/`structuredContent`, and Operator-selectable `Toolset` (`compact` 4-tool default or opt-in `classic` 11-tool mode) across Anthropic, Google Gemini, and OpenAI hosts ([acceptance criteria](docs/journeys/discover-and-align-mcp/acceptance-criteria.md)).
- **Run Standalone CLI:** CLI User invokes `mcp-markdownify` (`web`, `file`, `repo`, `read`, `--json`, `--help`, `--version`) from a terminal or script over the shared domain core with cwd-relative path resolution, `stdio`-matching `MD_ALLOWED_PATHS` policy, raw Markdown or `--json` stdout output (exit `0`), concise stderr errors (exit `1`), and `cli` Form Factor verification in `harness e2e` and CI ([acceptance criteria](docs/journeys/run-standalone-cli/acceptance-criteria.md)).

## Sources

Living external contracts and specifications that govern the system:

- External MCP best-practice docs (read 2026-11-27): MCP 2025/2026 specification (`modelcontextprotocol.io`), Anthropic _Writing Effective Tools for Agents_ & MCP server best practices, Google Gemini API / Gemini CLI MCP schema compatibility docs, and OpenAI ChatGPT Apps / Responses API / Agents SDK MCP guidelines.

## Terminology

The vocabulary. Documents, code and harness commands use these words and no others; a new word, or a change to one,
is a decision. Each entry cites the decisions behind it where applicable. A noun marked _(derived)_ is computed from
others, never stored, and its entry says how.

### Actors

- **MCP Client:** an AI agent, desktop app, or MCP-compatible caller that discovers and invokes tools over stdio or Streamable HTTP (D1).
- **Operator:** a developer, user, or container orchestrator that installs dependencies, configures flags/environment variables, and runs the server (D1).
- **CLI User:** a local human, shell script, or shell-based agent that invokes `mcp-markdownify` directly from a terminal for one-shot conversions or Markdown retrieval (D58).

### Nouns

- **Local File:** a non-Markdown file on the host filesystem (PDF, image, audio, DOCX, XLSX, PPTX) targeted by path for conversion (D51).
- **Web URL:** an `http:` or `https:` URL (webpage, YouTube video, Bing search results, or hosted document) targeted for conversion (D51).
- **Git Repository:** a remote Git repository identified by an `http(s)` URL or GitHub `owner/repo` shorthand, optionally qualified by branch/tag/commit and compression flag (D51).
- **Markdown File:** an existing local `.md` or `.markdown` file (case-insensitive) read directly without conversion (D26, D51).
- **Markdown Result** _(derived)_: the Markdown `text` (and resolved `path` when retrieving a Markdown File) produced on demand by converting a source or retrieving a Markdown File; never persisted by the server (D1).
- **Allowed Paths:** the Operator-configured list of directories (`MD_ALLOWED_PATHS`) bounding filesystem reads after `~` expansion and realpath resolution (D6).
- **File Access Policy** _(derived)_: the effective local-file access mode (`unrestricted`, `allowed-paths`, or HTTP fail-closed `disabled`) computed from Server Configuration and `MD_ALLOWED_PATHS` (D6).
- **Server Configuration:** the Operator-supplied CLI flags and environment variables (`transport`, `host`, `port`, `allowedHosts`, `allowedOrigins`, `allowUnrestrictedPaths`, `toolset`, `MARKITDOWN_PATH`, `REPOMIX_PATH`, `MD_ALLOWED_PATHS`) parsed at startup; `MD_*` conversion limit override environment variables (D7) remain intentionally outside Server Configuration (D6, D32, D51).
- **Toolset:** the active MCP tool catalog selected by Server Configuration — either `compact` (default, the 4 capability-aligned tools: `convert-web-url`, `convert-local-file`, `convert-git-repo`, `get-markdown-file`) or `classic` (opt-in `--toolset=classic` / `MCP_TOOLSET=classic`, the 11 format-specific tools) (D51).
- **Startup Diagnostic** _(derived)_: an informational notice or warning emitted on HTTP server startup describing the active File Access Policy or non-loopback host binding (`StartupDiagnostic`, `startupDiagnostics`, harness command `serve diagnostics`) (D6, D33).
- **Temporary File:** a transient file written in a private random temp directory during Web URL download and deleted after conversion completes or fails (I4).
- **Form Factor:** one of the seven supported runtime and packaging targets (`node-stdio`, `bun-stdio`, `local-http`, `docker-stdio`, `docker-http`, `npm-package`, `cli`), defined by its runtime, transport or CLI surface, and Python dependency profile (`full` vs `slim-pdf`) (D4, D37, D58).
- **Verification Corpus:** the versioned manifest (`corpus/manifest.json`) and real binary fixtures (`src/sample-data/`) defining curated real-internet inputs and offline `local-binary` inputs (PDF, DOCX, XLSX, PPTX, JPG, MD; `audio-to-markdown` / `test.wav` is excluded from offline `local-binary` and verified separately when network speech recognition is available) (D37, D38).
- **Verification Case:** a single input target in the Verification Corpus (or an ad-hoc CLI probe) specifying tool, arguments, category, per-profile expectations (`full` vs `slim-pdf`), and optional upstream `BLOCKED` matchers (D37, D38, D39).
- **Verification Report** _(derived)_: the structured summary of `PASS`, `FAIL`, and `BLOCKED` outcomes (across Verification Corpus categories plus `"ad-hoc"`, `"contract"`, and `"transport"` checks), durations, and diagnostics computed across executed Form Factors and Verification Cases, rendered as human-readable text or JSON (D39).
- **Tool Contract Audit** _(derived)_: the pass/fail summary and list of contract issues computed by checking a Toolset's tool definitions against D47, D48, D49, and D52 cross-provider rules (D47, D48, D49, D52).

### Verbs

- **convert:** transform a Local File, Web URL, or Git Repository into a Markdown Result via `markitdown` or `repomix` (D51).
- **retrieve:** read an existing Markdown File directly and return its path and contents as a Markdown Result (D26, D51).
- **validate:** check external inputs, paths, URLs, redirect targets, repository identifiers, branch names, and HTTP headers at the system boundary before acting (D6, D8, D14).
- **serve:** run the MCP server over `stdio` or stateless Streamable HTTP according to Server Configuration (D1, D6, D33).
- **verify:** execute Verification Cases (or ad-hoc probes) and transport/contract checks against one or more Form Factors as a real MCP Client (or CLI runner) and produce a Verification Report (D37, D39).
- **audit:** inspect an active Toolset's definitions against cross-provider MCP contract rules to produce a Tool Contract Audit (D47, D48, D49, D52).

## External Systems

Everything outside the system that it talks to, time included. Each is mocked in `src/integrations/<system>/` for the
harness. When an external system computes a value for us, its rule for it is recorded here, as that system's, not as a
D#.

| System                        | What we need from it                                                                                                                                      | Source                                                                                                                                                                                   |
| ----------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `markitdown` CLI              | Convert local files, downloaded temp files, and allowlisted YouTube/Bing URLs to Markdown (`all` profile locally, `pdf` profile in Docker)                | [src/Markdownify.ts](src/Markdownify.ts), D4                                                                                                                                             |
| `repomix` CLI                 | Clone and pack a remote Git Repository into a single Markdown document (optional branch/tag/commit and Tree-sitter compression)                           | [src/Markdownify.ts](src/Markdownify.ts), D51                                                                                                                                            |
| DNS & Remote HTTP/HTTPS Hosts | Resolve hostnames for SSRF validation and connect to pinned public IP addresses for Web URL fetches (manual redirect traversal) and Git Repository clones | [src/utils.ts](src/utils.ts), [src/Markdownify.ts](src/Markdownify.ts), [src/shared/pinned-http.ts](src/shared/pinned-http.ts), [src/shared/pinned-proxy.ts](src/shared/pinned-proxy.ts) |
| Local Filesystem              | Read Local Files and Markdown Files, resolve symlinks (`realpath`), and create/clean up Temporary Files                                                   | [src/utils.ts](src/utils.ts), [src/Markdownify.ts](src/Markdownify.ts)                                                                                                                   |
| `uv` / Python runtime         | Provision the locked `.venv` containing `markitdown` during install/setup                                                                                 | [preinstall.js](preinstall.js), [pyproject.toml](pyproject.toml)                                                                                                                         |
| Clock                         | Enforce fetch and subprocess timeouts                                                                                                                     | D7                                                                                                                                                                                       |

## Functional Requirements

### MCP Tool Surface & Error Contract

- The server exposes the 4 capability-aligned tools (`convert-web-url`, `convert-local-file`, `convert-git-repo`, `get-markdown-file`) as the default `compact` Toolset, or the 11 format-specific MCP tools (`youtube-to-markdown`, `pdf-to-markdown`, `bing-search-to-markdown`, `webpage-to-markdown`, `image-to-markdown`, `audio-to-markdown`, `docx-to-markdown`, `xlsx-to-markdown`, `pptx-to-markdown`, `git-repo-to-markdown`, `get-markdown-file`) when configured with `--toolset=classic` / `MCP_TOOLSET=classic`, keeping project documentation in sync with them (D51).
- Every exposed tool declares top-level `title`, all four explicit `ToolAnnotations` booleans (`readOnlyHint`, `destructiveHint`, `idempotentHint`, `openWorldHint`), 2–4 sentence tool descriptions and concise single-sentence non-empty parameter descriptions, a Gemini-safe flat `inputSchema` (without `additionalProperties`, `$schema`, `$ref`, `$defs`), and a JSON Schema `outputSchema`; the server advertises `Implementation` metadata, `instructions`, and `cacheHints` for `tools/list` and `server/discover`, and rejects unrecognized `tools/list` pagination `cursor` strings with JSON-RPC `-32602` (D47, D48, D49, D51, D52).
- Every tool validates its inputs strictly per tool at the boundary (rejecting unknown keys and invalid types) and returns a structured MCP tool error (`isError: true`, omitting `structuredContent`) for invalid arguments, unexposed tools, policy rejections, or runtime conversion failures; successful calls return untruncated Markdown in both `content` text blocks (`Output file: <path>` + text for `get-markdown-file`) and matching `structuredContent` (D8, D49, D51, D52).

### Local File & Markdown Retrieval

- File conversion tools require an absolute or `~`-prefixed path, validate Allowed Paths before checking existence, verify the target exists and is a readable regular file (rejecting directories and non-regular files such as devices, FIFOs, or sockets), convert it via `markitdown` (without applying Web URL raw-HTML rejection or a separate input file byte cap, and adding an actionable hint on `MissingDependencyException`), and return the derived Markdown Result text (D4, D16, D17, D22, D51, I2).
- `get-markdown-file` requires an absolute or `~`-prefixed path, validates the `.md`/`.markdown` extension case-insensitively on both the requested path and the `realpath` target, checks Allowed Paths before existence, verifies the target is a readable regular file, and returns the resolved path and verbatim UTF-8 contents as a Markdown Result without a separate byte cap (D8, D17, D26, D51, I2).
- Whenever Allowed Paths is active, Local File and Markdown File reads are validated against Allowed Paths after `~` expansion and `realpath` resolution before any existence or stat check (D6, I2).

### Web URL Conversion

- Web conversion tools validate the Web URL and every redirect hop against SSRF rules and pin outbound HTTP(S) connections to the validated IP address(es) (D14, I1).
- Non-2xx final HTTP responses fail conversion with a structured MCP tool error reporting the HTTP status code (D8, D12).
- Canonical `https://www.youtube.com/watch?v=...` and `https://www.bing.com/search?q=...` URLs pass directly to `markitdown` after redirect resolution and SSRF validation without downloading the response body (D10, D14).
- All other Web URLs download to a Temporary File whose extension is inferred from known `Content-Type` media types, then URL pathname, defaulting to `.html`, are converted by `markitdown`, and have their Temporary File deleted afterward regardless of outcome (D10, I4).
- Raw unconverted HTML returned by `markitdown` (such as JavaScript-rendered SPAs) is reported as a conversion failure, while empty or whitespace-only output on exit 0 returns an empty Markdown Result (D8, D16, D51).

### Git Repository Conversion

- `git-repo-to-markdown` / `convert-git-repo` validates the Git Repository identifier (public `http(s)` URL without embedded credentials, or GitHub `owner/repo` shorthand) and optional branch/tag/commit, validates DNS for `http(s)` URLs against SSRF rules, then invokes `repomix` through an ephemeral loopback proxy that validates and pins every outbound TCP connection within bounded timeout and stdout limits to produce a single non-empty Markdown Result with optional Tree-sitter compression and clean domain error formatting (D7, D8, D14, D29, D30, D51, I1, I3).

### Server Configuration, Transports & CLI

- The Operator serves Markdownify MCP over `stdio` (default) or stateless Streamable HTTP configured via CLI flags (`--transport`, `--http`, `--host`, `--port`, `--allow-unrestricted-paths`, `--toolset`, `--help`, `--version`, accepting both `--flag=value` and `--flag value` forms with trimmed/lowercased enum values) and environment variables, failing fast at startup on unknown/invalid flags or invalid `MD_*` conversion limit overrides (D1, D7, D32, D51).
- In `stdio` mode, Allowed Paths defaults to unrestricted when `MD_ALLOWED_PATHS` is unset (D6).
- In `http` mode, local file-input tools fail closed (`isError: true`) when `MD_ALLOWED_PATHS` is unset unless the Operator passes `--allow-unrestricted-paths` or `MCP_ALLOW_UNRESTRICTED_PATHS=true`, while Web URL and Git Repository tools remain available (D6).
- When `MD_ALLOWED_PATHS` is explicitly set in the environment but parses to zero directories (empty, whitespace-only, or delimiter-only), local file-input tools fail closed with a structured configuration error (D6, D8).
- Alongside `mcp-markdownify-server`, Markdownify MCP ships the standalone `mcp-markdownify` local CLI binary (`web`, `file`, `repo`, `read`, `--json`, `--`, `--help`, `--version`) over the shared domain core — resolving relative paths against `process.cwd()`, matching `stdio` `MD_ALLOWED_PATHS` semantics, failing fast on misplaced/unknown flags or invalid `MD_*` limits, writing raw Markdown (or `--json`) to `stdout` (exit `0`) and concise errors to `stderr` (exit `1`), and verified as the `cli` Form Factor in `harness e2e` and CI (D7, D37, D49, D58).

## Non-Functional Requirements

### Security

- Every Web URL, redirect hop, and `http(s)` Git Repository URL is blocked if it uses a non-`http(s)` scheme or resolves to a private, loopback, link-local, or reserved IP address, and outbound connections are pinned at connect time to validated public IP addresses to prevent DNS rebinding (D1, D14, I1).
- Filesystem reads respect Allowed Paths containment after symlink resolution before checking existence, and external CLIs are invoked via `execFile` with argument arrays rather than a shell (D6, I2, I3).
- Streamable HTTP defaults to loopback binding (`127.0.0.1`) and enforces `Host` and `Origin` header validation (HTTP 403 on violation) without built-in authentication (D1, D33, I5).

### Reliability & Resource Bounds

- Web URL fetches enforce a 30s timeout (`MD_FETCH_TIMEOUT_MS`, positive integer), 25 MB max download size (`MD_MAX_DOWNLOAD_BYTES`, positive integer), and 10 max redirects (`MD_MAX_REDIRECTS`, non-negative integer allowing `0`); `markitdown` enforces a 60s timeout (`MD_MARKITDOWN_TIMEOUT_MS`, positive integer) and 50 MB stdout buffer; `repomix` enforces a 120s timeout (`MD_REPOMIX_TIMEOUT_MS`, positive integer) and 100 MB stdout buffer; `mcp-markdownify-server` and `mcp-markdownify` validate all five `MD_*` limit env vars fail-fast at startup (D7).
- The server holds no persistent state across requests and cleans up every Temporary File on completion or error (D1, I4).

### Platforms, Packaging & Capabilities

- Markdownify MCP supports macOS, Linux, and Windows on Bun / Node.js >= 22 (verified on Node 22 and Node 24 in CI) with Python 3.11–3.14 provisioned via `uv` (`markitdown[all]`), and a slim Debian-based Docker image (`oven/bun:debian`) provisioned with `markitdown[pdf]` (D4).
- Converter capability limits (such as `image-to-markdown` without LLM vision config and Docker's slim `pdf` profile) are explicitly documented rather than silently hidden (D4, D22).

## Invariants

Statements that must always be true, however the system is used, in whatever order things happen, and whatever data
the outside world sends.

**Status:** _Decided_ invariants follow from a decision or requirement (the source column), or were confirmed
directly. _Proposed_ ones were inferred while building and need confirming. _Placeholder_ ones describe a stand-in
for an undecided rule and will change with it.

| #   | Invariant                                                                                                                                                                                                                                                                | Source                                            | Status  |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------- | ------- |
| I1  | Every Web URL, every redirect hop, and every `http(s)` Git Repository URL is validated as public `http:`/`https:`, resolves exclusively to public IP addresses, and connects only to those validated public IP addresses (connect-time IP pinning).                      | D1, D14                                           | Decided |
| I2  | Whenever Allowed Paths is active, every Local File and Markdown File read resolves (after `~` expansion and `realpath`) inside an Allowed Path before any existence, regular-file, or readability check — no `..`, symlink escape, or existence disclosure is permitted. | Local File & Markdown Retrieval, D6               | Decided |
| I3  | External CLIs (`markitdown`, `repomix`) are always invoked via `execFile` with explicit argument arrays and validated repository/branch inputs, never through a shell.                                                                                                   | D1, Security                                      | Decided |
| I4  | Every Temporary File created during Web URL conversion is written in a private random temp directory and deleted on both success and failure.                                                                                                                            | Web URL Conversion, Reliability & Resource Bounds | Decided |
| I5  | Streamable HTTP rejects invalid `Host` headers (DNS-rebinding protection) and disallowed browser `Origin` headers with HTTP 403.                                                                                                                                         | D1, D33                                           | Decided |

## Not Yet in Scope

- Multi-tenant hosting, built-in HTTP authentication, and rate limiting — operators place HTTP mode behind an authenticating reverse proxy when exposing beyond loopback (D1).
- Built-in LLM vision/OCR integration or API key management for image description (D4).
- Full `markitdown[all]` dependency profile in the slim Docker image (D4).
- Outbound operator HTTP/SOCKS proxy routing (`HTTP_PROXY`/`HTTPS_PROXY`/`ALL_PROXY`) — outbound Web URL and Git Repository traffic assumes direct egress with connect-time IP pinning (D14).
- Server-side output windowing or character truncation (`start_index`, `max_length`) — conversions return full untruncated Markdown (D49).
- Caller-supplied custom HTTP request headers or cookies for authenticated Web URLs (D59).
- Offline wire-level HTTP cassette replay proxy — verification uses deterministic mock DD scenarios plus multi-form-factor offline and live E2E checks (D37).
- Separate `yt-dlp` or direct YouTube caption XML scraping — YouTube URLs continue delegating to `markitdown[all]` (D4, D10, D14).

## Decision Log

### D1. Single-operator stateless MCP server scope

- **Decided (2026-11-25):** Markdownify MCP is a single-operator, stateless MCP server focused on reliable, security-hardened conversion of local files, web URLs, and Git repositories to Markdown (and reading existing Markdown files) across local, Docker, and HTTP deployments. Multi-tenant hosting, built-in HTTP authentication, and rate limiting are out of scope; operators place HTTP mode behind an authenticating reverse proxy when exposing beyond loopback.

### D4. Supported platforms, runtime profiles, and converter capability boundaries

- **Decided (2026-11-25):** Target macOS, Linux, and Windows on Bun and Node.js >= 22 (verified on Node 22 and 24 in CI) with Python 3.11–3.14 locked via `uv` (`markitdown[all]` locally), plus a slim Debian-based Docker image (`oven/bun:debian`) provisioned with `markitdown[pdf]`. Delegate conversion to `markitdown` without integrating built-in LLM vision API keys, and explicitly document/surface capability limits (such as image conversion without vision config and Docker's slim `pdf` profile) rather than hiding them.

### D6. File Access Policy and `MD_ALLOWED_PATHS` boundaries

- **Decided (2026-11-28):** `MD_ALLOWED_PATHS` is the sole environment variable for configuring `Allowed Paths` (legacy `MD_SHARE_DIR` is removed). In `stdio` mode, `Allowed Paths` defaults to unrestricted when `MD_ALLOWED_PATHS` is unset for local ergonomics. In `--transport=http` mode, when `MD_ALLOWED_PATHS` is unset and neither `--allow-unrestricted-paths` nor `MCP_ALLOW_UNRESTRICTED_PATHS=true` is configured, the server still starts and serves Web URL and Git Repository tools, while all local file-input tools across the active Toolset (`convert-local-file` and `get-markdown-file` in `compact`; `pdf-to-markdown`, `image-to-markdown`, `audio-to-markdown`, `docx-to-markdown`, `xlsx-to-markdown`, `pptx-to-markdown`, and `get-markdown-file` in `classic`) fail closed with a structured MCP tool error (`isError: true`). Whenever `MD_ALLOWED_PATHS` is explicitly set (`!== undefined`) but parses to zero directory entries (empty, whitespace-only, or delimiter-only such as `":"`), local file-input tools fail closed with a structured configuration error rather than falling back to unrestricted access.

### D7. Bounded timeouts, size/redirect limits, `MD_*` overrides, and fail-fast startup validation

- **Decided (2026-12-01):** Enforce concrete defaults and bounded subprocess stdout buffers across all conversions: 30-second Web URL fetch timeout (`MD_FETCH_TIMEOUT_MS`, positive integer), 25 MB max Web URL download size (`MD_MAX_DOWNLOAD_BYTES`, positive integer, aborting before buffering unbounded bodies), 10 max redirect hops (`MD_MAX_REDIRECTS`, non-negative integer allowing `0`), 60-second `markitdown` timeout (`MD_MARKITDOWN_TIMEOUT_MS`, positive integer) with 50 MB stdout buffer, and 120-second `repomix` timeout (`MD_REPOMIX_TIMEOUT_MS`, positive integer) with 100 MB stdout buffer. Both `mcp-markdownify-server` and `mcp-markdownify` validate all five `MD_*` env vars fail-fast at startup: unset, empty, or whitespace-only values fall back to defaults, while invalid non-empty values write a clear error to `stderr` and exit `1` before serving `tools/list` or touching external systems; per-domain limit parsers remain in place for library and harness callers.

### D8. Uniform single-line structured error contract

- **Decided (2026-11-26):** Return structured MCP tool errors (`isError: true`) formatted as a single concise human-readable line (never raw Zod JSON dumps or raw `execFile` command strings) for all invalid tool inputs, policy denials, and runtime/subprocess failures — including `repomix` missing binary (`ENOENT`), timeout (`Conversion timed out after <ms>ms`), and non-zero exit failures (`Conversion failed: <reason>`).

### D10. Web URL format inference and canonical YouTube/Bing pass-through

- **Decided (2026-11-25):** Canonical `https://www.youtube.com/watch?v=...` and `https://www.bing.com/search?q=...` URLs pass directly to `markitdown` after redirect resolution and SSRF validation (cancelling the fetch body without downloading it or staging a Temporary File; D14). For all other downloaded Web URLs, infer the Temporary File extension from known HTTP `Content-Type` media types first (HTML, PDF, DOCX/XLSX/PPTX, common image and audio formats, plain text, Markdown, XML, JSON, CSV), fall back to a recognized URL pathname extension, and default to `.html` when neither identifies a known type.

### D12. Non-2xx HTTP responses fail conversion

- **Decided (2026-11-25):** When fetching a Web URL, if the final HTTP response status is outside `200–299`, fail conversion with a structured MCP tool error (`isError: true`) reporting the HTTP status code instead of converting the remote error page body.

### D14. Connect-time IP pinning on Web URL and Git Repository fetches

- **Decided (2026-12-01):** Validate DNS on every Web URL redirect hop and pin outbound HTTP(S) connections directly to the validated public IP address(es) (using `node:http`/`node:https` with a pinned custom `lookup` callback preserving `Host` and TLS SNI) so no second DNS resolution occurs between check and connect. Route `repomix`/`git` subprocess traffic through an ephemeral authenticated per-call loopback (`127.0.0.1`) proxy that resolves DNS once per target host, validates all returned IPs against private/reserved ranges, and connects directly to the validated public IP (covering both initial hosts and HTTP redirects within `git`, assuming direct egress per D1 rather than operator `HTTP_PROXY`/`SOCKS` routing).

### D16. `markitdown` exit-0 output handling (empty output and Web-only raw HTML rejection)

- **Decided (2026-11-26):** When `markitdown` exits 0 with empty or whitespace-only output (such as an image without LLM vision config or a blank page), return an empty Markdown Result rather than failing. Rejecting `markitdown` stdout that starts with `<!DOCTYPE` or `<html` applies only to Web URL conversions (to detect JS-rendered SPAs), never to Local File conversions.

### D17. Local file path shape, pre-validation, and no separate input byte cap

- **Decided (2026-11-26):** Both local file conversion tools and `get-markdown-file` require an absolute path (POSIX `/...`, Windows drive `C:\`/`C:/`, or Windows UNC `\\...`) or a `~`-prefixed home-relative path (`~`, `~/...`), rejecting bare relative paths at validation time. Before invoking `markitdown` or reading the file, verify the target exists, is a regular file (rejecting directories and non-regular files such as devices, FIFOs, or sockets), and is readable, returning clean structured domain errors immediately instead of surfacing a Python traceback. Enforce no separate local input file byte cap, relying on `markitdown`'s timeout and stdout buffer bounds (D7) because local files are operator-controlled.

### D22. Actionable hint on `markitdown` missing optional dependency errors

- **Decided (2026-11-26):** When `markitdown` fails with a `MissingDependencyException` (such as audio or Office extras missing in the slim Docker `pdf` image, D4), include an actionable hint explaining that the format requires the full `markitdown[all]` local install rather than the slim Docker `pdf` profile.

### D26. `get-markdown-file` extension validation and verbatim `realpath` retrieval

- **Decided (2026-11-26):** `get-markdown-file` requires a `.md` or `.markdown` extension case-insensitively on both the requested path and the `realpath`-resolved target (checked after `Allowed Paths` containment, I2), preventing a `.md` symlink from reading a non-Markdown file inside `Allowed Paths`. It returns a derived `Markdown Result` whose `path` is the `realpath`-resolved file path and whose `text` preserves the exact UTF-8 contents verbatim (including empty or whitespace-only files, without D16 whitespace trimming).

### D29. Reject embedded credentials in Git Repository URLs

- **Decided (2026-11-26):** Reject `http:`/`https:` Git Repository URLs containing embedded username or password credentials (e.g. `https://token@github.com/owner/repo`) at validation time so secrets cannot leak into subprocess arguments, logs, or error messages.

### D30. Empty or whitespace-only `repomix` output is an error

- **Decided (2026-11-26):** Unlike `markitdown` (D16), if `repomix` exits 0 with empty or whitespace-only stdout, fail conversion with a structured MCP tool error (`repomix produced no output...`) rather than returning an empty `Markdown Result`.

### D32. Server CLI flags, enum normalization, help/version, and fail-fast parsing

- **Decided (2026-12-01):** Startup CLI argument parsing for `mcp-markdownify-server` supports `--transport=<stdio|http>`, `--http` (shorthand for `--transport=http`), `--host=<host>`, `--port=<1..65535>`, `--allow-unrestricted-paths`, `--toolset=<classic|compact>`, `--help`, and `--version`, accepting both `--flag=value` and space-separated `--flag value` forms for value-taking flags. Trim surrounding whitespace and lowercase enum Server Configuration values (`MCP_TRANSPORT`, `MCP_TOOLSET`, `--transport`, `--toolset`, matching `MCP_ALLOW_UNRESTRICTED_PATHS`); empty or whitespace-only env vars fall back to defaults (`stdio`, `compact`), while explicit empty CLI flags, unknown flags, missing flag values, invalid values, or unexpected positional arguments fail fast at startup with a clear configuration error.

### D33. Stateless Streamable HTTP routing and non-loopback `Host`/`Origin` defaults

- **Decided (2026-11-26):** Streamable HTTP serves `POST /mcp` and `POST /` exclusively (returning JSON-RPC HTTP 404 on unknown paths and HTTP 405 with `Allow: POST` on non-POST methods; no unauthenticated `/health` endpoint). When bound to a non-loopback host, any syntactically valid `Host` header is allowed unless `MCP_ALLOWED_HOSTS` is configured, browser `Origin` headers are rejected with HTTP 403 unless listed in `MCP_ALLOWED_ORIGINS` (I5), and startup logs a stderr warning recommending an authenticating reverse proxy.

### D37. End-to-end verification across all seven Form Factors (`harness e2e` & `harness docker`)

- **Decided (2026-12-01):** Verify Markdownify MCP end-to-end via the DD harness (`bun run harness e2e` and `bun run harness docker`, with `scripts/docker-smoke-test.sh` delegating to `harness docker`) across all seven supported Form Factors: six MCP Form Factors driven with real MCP SDK clients (`node-stdio`, `bun-stdio`, `local-http`, `docker-stdio`, `docker-http`, and `npm-package` packing with `npm pack` into a fresh temp directory to verify `preinstall`/`uv sync`, `mcp-markdownify-server`, and `mcp-markdownify` with optional `--reuse-venv`) plus the standalone `cli` Form Factor (`node dist/cli.js`, `full` profile, exercised in PR CI and Node 22/24 smoke checks; D58). `harness e2e` defaults to `node-stdio` and the `compact` Toolset, supports `--form=`, `--all`, `--category=`, `--case=`, `--toolset=`, `--url=`/`--file=` + `--tool=`, `--json`, `--preview`, `--no-build`, and `--reuse-venv`, enforces per-case timeouts, and guarantees cleanup of every spawned process, container, and temporary directory. Each Verification Case declares per-profile expectations (`full` `markitdown[all]` vs. `slim-pdf` `markitdown[pdf]` expecting `D22` hints on non-PDF Office binaries; `audio-to-markdown` / `test.wav` is excluded from offline `local-binary` because `AudioConverter` calls Google Speech Recognition over the network), and HTTP Form Factors additionally verify `Host`/`Origin` 403 (`I5`), 404/405 `Allow: POST` (`D33`), and `D6` fail-closed local file blocking.

### D38. Curated Verification Corpus, real binary fixtures, and ad-hoc probes

- **Decided (2026-11-27):** Maintain a curated, versioned Verification Corpus manifest (`corpus/manifest.json`) grouped by input category and tool (static webpages/redirects, JS-rendered SPAs, hosted binary documents, YouTube/Bing, multi-language Git repositories, and offline local binaries) backed by minimal, real, valid binary fixtures in `src/sample-data/` (`test.pdf`, `test.docx`, `test.xlsx`, `test.pptx`, `test.jpg`, `test.wav`, `test.md`), while supporting ad-hoc `--url=` / `--file=` probes on the CLI without editing the manifest.

### D39. Three-way verification outcome classification (`PASS`/`FAIL`/`BLOCKED`), exit codes, and report categories

- **Decided (2026-11-27):** Classify every end-to-end verification check into `PASS`, `FAIL` (server bug, contract violation, timeout, or broken guard), or `BLOCKED` (explicitly matched upstream rate-limit, CAPTCHA, anti-bot wall, or third-party outage such as YouTube/Bing bot walls), emitting human-readable text or machine-readable JSON. `CaseOutcome["category"]` declares explicit non-corpus categories `"contract"`, `"transport"`, and `"ad-hoc"` alongside corpus categories. `bun run harness e2e` exits `0` only when all checks pass (`FAIL === 0 && BLOCKED === 0`), `1` when any check fails (`FAIL > 0`), and `2` when zero checks fail but one or more external targets are `BLOCKED` (`FAIL === 0 && BLOCKED > 0`), with no opt-in flag required.

### D47. Complete explicit `ToolAnnotations` and top-level `Tool.title`

- **Decided (2026-11-27):** Every exposed MCP tool explicitly declares top-level `title` (matching `annotations.title`) and all four `ToolAnnotations` boolean hints (`readOnlyHint`, `destructiveHint`, `idempotentHint`, `openWorldHint`) with no omitted defaults: `readOnlyHint: true`, `destructiveHint: false`, `idempotentHint: true`, and `openWorldHint: true` for network/remote tools or `openWorldHint: false` for local filesystem tools.

### D48. Server `instructions`, `Implementation` metadata, rich tool descriptions, and `tools/list` cache hints

- **Decided (2026-11-27):** Provide concise server-level `instructions` on `Server` (cross-tool routing guidance, local-path and HTTP-mode rules, and capability caveats), enrich `Server` `Implementation` metadata (`title`, `description`, `websiteUrl`), expand every tool description to 2–4 concise sentences covering what it does, when to use it vs. sibling tools, and key limits (JS-rendered SPAs, slim Docker `pdf` profile, image metadata-only limit) while giving every parameter a concise single-sentence non-empty description, and advertise `cacheHints: { ttlMs: 3_600_000, cacheScope: "public" }` on `tools/list` and `server/discover` for 2026-07-28 MCP clients.

### D49. Typed `outputSchema`, `structuredContent`, and full untruncated Markdown output

- **Decided (2026-11-27):** Declare a JSON Schema `outputSchema` on every MCP tool and return matching `structuredContent` on successful `tools/call` responses (`{ markdown: string }` for conversion tools; `{ path: string, markdown: string }` for `get-markdown-file`) alongside backwards-compatible `content` text blocks (`Output file: <path>` + text for `get-markdown-file`), returning full untruncated Markdown without imposing a server-side character cap (relying on D7 bounds, `compress`, and client-side context management). Error responses (`isError: true`) omit `structuredContent` and keep the D8 single-line text error format.

### D51. Default `compact` Toolset, opt-in 11-tool `classic` surface, and single-page `tools/list`

- **Decided (2026-12-01):** Expose the 4 capability-aligned tools (`convert-web-url`, `convert-local-file`, `convert-git-repo`, `get-markdown-file`) as the default **Toolset** (`compact`) — cleanly separating `openWorldHint: true` vs. `false`, HTTP `D6` local-file gating, and `outputSchema` shapes while minimizing tool-definition token overhead — and keep all 11 format-specific tools (`youtube-to-markdown`, `pdf-to-markdown`, `bing-search-to-markdown`, `webpage-to-markdown`, `image-to-markdown`, `audio-to-markdown`, `docx-to-markdown`, `xlsx-to-markdown`, `pptx-to-markdown`, `git-repo-to-markdown`, `get-markdown-file`) available as an opt-in `classic` Toolset (`--toolset=classic` CLI flag or `MCP_TOOLSET=classic` env var; CLI wins, invalid values fail fast per D32). Specialized file and web tools continue delegating to the converter without per-tool extension or domain restrictions beyond security and routing rules, and project docs stay in sync with the exposed surface. `tools/call` strictly enforces the active Toolset (`"Error: Tool not found"`, D8), and because `tools/list` returns the entire active Toolset in a single page without pagination cursors, any unrecognized `cursor` string is rejected with JSON-RPC `-32602` (`InvalidParams`).

### D52. Gemini-safe wire `inputSchema` with per-tool runtime strict argument validation

- **Decided (2026-11-27):** Keep wire JSON Schema `inputSchema` definitions flat and free of Gemini-incompatible keywords (`additionalProperties`, `$schema`, `$ref`, `$defs`) for 100% Anthropic/Gemini/OpenAI compatibility, while enforcing strict per-tool unknown-key rejection at runtime via Zod `.strict()` schemas returning concise single-line `isError: true` errors (D8).

### D58. Standalone `mcp-markdownify` local CLI contract

- **Decided (2026-12-01):** Alongside `mcp-markdownify-server` (D1), Markdownify MCP ships the standalone local CLI binary `mcp-markdownify` (`bin["mcp-markdownify"]: "dist/cli.js"`) over the same shared domain core with four explicit subcommands mirroring the default `compact` Toolset (D51): `web <url>`, `file <path>`, `repo <url|owner/repo> [--branch <ref>] [--compress]`, and `read <path>`, plus `--help` (and no-arg invocation) and `--version` (printing to `stdout` and exiting `0`), `--json` on all four subcommands, and `--` end-of-options sentinel before positional targets. `file` and `read` resolve relative paths against `process.cwd()` (while MCP tools keep D17 bare-relative rejection) and enforce MCP `stdio`-matching `MD_ALLOWED_PATHS` semantics (D6, I2). On success, `stdout` receives verbatim untruncated Markdown (exit `0`, no extra headers, matching D16/D26/D49) or single-line `--json` matching MCP `structuredContent` (`{"markdown":"..."}` / `{"path":"...","markdown":"..."}`); on any unknown/misplaced flag (`--branch`/`--compress` are `repo`-only), missing/extra arg, invalid non-empty `MD_*` limit (D7), policy denial, or conversion error, `stderr` receives a concise single-line error with empty `stdout` and exit `1` (D8).

### D59. Unauthenticated Web URL fetches only

- **Decided (2026-12-01):** Web URL conversions send unauthenticated HTTP requests only; caller-supplied custom request headers, authentication tokens, and cookies are out of scope (relates to D1, D14).

## Undecided Questions

_(None — all open questions have been resolved.)_

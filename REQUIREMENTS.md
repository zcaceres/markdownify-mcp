# Markdownify MCP Requirements

What is true however Markdownify MCP is used: terminology, rules, invariants (I#), decisions (D#) and open questions (U#).
One numbering covers every journey; a new decision, question or invariant takes the next number, whichever journey
raised it. Everything here says what's true now; git keeps how it got there (`git log --grep D7`). Ids never move: a
number is never reused, a resolved question points to its decision under [Resolved questions](#resolved-questions),
and a withdrawn decision keeps its heading as one line.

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

Where the context came from: briefs, documents, designs, tickets, code, people. Re-read them before deciding
something they cover.

- [README.md](README.md): project overview, setup, transport/Docker usage, environment variables, and tool list (read 2026-11-25).
- [src/](src/): current TypeScript implementation (`index.ts`, `server.ts`, `tools.ts`, `Markdownify.ts`, `http.ts`, `utils.ts`) and tests (read 2026-11-25).
- [package.json](package.json), [pyproject.toml](pyproject.toml), [Dockerfile](Dockerfile), [preinstall.js](preinstall.js), [scripts/docker-smoke-test.sh](scripts/docker-smoke-test.sh): runtime, packaging, Python dependency profiles, and container setup (read 2026-11-25).
- External MCP best-practice docs (read 2026-11-27): MCP 2025/2026 specification (`modelcontextprotocol.io`), Anthropic _Writing Effective Tools for Agents_ & MCP server best practices, Google Gemini API / Gemini CLI MCP schema compatibility docs, and OpenAI ChatGPT Apps / Responses API / Agents SDK MCP guidelines.
- Sibling `fetch-mcp` comparison & pre-v2.0 design decisions (2026-12-01).

## Terminology

The vocabulary. Documents, code and harness commands use these words and no others; a new word, or a change to one,
is a decision. Each entry cites the decisions behind it. An entry marked _(proposed)_ was inferred, not confirmed. A
noun marked _(derived)_ is computed from others, never stored, and its entry says how.

### Actors

- **MCP Client:** an AI agent, desktop app, or MCP-compatible caller that discovers and invokes tools over stdio or Streamable HTTP (D1, D2).
- **Operator:** a developer, user, or container orchestrator that installs dependencies, configures flags/environment variables, and runs the server (D1, D2).
- **CLI User:** a local human, shell script, or shell-based agent that invokes `mcp-markdownify` directly from a terminal for one-shot conversions or Markdown retrieval (D2, D58, D60, D62).

### Nouns

- **Local File:** a non-Markdown file on the host filesystem (PDF, image, audio, DOCX, XLSX, PPTX) targeted by path for conversion (D3, D5).
- **Web URL:** an `http:` or `https:` URL (webpage, YouTube video, Bing search results, or hosted document) targeted for conversion (D3, D5).
- **Git Repository:** a remote Git repository identified by an `http(s)` URL or GitHub `owner/repo` shorthand, optionally qualified by branch/tag/commit and compression flag (D3, D5).
- **Markdown File:** an existing local `.md` or `.markdown` file (case-insensitive) read directly without conversion (D3, D5, D8).
- **Markdown Result** _(derived)_: the Markdown `text` (and resolved `path` when retrieving a Markdown File) produced on demand by converting a source or retrieving a Markdown File; never persisted by the server (D1, D5).
- **Allowed Paths:** the Operator-configured list of directories (`MD_ALLOWED_PATHS`) bounding filesystem reads after `~` expansion and realpath resolution (D5, D6, D23).
- **File Access Policy** _(derived)_: the effective local-file access mode (`unrestricted`, `allowed-paths`, or HTTP fail-closed `disabled`) computed from Server Configuration and `MD_ALLOWED_PATHS` (D5, D6, D9, D23, D24, D35).
- **Server Configuration:** the Operator-supplied CLI flags and environment variables (`transport`, `host`, `port`, `allowedHosts`, `allowedOrigins`, `allowUnrestrictedPaths`, `toolset`, `MARKITDOWN_PATH`, `REPOMIX_PATH`, `MD_ALLOWED_PATHS`) parsed at startup (D2, D5, D6, D23, D51).
- **Toolset:** the active MCP tool catalog selected by Server Configuration — either `compact` (default, the 4 capability-aligned tools: `convert-web-url`, `convert-local-file`, `convert-git-repo`, `get-markdown-file`) or `classic` (opt-in `--toolset=classic` / `MCP_TOOLSET=classic`, the 11 format-specific tools per D3) (D3, D51).
- **Startup Diagnostic** _(derived)_: an informational notice or warning emitted on HTTP server startup describing the active File Access Policy or non-loopback host binding (D5, D9, D23, D24, D33, D36).
- **Temporary File:** a transient file written in a private random temp directory during Web URL download and deleted after conversion completes or fails (D5).
- **Form Factor:** one of the seven supported runtime and packaging targets (`node-stdio`, `bun-stdio`, `local-http`, `docker-stdio`, `docker-http`, `npm-package`, `cli`), defined by its runtime, transport or CLI surface, and Python dependency profile (`full` vs `slim-pdf`) (D4, D37, D44, D46, D58, D64).
- **Verification Corpus:** the versioned manifest (`corpus/manifest.json`) and real binary fixtures (`src/sample-data/`) defining curated real-internet inputs and offline `local-binary` inputs (PDF, DOCX, XLSX, PPTX, JPG, MD; `audio-to-markdown` / `test.wav` is excluded from offline `local-binary` and verified separately when network speech recognition is available) (D38, D42, D44, D46).
- **Verification Case:** a single input target in the Verification Corpus (or an ad-hoc CLI probe) specifying tool, arguments, category, per-profile expectations (`full` vs `slim-pdf`), and optional upstream `BLOCKED` matchers (D38, D39, D44, D46).
- **Verification Report** _(derived)_: the structured summary of `PASS`, `FAIL`, and `BLOCKED` outcomes (across Verification Corpus categories plus `"ad-hoc"`, `"contract"`, and `"transport"` checks), durations, and diagnostics computed across executed Form Factors and Verification Cases, rendered as human-readable text or JSON (D39, D40, D41, D46, D54).
- **Tool Contract Audit** _(derived)_: the pass/fail summary and list of contract issues computed by checking a Toolset's tool definitions against D47, D48, D49, and D52 cross-provider rules (D47, D48, D49, D52, D55).

### Verbs

- **convert:** transform a Local File, Web URL, or Git Repository into a Markdown Result via `markitdown` or `repomix` (D3, D5).
- **retrieve:** read an existing Markdown File directly and return its path and contents as a Markdown Result (D3, D5).
- **validate:** check external inputs, paths, URLs, redirect targets, repository identifiers, branch names, and HTTP headers at the system boundary before acting (D5, D6, D8).
- **serve:** run the MCP server over `stdio` or stateless Streamable HTTP according to Server Configuration (D1, D5, D6).
- **verify:** execute Verification Cases (or ad-hoc probes) and transport/contract checks against one or more Form Factors as a real MCP Client and produce a Verification Report (D37, D39, D40, D46, D55).
- **audit:** inspect an active Toolset's definitions against cross-provider MCP contract rules to produce a Tool Contract Audit (D47, D48, D49, D52, D55).

## External Systems

Everything outside the system that it talks to, time included. Each is mocked in `src/integrations/<system>/` for the
harness. When an external system computes a value for us, its rule for it is recorded here, as that system's, not as a
D#.

| System                        | What we need from it                                                                                                                                      | Source                                                                                                                                                                                   |
| ----------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `markitdown` CLI              | Convert local files, downloaded temp files, and allowlisted YouTube/Bing URLs to Markdown (`all` profile locally, `pdf` profile in Docker)                | [src/Markdownify.ts](src/Markdownify.ts), D4                                                                                                                                             |
| `repomix` CLI                 | Clone and pack a remote Git Repository into a single Markdown document (optional branch/tag/commit and Tree-sitter compression)                           | [src/Markdownify.ts](src/Markdownify.ts), D3                                                                                                                                             |
| DNS & Remote HTTP/HTTPS Hosts | Resolve hostnames for SSRF validation and connect to pinned public IP addresses for Web URL fetches (manual redirect traversal) and Git Repository clones | [src/utils.ts](src/utils.ts), [src/Markdownify.ts](src/Markdownify.ts), [src/shared/pinned-http.ts](src/shared/pinned-http.ts), [src/shared/pinned-proxy.ts](src/shared/pinned-proxy.ts) |
| Local Filesystem              | Read Local Files and Markdown Files, resolve symlinks (`realpath`), and create/clean up Temporary Files                                                   | [src/utils.ts](src/utils.ts), [src/Markdownify.ts](src/Markdownify.ts)                                                                                                                   |
| `uv` / Python runtime         | Provision the locked `.venv` containing `markitdown` during install/setup                                                                                 | [preinstall.js](preinstall.js), [pyproject.toml](pyproject.toml)                                                                                                                         |
| Clock                         | Enforce fetch and subprocess timeouts                                                                                                                     | D7                                                                                                                                                                                       |

## Functional Requirements

### MCP Tool Surface & Error Contract

- The server exposes the 4 capability-aligned tools (`convert-web-url`, `convert-local-file`, `convert-git-repo`, `get-markdown-file`) as the default `compact` Toolset, or the 11 format-specific MCP tools (`youtube-to-markdown`, `pdf-to-markdown`, `bing-search-to-markdown`, `webpage-to-markdown`, `image-to-markdown`, `audio-to-markdown`, `docx-to-markdown`, `xlsx-to-markdown`, `pptx-to-markdown`, `git-repo-to-markdown`, `get-markdown-file`) when configured with `--toolset=classic` / `MCP_TOOLSET=classic`, keeping project documentation in sync with them (D3, D51).
- Every exposed tool declares top-level `title`, all four explicit `ToolAnnotations` booleans (`readOnlyHint`, `destructiveHint`, `idempotentHint`, `openWorldHint`), 2–4 sentence tool descriptions and concise single-sentence non-empty parameter descriptions, a Gemini-safe flat `inputSchema` (without `additionalProperties`, `$schema`, `$ref`, `$defs`), and a JSON Schema `outputSchema`; the server advertises `Implementation` metadata, `instructions`, and `cacheHints` for `tools/list` and `server/discover`, and rejects unrecognized `tools/list` pagination `cursor` strings with JSON-RPC `-32602` (D47, D48, D49, D52, D57).
- Every tool validates its inputs strictly per tool at the boundary (rejecting unknown keys and invalid types) and returns a structured MCP tool error (`isError: true`, omitting `structuredContent`) for invalid arguments, unexposed tools, policy rejections, or runtime conversion failures; successful calls return untruncated Markdown in both `content` text blocks and matching `structuredContent` (D8, D49, D50, D51, D52).

### Local File & Markdown Retrieval

- File conversion tools require an absolute or `~`-prefixed path, validate Allowed Paths before checking existence, verify the target exists and is a readable regular file, convert it via `markitdown` (without applying Web URL raw-HTML rejection or a separate input file byte cap), and return the derived Markdown Result text (D3, D4, D5, D17, D18, D19, D20).
- `get-markdown-file` requires an absolute or `~`-prefixed path, validates the `.md`/`.markdown` extension case-insensitively on both the requested path and the `realpath` target, checks Allowed Paths before existence, verifies the target is a readable regular file, and returns the resolved path and verbatim UTF-8 contents as a Markdown Result without a separate byte cap (D3, D5, D8, D17, D18, D19, D21, D25, D26, D27).
- Whenever Allowed Paths is active, Local File and Markdown File reads are validated against Allowed Paths after `~` expansion and `realpath` resolution (D6, I2).

### Web URL Conversion

- Web conversion tools validate the Web URL and every redirect hop against SSRF rules and pin outbound HTTP(S) connections to the validated IP address(es) (D5, D14, I1).
- Non-2xx final HTTP responses fail conversion with a structured MCP tool error reporting the HTTP status code (D8, D12).
- Canonical `https://www.youtube.com/watch?v=...` and `https://www.bing.com/search?q=...` URLs pass directly to `markitdown` after redirect resolution and SSRF validation without downloading the response body (D10, D14).
- All other Web URLs download to a Temporary File whose extension is inferred from known `Content-Type` media types, then URL pathname, defaulting to `.html`, are converted by `markitdown`, and have their Temporary File deleted afterward regardless of outcome (D5, D10, D15, I4).
- Raw unconverted HTML returned by `markitdown` (such as JavaScript-rendered SPAs) is reported as a conversion failure, while empty or whitespace-only output on exit 0 returns an empty Markdown Result (D3, D8, D16).

### Git Repository Conversion

- `git-repo-to-markdown` validates the Git Repository identifier (public `http(s)` URL without embedded credentials, or GitHub `owner/repo` shorthand) and optional branch/tag/commit, validates DNS for `http(s)` URLs against SSRF rules, then invokes `repomix` through an ephemeral loopback proxy that validates and pins every outbound TCP connection within bounded timeout and stdout limits to produce a single non-empty Markdown Result with optional Tree-sitter compression (D3, D5, D7, D14, D28, D29, D30, D31, I1, I3).

### Server Configuration, Transports & CLI

- The Operator serves Markdownify MCP over `stdio` (default) or stateless Streamable HTTP configured via CLI flags (`--transport`, `--http`, `--host`, `--port`, `--allow-unrestricted-paths`, `--toolset`, `--help`, `--version`, accepting both `--flag=value` and `--flag value` forms) and environment variables, failing fast at startup on unknown/invalid flags or invalid `MD_*` conversion limit overrides (D1, D2, D5, D32, D53, D56).
- In `stdio` mode, Allowed Paths defaults to unrestricted when `MD_ALLOWED_PATHS` is unset (D6, D23).
- In `http` mode, local file-input tools fail closed (`isError: true`) when `MD_ALLOWED_PATHS` is unset unless the Operator passes `--allow-unrestricted-paths` or `MCP_ALLOW_UNRESTRICTED_PATHS=true`, while Web URL and Git Repository tools remain available (D6, D9, D23).
- When `MD_ALLOWED_PATHS` is explicitly set in the environment but parses to zero directories (empty, whitespace-only, or delimiter-only), local file-input tools fail closed with a structured configuration error (D8, D24).
- Alongside `mcp-markdownify-server`, Markdownify MCP ships the standalone `mcp-markdownify` local CLI binary (`web`, `file`, `repo`, `read`, `--json`, `--help`, `--version`) over the shared domain core — resolving relative paths against `process.cwd()`, matching `stdio` `MD_ALLOWED_PATHS` semantics, failing fast on misplaced/unknown flags or invalid `MD_*` limits, writing raw Markdown (or `--json`) to `stdout` (exit `0`) and concise errors to `stderr` (exit `1`), and verified as the `cli` Form Factor in `harness e2e` and CI (D58, D60, D61, D62, D63, D64).

## Non-Functional Requirements

### Security

- Every Web URL, redirect hop, and `http(s)` Git Repository URL is blocked if it uses a non-`http(s)` scheme or resolves to a private, loopback, link-local, or reserved IP address, and outbound connections are pinned at connect time to validated public IP addresses to prevent DNS rebinding (D1, D14, I1).
- Filesystem reads respect Allowed Paths containment after symlink resolution, and external CLIs are invoked via `execFile` with argument arrays rather than a shell (D6, I2, I3).
- Streamable HTTP defaults to loopback binding (`127.0.0.1`) and enforces `Host` and `Origin` header validation (HTTP 403 on violation) without built-in authentication (D1, I5).

### Reliability & Resource Bounds

- Web URL fetches enforce a 30s timeout (`MD_FETCH_TIMEOUT_MS`), 25 MB max download size (`MD_MAX_DOWNLOAD_BYTES`), and 10 max redirects (`MD_MAX_REDIRECTS`); `markitdown` enforces a 60s timeout (`MD_MARKITDOWN_TIMEOUT_MS`) and 50 MB stdout buffer; `repomix` enforces a 120s timeout (`MD_REPOMIX_TIMEOUT_MS`) and 100 MB stdout buffer; `mcp-markdownify-server` validates all five `MD_*` limit env vars fail-fast at startup (D7, D13, D28, D56).
- The server holds no persistent state across requests and cleans up every Temporary File on completion or error (D1, I4).

### Platforms, Packaging & Capabilities

- Markdownify MCP supports macOS, Linux, and Windows on Bun / Node.js >= 22 (verified on Node 22 and Node 24 in CI) with Python 3.11–3.14 provisioned via `uv` (`markitdown[all]`), and a slim Debian-based Docker image (`oven/bun:debian`) provisioned with `markitdown[pdf]` (D4, D11).
- Converter capability limits (such as `image-to-markdown` without LLM vision config and Docker's slim `pdf` profile) are explicitly documented rather than silently hidden (D4).

## Invariants

Statements that must always be true, however the system is used, in whatever order things happen, and whatever data
the outside world sends.

**Status:** _Decided_ invariants follow from a decision or requirement (the source column), or were confirmed
directly. _Proposed_ ones were inferred while building and need confirming. _Placeholder_ ones describe a stand-in
for an undecided rule and will change with it.

| #   | Invariant                                                                                                                                                                                                                                           | Source      | Status  |
| --- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------- | ------- |
| I1  | Every Web URL, every redirect hop, and every `http(s)` Git Repository URL is validated as public `http:`/`https:`, resolves exclusively to public IP addresses, and connects only to those validated public IP addresses (connect-time IP pinning). | D1, D5, D14 | Decided |
| I2  | Whenever Allowed Paths is active, every Local File and Markdown File read resolves (after `~` expansion and `realpath`) inside an Allowed Path — no `..` or symlink escape is permitted.                                                            | D5, D6      | Decided |
| I3  | External CLIs (`markitdown`, `repomix`) are always invoked via `execFile` with explicit argument arrays and validated repository/branch inputs, never through a shell.                                                                              | D1, D5      | Decided |
| I4  | Every Temporary File created during Web URL conversion is written in a private random temp directory and deleted on both success and failure.                                                                                                       | D5          | Decided |
| I5  | Streamable HTTP rejects invalid `Host` headers (DNS-rebinding protection) and disallowed browser `Origin` headers with HTTP 403.                                                                                                                    | D1, D5      | Decided |

## Not Yet in Scope

- Multi-tenant hosting, built-in HTTP authentication, and rate limiting — operators place HTTP mode behind an authenticating reverse proxy when exposing beyond loopback (D1).
- Built-in LLM vision/OCR integration or API key management for image description (D4).
- Full `markitdown[all]` dependency profile in the slim Docker image (D4).
- Outbound operator HTTP/SOCKS proxy routing (`HTTP_PROXY`/`HTTPS_PROXY`/`ALL_PROXY`) — outbound Web URL and Git Repository traffic assumes direct egress with connect-time IP pinning (D14).
- Server-side output windowing or character truncation (`start_index`, `max_length`) — conversions return full untruncated Markdown (D50).
- Caller-supplied custom HTTP request headers or cookies for authenticated Web URLs (D59).
- Offline wire-level HTTP cassette replay proxy — verification uses deterministic mock DD scenarios plus multi-form-factor offline and live E2E checks (D37, D40).
- Separate `yt-dlp` or direct YouTube caption XML scraping — YouTube URLs continue delegating to `markitdown[all]` (D4, D10, D14).

## Decision Log

### D1. Single-operator stateless MCP server scope

- **Decided (2026-11-25):** Markdownify MCP is a single-operator, stateless MCP server focused on reliable, security-hardened conversion of local files, web URLs, and Git repositories to Markdown (and reading existing Markdown files) across local, Docker, and HTTP deployments. Multi-tenant hosting, built-in HTTP authentication, and rate limiting are out of scope; operators place HTTP mode behind an authenticating reverse proxy when exposing beyond loopback.

### D2. System actors

- **Decided (2026-12-01):** The system explicitly models three actors: **MCP Client** (discovers and invokes tools over stdio or Streamable HTTP), **Operator** (installs dependencies, configures flags and environment variables, and runs the server), and **CLI User** (local human, shell script, or shell-based agent invoking `mcp-markdownify` directly from a terminal; D58, D60, D62).

### D3. Stable 11-tool MCP surface

- **Decided (2026-11-25):** Preserve all 11 existing MCP tool names (`youtube-to-markdown`, `pdf-to-markdown`, `bing-search-to-markdown`, `webpage-to-markdown`, `image-to-markdown`, `audio-to-markdown`, `docx-to-markdown`, `xlsx-to-markdown`, `pptx-to-markdown`, `git-repo-to-markdown`, `get-markdown-file`) as the stable public MCP contract, keeping README and other docs in sync (including `git-repo-to-markdown`). Specialized file and web tools continue delegating to the converter without adding per-tool extension or domain restrictions beyond security and routing rules.

### D4. Converter capability boundaries and slim Docker profile

- **Decided (2026-11-25):** Delegate conversion to `markitdown` without integrating built-in LLM vision API keys, and explicitly document/surface capability limits (such as image conversion without vision config). Keep the Docker image on the slim `pdf` Python dependency profile (`markitdown[pdf]`) while local installs use the locked `all` profile (`markitdown[all]`).

### D5. Domain vocabulary

- **Decided (2026-11-25):** Adopt the canonical Nouns (`Local File`, `Web URL`, `Git Repository`, `Markdown File`, `Markdown Result` _(derived)_, `Allowed Paths`, `Server Configuration`, `Temporary File`) and Verbs (`convert`, `retrieve`, `validate`, `serve`) across docs, code, and tests.

### D6. File-access boundary defaults (`MD_ALLOWED_PATHS`)

- **Decided (2026-11-26):** `MD_ALLOWED_PATHS` is the sole environment variable for configuring `Allowed Paths` (`D23`). In `stdio` mode, `Allowed Paths` defaults to unrestricted when `MD_ALLOWED_PATHS` is unset for local ergonomics. In `http` mode, networked servers fail closed unless `MD_ALLOWED_PATHS` or the explicit unrestricted opt-out (`D23`) is configured (see D9, D23, D24).

### D7. Bounded timeouts and URL download size limit

- **Decided (2026-11-26):** Enforce bounded timeouts on Web URL fetches, `markitdown` subprocesses, and `repomix` subprocesses, plus a maximum download size for fetched Web URLs, alongside subprocess stdout buffer limits (50 MB for `markitdown`, 100 MB for `repomix`). Concrete thresholds and env var overrides are settled in D13 and D28.

### D8. Uniform MCP tool error contract and case-insensitive Markdown extensions

- **Decided (2026-11-25):** Return structured MCP tool errors (`isError: true`) for all invalid tool inputs (including argument schema validation failures, formatted as a single concise human-readable line rather than raw Zod JSON dumps) as well as runtime/conversion failures. `get-markdown-file` accepts `.md` and `.markdown` extensions case-insensitively.

### D9. HTTP mode fails closed by disabling local file tools when Allowed Paths is unset

- **Decided (2026-11-28):** When started in `--transport=http` without `MD_ALLOWED_PATHS` and without the explicit unrestricted opt-out (`D23`), the HTTP server still starts and serves Web URL and Git Repository tools, while all local file-input tools across the active Toolset (`convert-local-file` and `get-markdown-file` in the default `compact` Toolset per `D51`, and `pdf-to-markdown`, `image-to-markdown`, `audio-to-markdown`, `docx-to-markdown`, `xlsx-to-markdown`, `pptx-to-markdown`, `get-markdown-file` in the opt-in `classic` Toolset per `D3`) fail closed with a structured MCP tool error (`isError: true`). Resolves U1; opt-out flag and env var are settled in D23.

### D10. Web URL format inference via `Content-Type` and pathname

- **Decided (2026-11-25):** For non-allowlisted Web URLs downloaded to a Temporary File, infer the file extension from the HTTP `Content-Type` header with URL pathname fallback (supporting PDF, Office documents, images, audio, and HTML). Canonical `https://www.youtube.com/watch?v=...` and `https://www.bing.com/search?q=...` URLs continue to pass through directly to `markitdown` after redirect resolution and SSRF validation.

### D11. Supported platforms and runtime profiles

- **Decided (2026-11-25):** Target macOS, Linux, and Windows using Bun and Node.js >= 22 with Python 3.11–3.14 locked via `uv` (`all` profile locally), plus a Debian-based Docker image (`oven/bun:debian`) using the locked slim `pdf` profile.

### D12. Non-2xx HTTP responses fail conversion

- **Decided (2026-11-25):** When fetching a Web URL, if the final HTTP response status is outside `200–299`, fail conversion with a structured MCP tool error (`isError: true`) reporting the HTTP status code instead of converting the remote error page body.

### D13. Default timeouts, URL download size limit, and redirect cap

- **Decided (2026-11-25):** Enforce concrete defaults for Web URL conversion and `markitdown`: 30-second Web URL fetch timeout (`MD_FETCH_TIMEOUT_MS`), 25 MB maximum Web URL download size (`MD_MAX_DOWNLOAD_BYTES`, aborting before buffering unbounded bodies), maximum 10 redirect hops (`MD_MAX_REDIRECTS`), and 60-second `markitdown` subprocess timeout (`MD_MARKITDOWN_TIMEOUT_MS`, alongside the existing 50 MB stdout buffer limit).

### D14. Connect-time IP pinning on Web URL and Git Repository fetches, plus canonical YouTube/Bing pass-through

- **Decided (2026-12-01):** Validate DNS on every Web URL redirect hop and pin outbound HTTP(S) connections directly to the validated public IP address(es) (using `node:http`/`node:https` with a pinned custom `lookup` callback preserving `Host` and TLS SNI) so no second DNS resolution occurs between check and connect. Route `repomix`/`git` subprocess traffic through an ephemeral authenticated per-call loopback (`127.0.0.1`) proxy that resolves DNS once per target host, validates all returned IPs against private/reserved ranges, and connects directly to the validated public IP (covering both initial hosts and HTTP redirects within `git`, assuming direct egress per D1). Canonical `https://www.youtube.com/watch?v=...` and `https://www.bing.com/search?q=...` URLs continue passing directly to `markitdown` after redirect resolution and SSRF validation (cancelling the fetch body without downloading it). Resolves U3.

### D15. Content-Type and pathname extension fallback rules

- **Decided (2026-11-25):** For downloaded Web URLs, infer the Temporary File extension from known `Content-Type` media types first (HTML, PDF, DOCX/XLSX/PPTX, common image and audio formats, plain text, Markdown, XML, JSON, CSV), fall back to a recognized URL pathname extension, and default to `.html` when neither identifies a known type.

### D16. Empty converter output is not an error

- **Decided (2026-11-25):** When `markitdown` exits 0 with empty or whitespace-only output (such as an image URL without LLM vision config or a blank page), return an empty Markdown Result rather than failing. Only fail on unconverted HTML, non-zero exit, timeout, or missing binary.

### D17. Pre-validate local files before spawning `markitdown`

- **Decided (2026-11-26):** Before invoking `markitdown` on a Local File, verify the path exists, is a regular file (not a directory), and is readable, returning clean structured domain errors immediately instead of spawning Python and surfacing a traceback.

### D18. Require absolute or `~`-prefixed paths for local file tools

- **Decided (2026-11-26):** Local file conversion tools require an absolute path (POSIX `/...` or Windows drive/UNC path) or a `~`-prefixed home-relative path (`~/...`), rejecting bare relative paths like `foo.pdf` at validation time.

### D19. No separate local input file size cap

- **Decided (2026-11-26):** Local File conversions do not enforce a separate pre-check input file size limit, relying on `markitdown`'s 60-second timeout (`MD_MARKITDOWN_TIMEOUT_MS`) and 50 MB stdout buffer limit (D13) because local files are operator-controlled.

### D20. Unconverted HTML rejection applies to Web URLs only

- **Decided (2026-11-26):** Rejecting `markitdown` stdout that starts with `<!DOCTYPE` or `<html` applies only to Web URL conversions (to detect JS-rendered SPAs), not to Local File conversions.

### D21. Enforce Allowed Paths before checking file existence

- **Decided (2026-11-26):** Whenever Allowed Paths is active (I2), containment is checked before existence, regular-file, or readability checks so requests targeting paths outside Allowed Paths never disclose whether those paths exist on disk.

### D22. Actionable hint on `markitdown` missing optional dependency errors

- **Decided (2026-11-26):** When `markitdown` fails with a `MissingDependencyException` (such as audio or image extras missing in the slim Docker `pdf` image, D4), include an actionable hint explaining that the format requires the full `markitdown[all]` local install rather than the slim Docker `pdf` profile.

### D23. HTTP unrestricted opt-out and removal of `MD_SHARE_DIR`

- **Decided (2026-11-26):** Opting out of HTTP fail-closed local file blocking (`D9`) is supported via either the `--allow-unrestricted-paths` CLI flag or `MCP_ALLOW_UNRESTRICTED_PATHS=true`. The deprecated `MD_SHARE_DIR` fallback is removed; `MD_ALLOWED_PATHS` is the sole environment variable for configuring `Allowed Paths` (`D6`). Resolves U4.

### D24. Fail closed on empty or delimiter-only `MD_ALLOWED_PATHS`

- **Decided (2026-11-26):** Whenever `MD_ALLOWED_PATHS` is explicitly set in the environment (`!== undefined`) but parses to zero directory entries (e.g. `""`, whitespace-only, or delimiter-only such as `":"`), local file-input tools fail closed with a structured configuration error (`isError: true`) rather than falling back to unrestricted access.

### D25. `get-markdown-file` shares local-file path shape, pre-validation, and size-cap rules

- **Decided (2026-11-26):** `get-markdown-file` requires an absolute or `~`-prefixed path (same as D18), pre-validates that the target exists, is a regular file (not a directory or special file), and is readable before reading (same as D17), and enforces no separate local input byte cap (same as D19).

### D26. `get-markdown-file` validates Markdown extension on both requested path and `realpath` target

- **Decided (2026-11-26):** `get-markdown-file` requires a `.md` or `.markdown` extension (case-insensitively, D8) on both the requested path and the `realpath`-resolved target (checked after `Allowed Paths` containment, D21, I2), preventing a `.md` symlink from reading a non-Markdown file inside `Allowed Paths`.

### D27. `get-markdown-file` returns resolved `realpath` and verbatim UTF-8 text

- **Decided (2026-11-26):** `get-markdown-file` returns a derived `Markdown Result` (D5) whose `path` is the `realpath`-resolved file path and whose `text` preserves the exact UTF-8 contents verbatim (including empty or whitespace-only files, without D16 whitespace trimming).

### D28. Default `repomix` subprocess timeout and `MD_REPOMIX_TIMEOUT_MS` override

- **Decided (2026-11-26):** Enforce a 120-second (`120_000` ms) default timeout on `repomix` subprocesses (`git-repo-to-markdown`), configurable via `MD_REPOMIX_TIMEOUT_MS` (positive integer, matching D13 validation rules), alongside the existing 100 MB stdout buffer limit (D7). Resolves U2.

### D29. Reject embedded credentials in Git Repository URLs

- **Decided (2026-11-26):** Reject `http:`/`https:` Git Repository URLs containing embedded username or password credentials (e.g. `https://token@github.com/owner/repo`) at validation time so secrets cannot leak into subprocess arguments, logs, or error messages.

### D30. Empty or whitespace-only `repomix` output is an error

- **Decided (2026-11-26):** Unlike `markitdown` (D16), if `repomix` exits 0 with empty or whitespace-only stdout, fail conversion with a structured MCP tool error (`repomix produced no output...`) rather than returning an empty `Markdown Result`.

### D31. Uniform `repomix` error and timeout formatting

- **Decided (2026-11-26):** Format `repomix` missing binary (`ENOENT`), timeout (`Conversion timed out after <ms>ms`), and non-zero exit failures (`Conversion failed: <reason>`) as clean structured domain errors (D8) rather than surfacing raw `execFile` command strings.

### D32. Server CLI flags, shorthand, help/version, and fail-fast parsing

- **Decided (2026-12-01):** Startup CLI argument parsing for `mcp-markdownify-server` supports `--transport=<stdio|http>`, `--http` (shorthand for `--transport=http`), `--host=<host>`, `--port=<1..65535>`, `--allow-unrestricted-paths`, `--toolset=<classic|compact>`, `--help`, and `--version`, accepting both `--flag=value` and space-separated `--flag value` forms for value-taking flags. Unknown flags, missing flag values, invalid values, or unexpected positional arguments fail fast at startup with a clear configuration error rather than being silently ignored.

### D33. Stateless Streamable HTTP routing and non-loopback `Host`/`Origin` defaults

- **Decided (2026-11-26):** Streamable HTTP serves `POST /mcp` and `POST /` exclusively (returning JSON-RPC HTTP 404 on unknown paths and HTTP 405 with `Allow: POST` on non-POST methods; no unauthenticated `/health` endpoint). When bound to a non-loopback host, any syntactically valid `Host` header is allowed unless `MCP_ALLOWED_HOSTS` is configured, browser `Origin` headers are rejected with HTTP 403 unless listed in `MCP_ALLOWED_ORIGINS` (I5), and startup logs a stderr warning recommending an authenticating reverse proxy.

### D34. Slim Docker container verification via `harness docker`

- **Decided (2026-11-28):** Verify the packaged slim Docker image (`Dockerfile`, D4, D11) via `bun run harness docker` using the MCP SDK `StdioClientTransport` against the built container (checking `tools/list` exposes the 4 default `compact` tools per `D51`, `convert-local-file /data/test.pdf` succeeds, `MD_ALLOWED_PATHS=/data` blocks `/etc/passwd`, and `convert-local-file /data/test.docx` surfaces the D22 slim-Docker hint), with `scripts/docker-smoke-test.sh` delegating to it.

### D35. File Access Policy vocabulary

- **Decided (2026-11-27):** Name the effective local-file access mode **File Access Policy** _(derived)_ in Terminology (`unrestricted`, `allowed-paths`, or HTTP fail-closed `disabled`, computed from Server Configuration and `MD_ALLOWED_PATHS`; D5, D6, D9, D23, D24). Keep `MD_*` conversion limit override environment variables (D7, D13, D28) outside Server Configuration in Terminology.

### D36. Startup Diagnostic vocabulary

- **Decided (2026-11-27):** Name the derived stderr messages emitted on HTTP server startup describing the active File Access Policy or non-loopback host binding **Startup Diagnostic** _(derived)_ in Terminology (`StartupDiagnostic`, `startupDiagnostics`, harness command `serve diagnostics`), replacing `StartupNotice` / `startupNotices` / `serve notices` (D5, D9, D23, D24, D33).

### D37. End-to-end verification across all supported runtime form factors

- **Decided (2026-12-01):** Verify Markdownify MCP end-to-end across all seven supported runtime form factors: six MCP form factors — `node-stdio` (`node dist/index.js`), `bun-stdio` (`bun dist/index.js`), `local-http` (`--transport=http` via `StreamableHTTPClientTransport`), `docker-stdio` (slim `Dockerfile` `pdf` profile over `StdioClientTransport`), `docker-http` (slim `Dockerfile` `pdf` profile with `--transport=http --host=0.0.0.0`), and `npm-package` (fresh install from a packed `npm pack` tarball) — plus the standalone `cli` form factor (`node dist/cli.js`, D58, D64).

### D38. Curated real-world verification corpus with ad-hoc CLI probes

- **Decided (2026-11-27):** Maintain a curated, versioned verification corpus manifest in the repository grouped by input category and tool (real webpages, redirects, JS-rendered SPAs, hosted binary documents, YouTube, Bing, multi-language Git repositories, and binary local files), and support passing ad-hoc URLs or local files on the CLI for exploratory agent runs without editing the manifest.

### D39. Three-way verification outcome classification (`PASS` / `FAIL` / `BLOCKED`)

- **Decided (2026-11-27):** Classify every end-to-end verification check into `PASS`, `FAIL` (server bug, contract violation, or broken guard), or `BLOCKED` (explicitly tagged upstream rate-limit, CAPTCHA, anti-bot wall, or third-party outage such as YouTube/Bing bot walls), emitting both a human-readable summary and optional machine-readable JSON for agent inspection.

### D40. Dedicated DD harness E2E matrix mode

- **Decided (2026-11-27):** Expose real-transport, multi-form-factor, and real-internet corpus verification as a dedicated DD harness mode (`bun run harness e2e ...`) driving real MCP SDK clients (`StdioClientTransport`, `StreamableHTTPClientTransport`) across selectable form factors and corpus categories.

### D41. Three-state exit codes for E2E verification (`0` / `1` / `2`)

- **Decided (2026-11-27):** `bun run harness e2e` exits `0` only when every executed check passes (`FAIL === 0 && BLOCKED === 0`), exits `1` when any check fails (`FAIL > 0`), and exits `2` when zero checks fail but one or more external targets are classified as `BLOCKED` (`FAIL === 0 && BLOCKED > 0`), with no opt-in flag required.

### D42. Real binary fixtures in `src/sample-data/`

- **Decided (2026-11-27):** Replace the ASCII text stub files in `src/sample-data/` (`test.docx`, `test.xlsx`, `test.pptx`, `test.jpg`) with minimal, real, valid binary fixtures (alongside `test.pdf`, a real minimal audio fixture `test.wav`, and a Markdown fixture `test.md`), and update existing tests (`src/Markdownify.test.ts`, `src/integrations/live.test.ts`, `scenarios/live/convert-local-file.live.txt`) to assert against the real binary conversions.

### D43. `npm-package` form-factor installation verification

- **Decided (2026-11-27):** The `npm-package` form factor packs the repository with `npm pack`, installs the tarball cleanly into a fresh temporary directory to verify real `preinstall` / `uv sync` and the `mcp-markdownify-server` binary over MCP `StdioClientTransport`, and supports an optional `--reuse-venv` flag (passing `MARKITDOWN_PATH` and skipping `preinstall`) for fast local iteration.

### D44. Profile-aware E2E expectations and transport security checks

- **Decided (2026-11-27):** Each Verification Case declares expected behavior per Python profile (`full` with `markitdown[all]` vs `slim-pdf` with `markitdown[pdf]`). Offline `local-binary` Verification Cases cover PDF, DOCX, XLSX, PPTX, JPG, and MD (so real binary `.docx`/`.xlsx`/`.pptx` fixtures expect `PASS` on local `full` Form Factors and `isError: true` with the `D22` hint on `slim-pdf` Docker Form Factors), while `audio-to-markdown` (`src/sample-data/test.wav`) is excluded from offline `local-binary` because `markitdown[all]`'s `AudioConverter` invokes Google Speech Recognition over the network and is verified separately when network speech recognition is available. HTTP Form Factors (`local-http`, `docker-http`) additionally verify `Host`/`Origin` 403 guards (`I5`), 404/405 `Allow: POST` (`D33`), and `D9` fail-closed local file blocking when `MD_ALLOWED_PATHS` is unset.

### D45. Filterable E2E harness CLI and guaranteed resource cleanup

- **Decided (2026-12-01):** `bun run harness e2e` supports selecting Form Factors (`--form=...`, or `--all` for all seven per D37, D64), corpus categories (`--category=...`), individual cases (`--case=...`), ad-hoc probes (`--url=... --tool=...`, `--file=... --tool=...`), `--json`, `--preview` (showing truncated Markdown output previews and lengths in text output, always included in `--json` and ad-hoc runs), `--no-build`, and `--reuse-venv`, enforces per-case timeouts, and guarantees cleanup of every spawned server process, Docker container, and temporary directory.

### D46. Verification vocabulary (`Form Factor`, `Verification Corpus`, `Verification Case`, `Verification Report`)

- **Decided (2026-11-27):** Add **Form Factor**, **Verification Corpus**, **Verification Case**, and **Verification Report** _(derived)_ to Terminology for end-to-end verification across supported MCP runtimes and real-world input material (D37–D45).

### D47. Complete explicit `ToolAnnotations` and top-level `Tool.title`

- **Decided (2026-11-27):** Every exposed MCP tool explicitly declares top-level `title` (matching `annotations.title`) and all four `ToolAnnotations` boolean hints (`readOnlyHint`, `destructiveHint`, `idempotentHint`, `openWorldHint`) with no omitted defaults: `readOnlyHint: true`, `destructiveHint: false`, `idempotentHint: true`, and `openWorldHint: true` for network/remote tools or `openWorldHint: false` for local filesystem tools.

### D48. Server `instructions`, `Implementation` metadata, rich tool descriptions, and `tools/list` cache hints

- **Decided (2026-11-27):** Provide concise server-level `instructions` on `Server` (cross-tool routing guidance, local-path and HTTP-mode rules, and capability caveats), enrich `Server` `Implementation` metadata (`title`, `description`, `websiteUrl`), expand every tool description to 2–4 concise sentences covering what it does, when to use it vs. sibling tools, and key limits (JS-rendered SPAs, slim Docker `pdf` profile, image metadata-only limit) while giving every parameter a concise single-sentence non-empty description, and advertise `cacheHints: { ttlMs: 3_600_000, cacheScope: "public" }` on `tools/list` and `server/discover` for 2026-07-28 MCP clients.

### D49. Typed `outputSchema` and `structuredContent` alongside `content` text

- **Decided (2026-11-27):** Declare a JSON Schema `outputSchema` on every MCP tool and return matching `structuredContent` on successful `tools/call` responses (`{ markdown: string }` for conversion tools; `{ path: string, markdown: string }` for `get-markdown-file`) alongside backwards-compatible `content` text blocks. Error responses (`isError: true`) omit `structuredContent` and keep the D8 single-line text error format.

### D50. Full untruncated Markdown output without a server-side character cap

- **Decided (2026-11-27):** Return full untruncated Markdown Results without imposing a server-side character truncation cap, relying on existing subprocess/download bounds (D7, D13, D28), `git-repo-to-markdown`'s `compress` option, and client-side context management.

### D51. Default `compact` Toolset with opt-in 11-tool `classic` surface

- **Decided (2026-11-28):** Expose the 4 capability-aligned tools (`convert-web-url`, `convert-local-file`, `convert-git-repo`, `get-markdown-file`) as the default **Toolset** (`compact`) for v2.0 — cleanly separating `openWorldHint: true` vs. `false`, HTTP `D9` local-file gating, and `outputSchema` shapes while minimizing tool-definition token overhead — and keep all 11 format-specific tools (D3) available as an opt-in `classic` Toolset (`--toolset=classic` CLI flag or `MCP_TOOLSET=classic` env var; CLI wins, invalid values fail fast per D32). `tools/call` strictly enforces the active Toolset's exposed tools, returning `"Error: Tool not found"` (D8) for tools not listed in the active `tools/list`.

### D52. Gemini-safe wire `inputSchema` with per-tool runtime strict argument validation

- **Decided (2026-11-27):** Keep wire JSON Schema `inputSchema` definitions flat and free of Gemini-incompatible keywords (`additionalProperties`, `$schema`, `$ref`, `$defs`) for 100% Anthropic/Gemini/OpenAI compatibility, while enforcing strict per-tool unknown-key rejection at runtime via Zod `.strict()` schemas returning concise single-line `isError: true` errors (D8).

### D53. Normalize enum Server Configuration values (`transport`, `toolset`)

- **Decided (2026-11-28):** Trim surrounding whitespace and lowercase enum Server Configuration values (`MCP_TRANSPORT`, `MCP_TOOLSET`, `--transport=`, `--toolset=`), matching `MCP_ALLOW_UNRESTRICTED_PATHS` normalization (D23). Empty or whitespace-only `MCP_TRANSPORT` / `MCP_TOOLSET` environment variables fall back to their defaults (`stdio`, `compact`), while explicit empty CLI flags (`--transport=`, `--toolset=`) fail fast with a clear configuration error (D32, D51).

### D54. Explicit non-corpus `CaseOutcome` categories (`contract`, `transport`)

- **Decided (2026-11-27):** `CaseOutcome["category"]` declares explicit non-corpus categories `"contract"` (for `tools-list-11` / `tools-list-4` and `mcp-contract-audit`) and `"transport"` (for `provision`, `http-routing-404-405`, `http-host-origin-403`, and `http-d9-fail-closed`) alongside `VerificationCategory` and `"ad-hoc"`, rather than overloading `"static-web"` or `"local-binary"`.

### D55. Verification & MCP contract audit vocabulary (`verify`, `Tool Contract Audit`, `audit`)

- **Decided (2026-11-27):** Add verb **verify**, derived noun **Tool Contract Audit** _(derived)_, and verb **audit** to Terminology so verification runs and cross-provider tool contract checks share canonical vocabulary across requirements, specs, harness commands, and code (D37, D39, D40, D46, D47, D48, D49, D52).

### D56. Fail-fast startup validation for `MD_*` conversion limit environment variables

- **Decided (2026-12-01):** `mcp-markdownify-server` validates all five `MD_*` conversion limit environment variables (`MD_FETCH_TIMEOUT_MS`, `MD_MAX_DOWNLOAD_BYTES`, `MD_MAX_REDIRECTS`, `MD_MARKITDOWN_TIMEOUT_MS`, `MD_REPOMIX_TIMEOUT_MS`) at startup under the D13 and D28 validation rules: unset, empty, or whitespace-only values fall back to defaults, while invalid non-empty values write a clear error to `stderr` and exit `1` before serving `tools/list`. Per-domain limit parsers remain in place for library and harness callers (D7, D13, D28, D35).

### D57. Reject unrecognized `tools/list` pagination cursors with JSON-RPC `-32602`

- **Decided (2026-12-01):** Because `tools/list` returns the entire active Toolset in a single page without issuing pagination cursors, any unrecognized `cursor` string passed to `tools/list` is rejected with JSON-RPC `-32602` (`InvalidParams`) rather than silently ignored (relates to D3, D51).

### D58. Standalone local CLI binary and CLI Form Factor before `v2.0.0`

- **Decided (2026-12-01):** Alongside the `mcp-markdownify-server` MCP server (D1), Markdownify MCP ships a user-facing standalone local CLI binary over the same shared domain core before `v2.0.0`, and verifies it as an additional **Form Factor** in `bun run harness e2e` and CI (extending D37 and D46; exact binary name, subcommand/flag contract, and output/exit semantics are tracked in U6 for `/dd-journey`).

### D59. Unauthenticated Web URL fetches only

- **Decided (2026-12-01):** Web URL conversions send unauthenticated HTTP requests only; caller-supplied custom request headers, authentication tokens, and cookies are out of scope for `v2.0.0` (relates to D1, D14). Resolves U5.

### D60. Standalone CLI binary name and subcommand surface (`mcp-markdownify`)

- **Decided (2026-12-01):** The standalone local CLI binary is named `mcp-markdownify` (`bin["mcp-markdownify"]: "dist/cli.js"` alongside `mcp-markdownify-server`) and exposes four explicit subcommands mirroring the default `compact` Toolset (D51): `web <url>`, `file <path>`, `repo <url|owner/repo> [--branch <ref>] [--compress]`, and `read <path>` (plus `--help` and `--version`) (relates to D58).

### D61. Standalone CLI relative paths and `MD_ALLOWED_PATHS` semantics

- **Decided (2026-12-01):** `mcp-markdownify file` and `mcp-markdownify read` accept relative filesystem paths (in addition to absolute and `~/` paths) and resolve them against `process.cwd()` before delegating to the shared domain core, while MCP tools retain strict D18/D25 rejection of bare relative paths. `mcp-markdownify` enforces the same `MD_ALLOWED_PATHS` policy as MCP `stdio` mode: unrestricted when unset, enforced after `~` expansion and `realpath` when set, and fail-closed when explicitly set empty or delimiter-only (D6, D18, D21, D24, D25, D58, I2).

### D62. Standalone CLI output contract (`stdout`, `stderr`, `--json`, exit codes) and `CLI User` actor

- **Decided (2026-12-01):** Add **CLI User** to Terminology (D2). On success, `mcp-markdownify` writes raw Markdown verbatim to `stdout` (exit `0`) for all four subcommands (`web`, `file`, `repo`, and verbatim UTF-8 text for `read`, matching D16 and D27), with no extra header lines. Passing `--json` writes a single JSON line matching the MCP `structuredContent` shape (`{"markdown":"..."}` for `web`/`file`/`repo`; `{"path":"<realpath>","markdown":"..."}` for `read`, matching D49). On validation, policy, or conversion failure, `mcp-markdownify` writes a concise single-line error message to `stderr`, writes nothing to `stdout`, and exits `1` (relates to D8, D58, D60).

### D63. Standalone CLI strict per-subcommand flags and fail-fast `MD_*` validation

- **Decided (2026-12-01):** `mcp-markdownify` supports `--help` (and no-arg invocation) and `--version` (both printing to `stdout` and exiting `0`), accepts `--json` on all four subcommands, and scopes `--branch <ref>` / `--branch=<ref>` and `--compress` strictly to `repo` (accepting `--` end-of-options sentinel before positional targets). Unknown flags, misplaced flags (such as `--branch` or `--compress` on `web`, `file`, or `read`), missing flag values, missing or unexpected extra positional arguments, and invalid non-empty `MD_*` conversion limit environment variables all fail fast to `stderr` with exit code `1` before touching the network, filesystem, or external CLIs (relates to D13, D28, D32, D56, D58, D60).

### D64. `cli` as the 7th Form Factor in `harness e2e` and CI

- **Decided (2026-12-01):** Add `cli` (`node dist/cli.js`, `full` Python profile) as the 7th **Form Factor** in `bun run harness e2e` (selectable via `--form=cli` and included in `--all`), exercising corpus cases, `--json`, `MD_ALLOWED_PATHS` enforcement, and exit-code / stdout / stderr hygiene, and run `cli` in PR CI (`local-binary`) and the Node 22/24 built smoke check (D37, D44, D45, D46, D58, D60–D63). Resolves U6.

## Undecided Questions

_(None — all open questions have been resolved.)_

### Resolved questions

Pointers only, so an old reference to a U# still leads somewhere. The decision says what was decided.

| #   | Resolved by             |
| --- | ----------------------- |
| U1  | D9                      |
| U2  | D28                     |
| U3  | D14                     |
| U4  | D23                     |
| U5  | D59                     |
| U6  | D60, D61, D62, D63, D64 |

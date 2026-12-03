# Slice 02: Live Server Transport

Covers [SC-3](../../acceptance-criteria.md#3-guard-http-requests--serve-stateless-mcp) and
[SC-8](../../acceptance-criteria.md#3-guard-http-requests--serve-stateless-mcp) from
[Serve & Configure Server](../../plan.md). Cites **D1, D3, D8, D9, D23, D32, D33, D51, D56, D57, I5** from
[`REQUIREMENTS.md`](../../../../../REQUIREMENTS.md).

## Scope

Verify the real MCP transport boundaries end to end without mocks:

1. **In-memory MCP Client/Server (`src/server.test.ts` — SC-3, D3, D8, D57):**
   - `tools/list` returns the 4 default `compact` tools (`D51`) and all 11 `classic` tools when `{ toolset: "classic" }` is passed (`D3`, `D51`).
   - `tools/list` rejects any unrecognized `cursor` string with JSON-RPC `-32602` (`D57`).
   - Invoking an unknown tool name returns concise single-line `isError: true` (`Error: Tool not found`, `D8`).
   - Invalid argument types and missing required arguments return concise single-line `isError: true` (`D8`).
2. **Startup binary checks & live stateless Streamable HTTP server on `127.0.0.1:0` (`src/http.test.ts` — SC-2, SC-3, SC-8, D1, D3, D9, D23, D32, D33, D51, D56, I5):**
   - `POST /mcp` and `POST /` return HTTP 200 with the 4 default `compact` tools on `tools/list` (and all 11 `classic` tools when `{ toolset: "classic" }` is configured) (`D3`, `D33`, `D51`).
   - Unknown paths return HTTP 404 JSON-RPC; non-POST methods (`GET`, `DELETE`) return HTTP 405 JSON-RPC with `Allow: POST` (`D33`).
   - Invalid `Host` and cross-origin `Origin` headers return HTTP 403 JSON-RPC (`D33`, `I5`).
   - `POST /mcp` `tools/call` for local file tools (`convert-local-file`, `get-markdown-file`; and `pdf-to-markdown` in `classic` mode) fails closed with `isError: true` when `MD_ALLOWED_PATHS` is unset (`D9`, `D51`), while `{ allowUnrestrictedPaths: true }` permits passing the HTTP policy gate (`D23`).
   - `POST /mcp` `tools/call` for an unknown tool returns `isError: true` (`D8`).

## Files

- `src/server.test.ts` — `tools/list` active-Toolset (`compact` default, `classic` opt-in) assertions and unknown-tool `isError: true` check.
- `src/http.test.ts` — Live ephemeral loopback HTTP server tests for default `compact` and opt-in `classic` Toolsets, `Allow: POST`, `Host`/`Origin` 403, `D9` fail-closed local file blocking, and `D23` opt-out.

## Placeholders

None.

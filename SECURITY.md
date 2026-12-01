# Security Policy

## Supported Versions

| Version    | Supported      |
| ---------- | -------------- |
| `2.0.x`    | Yes            |
| `1.2.x`    | Security fixes |
| `<= 1.1.0` | No             |

## Reporting a Vulnerability

Please report security vulnerabilities privately via [GitHub Private Vulnerability Reporting](https://github.com/zcaceres/markdownify-mcp/security/advisories/new) rather than opening a public issue or pull request.

When filing a report, please include:

- The affected package version (`mcp-markdownify-server`) or commit SHA
- The affected MCP tool(s) and transport (`stdio` or Streamable HTTP)
- A clear reproduction or proof of concept
- Your expected impact and suggested fix, if any

We aim to acknowledge new reports within a few business days and coordinate disclosure and researcher credit via GitHub Security Advisories once a fix is released.

## Threat Model & Security Controls

Markdownify MCP is a **single-operator, stateless MCP server** designed to run locally over `stdio`, in a container, or over Streamable HTTP (behind an authenticating reverse proxy when exposed beyond loopback).

In-scope security invariants:

- **SSRF & DNS-rebinding protection:** Every **Web URL**, every `3xx` redirect hop, and every `http(s)` **Git Repository** URL is restricted to public `http:`/`https:` destinations, rejects blocked hostnames (`localhost`, `*.localhost`, `*.local`, `*.internal`) and all non-public IPv4/IPv6 ranges (loopback, RFC 1918, link-local / cloud metadata, CGNAT, multicast, NAT64, ULA, IPv4-mapped IPv6), and pins outbound connections at connect time to validated public IP addresses (via a pinned `node:http`/`node:https` lookup for Web URLs and an ephemeral authenticated loopback proxy for `repomix`/`git` subprocesses). Canonical `https://www.youtube.com/watch?v=...` and `https://www.bing.com/search?q=...` URLs pass directly to `markitdown` after redirect resolution and SSRF validation.
- **Filesystem containment (`MD_ALLOWED_PATHS`):** Whenever **Allowed Paths** is configured, all **Local File** and **Markdown File** reads require absolute or `~/` paths, canonicalize both targets and allowed roots with `realpath` before checking existence, and reject symlink escapes and sibling-directory prefix collisions. Explicit empty or delimiter-only `MD_ALLOWED_PATHS` values fail closed.
- **HTTP mode fail-closed defaults:** When started with `--transport=http`, the server binds to `127.0.0.1` by default, enforces `Host` (DNS-rebinding) and `Origin` validation (returning HTTP `403` on mismatch), and disables all local file-input tools (`isError: true`) when `MD_ALLOWED_PATHS` is unset unless the operator explicitly opts out via `--allow-unrestricted-paths` or `MCP_ALLOW_UNRESTRICTED_PATHS=true`.
- **Subprocess & temporary file safety:** External CLIs (`markitdown`, `repomix`) are invoked exclusively via `execFile` with explicit argument arrays (never through a shell), bounded timeouts, and validated branch/repository inputs. Downloaded Web URLs are staged in private random `fs.mkdtempSync` directories with `randomUUID()` filenames and exclusive creation (`wx`), and deleted in `finally`.

## Out of Scope

The following are explicitly documented design boundaries rather than vulnerabilities:

- **Unrestricted local paths in `stdio` mode when `MD_ALLOWED_PATHS` is unset:** Local `stdio` runs default to unrestricted filesystem access for single-operator ergonomics; set `MD_ALLOWED_PATHS` whenever bounding reads is desired.
- **Built-in HTTP authentication or rate limiting:** Streamable HTTP is intentionally single-operator and unauthenticated. Operators exposing HTTP mode beyond loopback must place it behind an authenticating reverse proxy and configure `MCP_ALLOWED_HOSTS` / `MCP_ALLOWED_ORIGINS`.
- **Outbound corporate HTTP proxies on pinned fetches:** Direct connect-time IP pinning assumes direct internet egress for the server host.
- **Reports targeting other repositories:** Please file reports for sibling projects (such as `fetch-mcp` / `mcp-fetch-server`) on their own repository's Security tab.

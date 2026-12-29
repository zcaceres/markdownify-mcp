import { describe, expect, test } from "bun:test";
import { err, ok } from "../shared/types.js";
import { startupDiagnostics } from "./queries.js";
import {
	checkHttpRequest,
	isHostHeaderAllowed,
	isLoopbackHost,
	isOriginHeaderAllowed,
	parseServerConfiguration,
	parseServerStartup,
	validateConversionLimits,
} from "./verbs.js";

describe("parseServerConfiguration (SC-1, SC-2, MC-7, D1, D6, D32, D51)", () => {
	test("defaults to stdio on 127.0.0.1:3000 with compact toolset and allows CLI flags to override env vars", () => {
		expect(parseServerConfiguration([], {})).toEqual(
			ok({
				transport: "stdio",
				port: 3000,
				host: "127.0.0.1",
				allowedHosts: [],
				allowedOrigins: [],
				allowUnrestrictedPaths: false,
				toolset: "compact",
			}),
		);

		expect(
			parseServerConfiguration(
				[
					"--transport=http",
					"--port=4123",
					"--host=localhost",
					"--allow-unrestricted-paths",
					"--toolset=classic",
				],
				{
					MCP_TRANSPORT: "stdio",
					MCP_PORT: "9999",
					MCP_HOST: "0.0.0.0",
					MCP_ALLOWED_HOSTS: "mcp.example.com, localhost:4123",
					MCP_ALLOWED_ORIGINS: "https://app.example.com",
					MCP_TOOLSET: "compact",
				},
			),
		).toEqual(
			ok({
				transport: "http",
				port: 4123,
				host: "localhost",
				allowedHosts: ["mcp.example.com", "localhost:4123"],
				allowedOrigins: ["https://app.example.com"],
				allowUnrestrictedPaths: true,
				toolset: "classic",
			}),
		);

		expect(
			parseServerConfiguration([], { MCP_TOOLSET: "classic" }),
		).toMatchObject({
			ok: true,
			value: { toolset: "classic" },
		});

		// D32: enum env vars and CLI flags are trimmed & lowercased; blank env vars fall back to defaults
		expect(
			parseServerConfiguration([], {
				MCP_TRANSPORT: "  HTTP  ",
				MCP_TOOLSET: " CLASSIC ",
			}),
		).toMatchObject({
			ok: true,
			value: { transport: "http", toolset: "classic" },
		});

		expect(
			parseServerConfiguration(["--transport= STDIO ", "--toolset= Compact "], {
				MCP_TRANSPORT: "http",
				MCP_TOOLSET: "classic",
			}),
		).toMatchObject({
			ok: true,
			value: { transport: "stdio", toolset: "compact" },
		});

		expect(
			parseServerConfiguration([], {
				MCP_TRANSPORT: "http",
				MCP_PORT: "8080",
				MCP_HOST: "::1",
				MCP_ALLOW_UNRESTRICTED_PATHS: "true",
			}),
		).toMatchObject({
			ok: true,
			value: {
				transport: "http",
				port: 8080,
				host: "::1",
				allowUnrestrictedPaths: true,
			},
		});

		expect(
			parseServerConfiguration([], {
				MCP_TRANSPORT: "   ",
				MCP_TOOLSET: "",
			}),
		).toMatchObject({
			ok: true,
			value: { transport: "stdio", toolset: "compact" },
		});
	});

	test("rejects unknown CLI flags, positional args, and invalid values (D32, D51)", () => {
		expect(parseServerConfiguration(["--transport="], {})).toEqual(
			err('Unknown transport "". Supported values: stdio, http'),
		);
		expect(parseServerConfiguration(["--toolset="], {})).toEqual(
			err('Unknown toolset "". Supported values: classic, compact'),
		);
		expect(parseServerConfiguration(["--transprot=http"], {})).toEqual(
			err(
				'Unknown CLI argument "--transprot=http". Supported flags: --transport=stdio|http, --http, --host=HOST, --port=N, --allow-unrestricted-paths, --toolset=classic|compact, --help, --version',
			),
		);
		expect(parseServerConfiguration(["--allow-unrestricted"], {})).toEqual(
			err(
				'Unknown CLI argument "--allow-unrestricted". Supported flags: --transport=stdio|http, --http, --host=HOST, --port=N, --allow-unrestricted-paths, --toolset=classic|compact, --help, --version',
			),
		);
		expect(parseServerConfiguration(["extra-arg"], {})).toEqual(
			err(
				'Unknown CLI argument "extra-arg". Supported flags: --transport=stdio|http, --http, --host=HOST, --port=N, --allow-unrestricted-paths, --toolset=classic|compact, --help, --version',
			),
		);
		expect(parseServerConfiguration(["--port"], {})).toEqual(
			err('Missing value for CLI flag "--port".'),
		);
		expect(parseServerConfiguration(["--host", "--http"], {})).toEqual(
			err('Missing value for CLI flag "--host".'),
		);
		expect(parseServerConfiguration(["--transport=ws"], {})).toEqual(
			err('Unknown transport "ws". Supported values: stdio, http'),
		);
		expect(parseServerConfiguration(["--toolset=minimal"], {})).toEqual(
			err('Unknown toolset "minimal". Supported values: classic, compact'),
		);
		expect(parseServerConfiguration([], { MCP_TOOLSET: "invalid" })).toEqual(
			err('Unknown toolset "invalid". Supported values: classic, compact'),
		);
		expect(parseServerConfiguration(["--port=0"], {})).toEqual(
			err('Invalid port "0". Must be an integer between 1 and 65535.'),
		);
		expect(parseServerConfiguration(["--port=70000"], {})).toEqual(
			err('Invalid port "70000". Must be an integer between 1 and 65535.'),
		);
		expect(parseServerConfiguration(["--port=abc"], {})).toEqual(
			err('Invalid port "abc". Must be an integer between 1 and 65535.'),
		);
		expect(parseServerConfiguration(["--host="], {})).toEqual(
			err("Invalid host: must not be empty."),
		);
	});

	test("supports --http shorthand, space-separated --flag value forms, --help, --version, and fail-fast MD_* limits (D7, D32)", () => {
		expect(
			parseServerConfiguration(
				[
					"--http",
					"--host",
					"localhost",
					"--port",
					"4124",
					"--toolset",
					"classic",
				],
				{},
			),
		).toEqual(
			ok({
				transport: "http",
				port: 4124,
				host: "localhost",
				allowedHosts: [],
				allowedOrigins: [],
				allowUnrestrictedPaths: false,
				toolset: "classic",
			}),
		);

		expect(
			parseServerStartup(["--help"], { MD_FETCH_TIMEOUT_MS: "bad" }),
		).toEqual(ok({ kind: "help" }));
		expect(
			parseServerStartup(["--version"], { MD_FETCH_TIMEOUT_MS: "bad" }),
		).toEqual(ok({ kind: "version" }));

		expect(validateConversionLimits({})).toEqual(ok(undefined));
		expect(
			validateConversionLimits({
				MD_FETCH_TIMEOUT_MS: "15000",
				MD_MAX_DOWNLOAD_BYTES: "1048576",
				MD_MAX_REDIRECTS: "0",
				MD_MARKITDOWN_TIMEOUT_MS: "30000",
				MD_REPOMIX_TIMEOUT_MS: "60000",
			}),
		).toEqual(ok(undefined));
		expect(validateConversionLimits({ MD_FETCH_TIMEOUT_MS: "bad" })).toEqual(
			err('Invalid MD_FETCH_TIMEOUT_MS "bad": must be a positive integer'),
		);
		expect(validateConversionLimits({ MD_MAX_DOWNLOAD_BYTES: "0" })).toEqual(
			err('Invalid MD_MAX_DOWNLOAD_BYTES "0": must be a positive integer'),
		);
		expect(validateConversionLimits({ MD_MAX_REDIRECTS: "-1" })).toEqual(
			err('Invalid MD_MAX_REDIRECTS "-1": must be a non-negative integer'),
		);
		expect(
			validateConversionLimits({ MD_MARKITDOWN_TIMEOUT_MS: "abc" }),
		).toEqual(
			err('Invalid MD_MARKITDOWN_TIMEOUT_MS "abc": must be a positive integer'),
		);
		expect(validateConversionLimits({ MD_REPOMIX_TIMEOUT_MS: "0" })).toEqual(
			err('Invalid MD_REPOMIX_TIMEOUT_MS "0": must be a positive integer'),
		);
		expect(parseServerStartup([], { MD_REPOMIX_TIMEOUT_MS: "bad" })).toEqual(
			err('Invalid MD_REPOMIX_TIMEOUT_MS "bad": must be a positive integer'),
		);
	});
});

describe("checkHttpRequest & Host/Origin helpers (SC-4, SC-5, SC-6, D33, I5)", () => {
	test("checks loopback hosts, Host headers, and Origin headers", () => {
		expect(isLoopbackHost("127.0.0.1")).toBe(true);
		expect(isLoopbackHost("localhost")).toBe(true);
		expect(isLoopbackHost("::1")).toBe(true);
		expect(isLoopbackHost("[::1]")).toBe(true);
		expect(isLoopbackHost("0.0.0.0")).toBe(false);
		expect(isLoopbackHost("example.com")).toBe(false);

		expect(isHostHeaderAllowed("127.0.0.1:3000", "127.0.0.1")).toBe(true);
		expect(isHostHeaderAllowed("localhost:3000", "127.0.0.1")).toBe(true);
		expect(isHostHeaderAllowed("[::1]:3000", "127.0.0.1")).toBe(true);
		expect(isHostHeaderAllowed("evil.com:3000", "127.0.0.1")).toBe(false);
		expect(isHostHeaderAllowed("evil@localhost:3000", "127.0.0.1")).toBe(false);
		expect(isHostHeaderAllowed(undefined, "127.0.0.1")).toBe(false);
		expect(
			isHostHeaderAllowed("mcp.example.com", "0.0.0.0", ["mcp.example.com"]),
		).toBe(true);
		expect(
			isHostHeaderAllowed("other.example.com", "0.0.0.0", ["mcp.example.com"]),
		).toBe(false);

		expect(isOriginHeaderAllowed(undefined, "0.0.0.0")).toBe(true);
		expect(isOriginHeaderAllowed(undefined, "127.0.0.1")).toBe(true);
		expect(isOriginHeaderAllowed("http://localhost:5173", "127.0.0.1")).toBe(
			true,
		);
		expect(isOriginHeaderAllowed("http://127.0.0.1:8080", "127.0.0.1")).toBe(
			true,
		);
		expect(isOriginHeaderAllowed("https://evil.com", "127.0.0.1")).toBe(false);
		expect(isOriginHeaderAllowed("null", "127.0.0.1")).toBe(false);
		expect(isOriginHeaderAllowed("https://app.example.com", "0.0.0.0")).toBe(
			false,
		);
		expect(
			isOriginHeaderAllowed("https://app.example.com", "0.0.0.0", [
				"https://app.example.com",
			]),
		).toBe(true);
	});

	test("enforces 404 routing, 403 Host/Origin, and 405 POST-only", () => {
		const loopback = {
			host: "127.0.0.1",
			allowedHosts: [] as readonly string[],
			allowedOrigins: [] as readonly string[],
		};
		expect(
			checkHttpRequest(
				{ method: "POST", pathname: "/mcp", hostHeader: "127.0.0.1:3000" },
				loopback,
			),
		).toEqual({ allowed: true });
		expect(
			checkHttpRequest(
				{ method: "GET", pathname: "/health", hostHeader: "127.0.0.1:3000" },
				loopback,
			),
		).toEqual({ allowed: false, status: 404, message: "Not found" });
		expect(
			checkHttpRequest(
				{ method: "POST", pathname: "/mcp", hostHeader: "evil.com:3000" },
				loopback,
			),
		).toEqual({
			allowed: false,
			status: 403,
			message: "Forbidden: invalid Host header",
		});
		expect(
			checkHttpRequest(
				{
					method: "POST",
					pathname: "/mcp",
					hostHeader: "127.0.0.1:3000",
					originHeader: "https://evil.com",
				},
				loopback,
			),
		).toEqual({
			allowed: false,
			status: 403,
			message: "Forbidden: invalid Origin header",
		});
		expect(
			checkHttpRequest(
				{ method: "GET", pathname: "/mcp", hostHeader: "127.0.0.1:3000" },
				loopback,
			),
		).toEqual({
			allowed: false,
			status: 405,
			message: "Method not allowed",
			allowHeader: "POST",
		});
	});
});

describe("startupDiagnostics (SC-7, D6, D33)", () => {
	const mockExpand = (p: string) => p;

	test("computes startup diagnostics for disabled file tools, unrestricted opt-in, empty MD_ALLOWED_PATHS, and non-loopback bind", () => {
		const base = {
			transport: "http" as const,
			port: 3000,
			host: "127.0.0.1",
			allowedHosts: [],
			allowedOrigins: [],
			allowUnrestrictedPaths: false,
			toolset: "classic" as const,
		};

		expect(startupDiagnostics(base, {}, mockExpand)).toEqual([
			{
				level: "notice",
				message:
					"Notice: starting HTTP transport with MD_ALLOWED_PATHS unset; local file tools are disabled by default.",
			},
		]);

		expect(
			startupDiagnostics(
				{ ...base, host: "0.0.0.0", allowUnrestrictedPaths: true },
				{},
				mockExpand,
			),
		).toEqual([
			{
				level: "warning",
				message:
					"Warning: starting HTTP transport with unrestricted local file access opted in; file-input tools can read any file accessible to this process.",
			},
			{
				level: "warning",
				message:
					'Warning: binding unauthenticated HTTP transport to non-loopback host "0.0.0.0". Place behind an authenticating reverse proxy and set MCP_ALLOWED_HOSTS / MCP_ALLOWED_ORIGINS.',
			},
		]);

		expect(
			startupDiagnostics(base, { MD_ALLOWED_PATHS: ":" }, mockExpand),
		).toEqual([
			{
				level: "warning",
				message:
					"Warning: MD_ALLOWED_PATHS is set but contains no valid directories. Specify at least one directory or unset MD_ALLOWED_PATHS.",
			},
		]);

		expect(
			startupDiagnostics(base, { MD_ALLOWED_PATHS: "/data" }, mockExpand),
		).toEqual([]);
	});
});

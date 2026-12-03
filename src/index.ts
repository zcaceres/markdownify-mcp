#!/usr/bin/env node

import { serveStdio } from "@modelcontextprotocol/server/stdio";
import { startHttpServer } from "./http.js";
import { serverMetadata } from "./mcp-contract/queries.js";
import { createServer } from "./server.js";
import { formatServerUsage } from "./server-config/queries.js";
import { parseServerStartup } from "./server-config/verbs.js";

async function main() {
	process.env.PYTHONUTF8 = "1";
	const startup = parseServerStartup(process.argv.slice(2), process.env);
	if (!startup.ok) {
		process.stderr.write(`${startup.error}\n`);
		process.exit(1);
	}

	if (startup.value.kind === "help") {
		process.stdout.write(formatServerUsage(serverMetadata().version));
		return;
	}

	if (startup.value.kind === "version") {
		process.stdout.write(`${serverMetadata().version}\n`);
		return;
	}

	const config = startup.value.config;

	if (config.transport === "http") {
		await startHttpServer({
			host: config.host,
			port: config.port,
			allowedHosts: [...config.allowedHosts],
			allowedOrigins: [...config.allowedOrigins],
			allowUnrestrictedPaths: config.allowUnrestrictedPaths,
			toolset: config.toolset,
		});
		return;
	}

	serveStdio(() => createServer({ toolset: config.toolset }), {
		onerror: (error) => {
			console.error("[stdio error]", error);
		},
	});
}

main().catch((error) => {
	console.error("Fatal error in main():", error);
	process.exit(1);
});

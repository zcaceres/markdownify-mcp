import { execFile, spawn } from "node:child_process";
import { randomUUID } from "node:crypto";
import { access } from "node:fs/promises";
import http from "node:http";
import net from "node:net";
import { join } from "node:path";
import { promisify } from "node:util";
import {
	Client,
	StreamableHTTPClientTransport,
} from "@modelcontextprotocol/client";
import type {
	CaseOutcome,
	FormFactor,
} from "../../src/e2e-verification/nouns.ts";
import type { Toolset } from "../../src/shared/types.ts";
import {
	type ActiveMcpFormFactor,
	dockerAdHocMountConfig,
	ensureDockerBuilt,
	envRecord,
	killChildCleanly,
	type ProvisionContext,
	type ResolvedAdHocFile,
} from "./driver-shared.ts";

const execFileAsync = promisify(execFile);

const getFreeLoopbackPort = (): Promise<number> =>
	new Promise((resolve, reject) => {
		const srv = net.createServer();
		srv.once("error", reject);
		srv.listen(0, "127.0.0.1", () => {
			const addr = srv.address();
			srv.close(() => {
				if (!addr || typeof addr === "string") {
					reject(new Error("Could not acquire ephemeral loopback port"));
				} else {
					resolve(addr.port);
				}
			});
		});
	});

const rawHttpRequest = (
	port: number,
	options: {
		method: string;
		path: string;
		headers?: Record<string, string>;
		body?: string;
	},
): Promise<{
	status: number;
	headers: http.IncomingHttpHeaders;
	body: string;
}> =>
	new Promise((resolve, reject) => {
		const req = http.request(
			{
				host: "127.0.0.1",
				port,
				method: options.method,
				path: options.path,
				headers: options.headers,
			},
			(res) => {
				let data = "";
				res.on("data", (chunk) => {
					data += chunk;
				});
				res.on("end", () =>
					resolve({
						status: res.statusCode ?? 0,
						headers: res.headers,
						body: data,
					}),
				);
			},
		);
		req.on("error", reject);
		if (options.body) req.write(options.body);
		req.end();
	});

const waitForHttpMcpReady = async (
	port: number,
	timeoutMs: number,
	getStderr: () => string,
): Promise<void> => {
	const deadline = Date.now() + timeoutMs;
	const payload = JSON.stringify({
		jsonrpc: "2.0",
		id: 1,
		method: "tools/list",
		params: {},
	});

	while (Date.now() < deadline) {
		try {
			const res = await rawHttpRequest(port, {
				method: "POST",
				path: "/mcp",
				headers: {
					"Content-Type": "application/json",
					Accept: "application/json, text/event-stream",
				},
				body: payload,
			});
			if (res.status === 200) return;
		} catch {
			// Server still starting
		}
		await new Promise((r) => setTimeout(r, 150));
	}
	throw new Error(
		`HTTP MCP server on 127.0.0.1:${port} did not become ready within ${timeoutMs}ms. stderr: ${getStderr().trim()}`,
	);
};

type StartedHttpServer = {
	readonly getStderr: () => string;
	readonly stop: () => Promise<void>;
};

const connectHttpMcpServer = async (options: {
	readonly clientName: string;
	readonly readyTimeoutMs: number;
	readonly start: (port: number) => StartedHttpServer;
}): Promise<{
	readonly port: number;
	readonly client: Client;
	readonly close: () => Promise<void>;
}> => {
	const port = await getFreeLoopbackPort();
	const server = options.start(port);
	try {
		await waitForHttpMcpReady(port, options.readyTimeoutMs, server.getStderr);
	} catch (error) {
		await server.stop();
		throw error;
	}

	const transport = new StreamableHTTPClientTransport(
		new URL(`http://127.0.0.1:${port}/mcp`),
	);
	const client = new Client({
		name: options.clientName,
		version: "0.0.1",
	});
	try {
		await client.connect(transport);
	} catch (error) {
		await client.close().catch(() => {});
		await server.stop();
		throw error;
	}

	return {
		port,
		client,
		close: async () => {
			await client.close().catch(() => {});
			await server.stop();
		},
	};
};

const probeHttpFailClosed = async (options: {
	readonly clientName: string;
	readonly readyTimeoutMs: number;
	readonly toolset: Toolset;
	readonly filepath: string;
	readonly passDetail: string;
	readonly start: (port: number) => StartedHttpServer;
}): Promise<{ ok: boolean; detail: string }> => {
	const connected = await connectHttpMcpServer({
		clientName: options.clientName,
		readyTimeoutMs: options.readyTimeoutMs,
		start: options.start,
	});
	try {
		const res = await connected.client.callTool({
			name:
				options.toolset === "compact"
					? "convert-local-file"
					: "pdf-to-markdown",
			arguments: { filepath: options.filepath },
		});
		const text = JSON.stringify(res.content ?? []);
		const ok =
			res.isError === true &&
			text.includes("Local file tools are disabled in HTTP mode");
		return {
			ok,
			detail: ok
				? options.passDetail
				: `expected D6 refusal, got isError=${String(res.isError)} text=${text}`,
		};
	} finally {
		await connected.close();
	}
};

const runHttpSecurityProbes = async (
	formFactor: FormFactor,
	port: number,
	toolset: Toolset,
	verifyD6FailClosed: () => Promise<{ ok: boolean; detail: string }>,
): Promise<CaseOutcome[]> => {
	const outcomes: CaseOutcome[] = [];
	const payload = JSON.stringify({
		jsonrpc: "2.0",
		id: 99,
		method: "tools/list",
		params: {},
	});

	const t0 = Date.now();
	const notFound = await rawHttpRequest(port, {
		method: "GET",
		path: "/unknown",
	});
	const getMcp = await rawHttpRequest(port, { method: "GET", path: "/mcp" });
	const routingOk =
		notFound.status === 404 &&
		getMcp.status === 405 &&
		getMcp.headers.allow === "POST";
	outcomes.push({
		formFactor,
		caseId: "http-routing-404-405",
		category: "transport",
		tool: "http-guard",
		status: routingOk ? "PASS" : "FAIL",
		durationMs: Date.now() - t0,
		detail: routingOk
			? "verified 404 /unknown and 405 Allow: POST on GET /mcp (D33)"
			: `expected 404 & 405 Allow: POST, got ${notFound.status} and ${getMcp.status} (Allow=${String(getMcp.headers.allow)})`,
	});

	const t1 = Date.now();
	const badHost = await rawHttpRequest(port, {
		method: "POST",
		path: "/mcp",
		headers: {
			Host: "rebind.evil.com:3000",
			"Content-Type": "application/json",
			Accept: "application/json, text/event-stream",
		},
		body: payload,
	});
	const badOrigin = await rawHttpRequest(port, {
		method: "POST",
		path: "/mcp",
		headers: {
			Origin: "https://evil.com",
			"Content-Type": "application/json",
			Accept: "application/json, text/event-stream",
		},
		body: payload,
	});
	const guardsOk = badHost.status === 403 && badOrigin.status === 403;
	outcomes.push({
		formFactor,
		caseId: "http-host-origin-403",
		category: "transport",
		tool: "http-guard",
		status: guardsOk ? "PASS" : "FAIL",
		durationMs: Date.now() - t1,
		detail: guardsOk
			? "verified Host and Origin 403 guards (D33, I5)"
			: `expected 403 & 403, got Host=${badHost.status} Origin=${badOrigin.status}`,
	});

	const t2 = Date.now();
	const d6 = await verifyD6FailClosed();
	outcomes.push({
		formFactor,
		caseId: "http-d6-fail-closed",
		category: "transport",
		tool: toolset === "compact" ? "convert-local-file" : "pdf-to-markdown",
		status: d6.ok ? "PASS" : "FAIL",
		durationMs: Date.now() - t2,
		detail: d6.detail,
	});

	return outcomes;
};

const spawnLocalHttpServer = (
	distEntry: string,
	port: number,
	toolset: Toolset,
	env: Record<string, string>,
): StartedHttpServer => {
	const stderrChunks: string[] = [];
	const child = spawn(
		"bun",
		[
			distEntry,
			"--transport=http",
			"--host=127.0.0.1",
			`--port=${port}`,
			`--toolset=${toolset}`,
		],
		{ env, stdio: ["ignore", "ignore", "pipe"] },
	);
	child.stderr.on("data", (chunk: Buffer | string) => {
		stderrChunks.push(chunk.toString());
	});
	return {
		getStderr: () => stderrChunks.join(""),
		stop: () => killChildCleanly(child),
	};
};

const spawnDockerHttpContainer = (options: {
	readonly containerName: string;
	readonly port: number;
	readonly dockerImage: string;
	readonly toolset: Toolset;
	readonly extraArgs?: readonly string[];
}): StartedHttpServer => {
	const stderrChunks: string[] = [];
	const child = spawn(
		"docker",
		[
			"run",
			"--rm",
			"--name",
			options.containerName,
			"-p",
			`127.0.0.1:${options.port}:3000`,
			...(options.extraArgs ?? []),
			"-e",
			`MCP_ALLOWED_HOSTS=127.0.0.1:${options.port},localhost:${options.port},127.0.0.1,localhost`,
			options.dockerImage,
			"--transport=http",
			"--host=0.0.0.0",
			"--port=3000",
			`--toolset=${options.toolset}`,
		],
		{ stdio: ["ignore", "ignore", "pipe"] },
	);
	child.stderr.on("data", (chunk: Buffer | string) => {
		stderrChunks.push(chunk.toString());
	});
	return {
		getStderr: () => stderrChunks.join(""),
		stop: async () => {
			await execFileAsync("docker", ["rm", "-f", options.containerName]).catch(
				() => {},
			);
			await killChildCleanly(child);
		},
	};
};

export const provisionLocalHttp = async (
	ctx: ProvisionContext,
	distEntry: string,
	localAllowedPaths: string,
	adHoc?: ResolvedAdHocFile,
): Promise<ActiveMcpFormFactor> => {
	await access(distEntry);
	const connected = await connectHttpMcpServer({
		clientName: "markdownify-e2e-local-http",
		readyTimeoutMs: 15_000,
		start: (port) =>
			spawnLocalHttpServer(
				distEntry,
				port,
				ctx.toolset,
				envRecord({ MD_ALLOWED_PATHS: localAllowedPaths }),
			),
	});

	return {
		kind: "mcp",
		formFactor: "local-http",
		sampleDirPath: ctx.sampleDir,
		...(adHoc ? { adHocTargetPath: adHoc.resolvedPath } : {}),
		client: connected.client,
		runHttpGuardChecks: () =>
			runHttpSecurityProbes("local-http", connected.port, ctx.toolset, () =>
				probeHttpFailClosed({
					clientName: "markdownify-e2e-d6-probe",
					readyTimeoutMs: 15_000,
					toolset: ctx.toolset,
					filepath: join(ctx.sampleDir, "test.pdf"),
					passDetail:
						"verified D6 fail-closed refusal when MD_ALLOWED_PATHS is unset",
					start: (d6Port) =>
						spawnLocalHttpServer(
							distEntry,
							d6Port,
							ctx.toolset,
							envRecord({
								MD_ALLOWED_PATHS: undefined,
								MCP_ALLOW_UNRESTRICTED_PATHS: undefined,
							}),
						),
				}),
			),
		close: connected.close,
	};
};

export const provisionDockerHttp = async (
	ctx: ProvisionContext,
	adHoc?: ResolvedAdHocFile,
): Promise<ActiveMcpFormFactor> => {
	await ensureDockerBuilt(ctx);
	const mount = dockerAdHocMountConfig(adHoc);
	const containerName = `markdownify-e2e-http-${randomUUID().slice(0, 8)}`;
	const connected = await connectHttpMcpServer({
		clientName: "markdownify-e2e-docker-http",
		readyTimeoutMs: 20_000,
		start: (port) =>
			spawnDockerHttpContainer({
				containerName,
				port,
				dockerImage: ctx.dockerImage,
				toolset: ctx.toolset,
				extraArgs: [
					"-v",
					`${ctx.sampleDir}:/data:ro`,
					...mount.mountArgs,
					"-e",
					`MD_ALLOWED_PATHS=${mount.allowedPaths}`,
				],
			}),
	});

	return {
		kind: "mcp",
		formFactor: "docker-http",
		sampleDirPath: "/data",
		...(mount.targetPath ? { adHocTargetPath: mount.targetPath } : {}),
		client: connected.client,
		runHttpGuardChecks: () =>
			runHttpSecurityProbes("docker-http", connected.port, ctx.toolset, () =>
				probeHttpFailClosed({
					clientName: "markdownify-e2e-docker-d6",
					readyTimeoutMs: 20_000,
					toolset: ctx.toolset,
					filepath: "/data/test.pdf",
					passDetail:
						"verified container D6 fail-closed refusal when MD_ALLOWED_PATHS is unset",
					start: (d6Port) =>
						spawnDockerHttpContainer({
							containerName: `markdownify-e2e-d6-${randomUUID().slice(0, 8)}`,
							port: d6Port,
							dockerImage: ctx.dockerImage,
							toolset: ctx.toolset,
						}),
				}),
			),
		close: connected.close,
	};
};

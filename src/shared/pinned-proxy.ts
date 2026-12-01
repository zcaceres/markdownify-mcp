import { randomUUID, timingSafeEqual } from "node:crypto";
import { lookup } from "node:dns/promises";
import http from "node:http";
import net, { type AddressInfo, isIP } from "node:net";
import { isPrivateOrReservedIp, normalizeHostname } from "./ip.js";
import type { PinnedAddress } from "./pinned-http.js";

export type ProxyHostResolver = (
	hostname: string,
) => Promise<readonly PinnedAddress[]>;

export type ProxyDialer = (
	host: string,
	port: number,
	family?: number,
) => net.Socket;

export type PinnedGitProxyOptions = {
	readonly resolver?: ProxyHostResolver;
	readonly dial?: ProxyDialer;
};

const defaultResolver: ProxyHostResolver = (hostname) =>
	lookup(hostname, { all: true, verbatim: true });

const defaultDialer: ProxyDialer = (host, port, family) =>
	net.connect({
		host,
		port,
		...(family === 4 || family === 6 ? { family } : {}),
	});

const isBlockedHostname = (hostname: string): boolean =>
	hostname === "" ||
	hostname === "localhost" ||
	hostname.endsWith(".localhost") ||
	hostname.endsWith(".local") ||
	hostname.endsWith(".internal");

const parseAuthority = (
	authority: string,
): { readonly host: string; readonly port: number } | null => {
	const trimmed = authority.trim();
	if (trimmed === "") return null;

	let rawHost: string;
	let rawPort: string;
	if (trimmed.startsWith("[")) {
		const closing = trimmed.indexOf("]");
		if (closing === -1 || trimmed[closing + 1] !== ":") return null;
		rawHost = trimmed.slice(0, closing + 1);
		rawPort = trimmed.slice(closing + 2);
	} else {
		const lastColon = trimmed.lastIndexOf(":");
		if (lastColon <= 0) return null;
		rawHost = trimmed.slice(0, lastColon);
		rawPort = trimmed.slice(lastColon + 1);
	}

	if (!/^\d+$/.test(rawPort)) return null;
	const port = Number.parseInt(rawPort, 10);
	if (!Number.isSafeInteger(port) || port < 1 || port > 65535) return null;

	const host = normalizeHostname(rawHost);
	if (!host) return null;
	return { host, port };
};

const verifyProxyAuth = (
	header: string | string[] | undefined,
	expectedHeader: string,
): boolean => {
	const value = Array.isArray(header) ? header[0] : header;
	if (typeof value !== "string") return false;
	const a = Buffer.from(value, "utf-8");
	const b = Buffer.from(expectedHeader, "utf-8");
	if (a.byteLength !== b.byteLength) return false;
	return timingSafeEqual(a, b);
};

type ResolvedTarget =
	| { readonly ok: true; readonly target: PinnedAddress }
	| { readonly ok: false; readonly status: 403 | 502; readonly reason: string };

const resolveAndValidateHost = async (
	rawHost: string,
	resolver: ProxyHostResolver,
): Promise<ResolvedTarget> => {
	const hostname = normalizeHostname(rawHost);
	if (isBlockedHostname(hostname) || isPrivateOrReservedIp(hostname)) {
		return {
			ok: false,
			status: 403,
			reason: `Blocked private or disallowed host "${hostname}"`,
		};
	}

	const ipFamily = isIP(hostname);
	if (ipFamily !== 0) {
		return { ok: true, target: { address: hostname, family: ipFamily } };
	}

	let addresses: readonly PinnedAddress[];
	try {
		addresses = await resolver(hostname);
	} catch {
		return {
			ok: false,
			status: 502,
			reason: `Could not resolve host "${hostname}"`,
		};
	}

	if (!addresses || addresses.length === 0) {
		return {
			ok: false,
			status: 502,
			reason: `Could not resolve host "${hostname}"`,
		};
	}

	for (const entry of addresses) {
		if (isPrivateOrReservedIp(entry.address)) {
			return {
				ok: false,
				status: 403,
				reason: `Blocked private IP resolved for "${hostname}"`,
			};
		}
	}

	return { ok: true, target: addresses[0] };
};

/**
 * Runs `fn` with an ephemeral authenticated loopback (`127.0.0.1:0`) HTTP/CONNECT proxy
 * so child `repomix`/`git` processes resolve DNS once per target host, validate all IPs
 * against private/reserved ranges, and dial the pinned public IP directly (D14, I1).
 */
export const withPinnedGitProxy = async <T>(
	fn: (proxyEnv: Record<string, string>) => Promise<T>,
	options: PinnedGitProxyOptions = {},
): Promise<T> => {
	const resolver = options.resolver ?? defaultResolver;
	const dial = options.dial ?? defaultDialer;
	const token = randomUUID();
	const expectedAuth = `Basic ${Buffer.from(`proxy:${token}`, "utf-8").toString("base64")}`;
	const activeSockets = new Set<net.Socket>();

	const trackSocket = (socket: net.Socket) => {
		activeSockets.add(socket);
		socket.on("close", () => {
			activeSockets.delete(socket);
		});
	};

	const server = http.createServer((req, res) => {
		if (!verifyProxyAuth(req.headers["proxy-authorization"], expectedAuth)) {
			res.writeHead(407, {
				"Proxy-Authenticate": 'Basic realm="markdownify-proxy"',
			});
			res.end("Proxy authentication required");
			return;
		}

		let parsed: URL;
		try {
			parsed = new URL(req.url ?? "");
		} catch {
			res.writeHead(400);
			res.end("Bad proxy request URL");
			return;
		}

		if (parsed.protocol !== "http:") {
			res.writeHead(403);
			res.end("Only http: proxy requests or HTTPS CONNECT tunnels are allowed");
			return;
		}

		const targetPort = parsed.port ? Number.parseInt(parsed.port, 10) : 80;

		void resolveAndValidateHost(parsed.hostname, resolver).then((resolved) => {
			if (!resolved.ok) {
				res.writeHead(resolved.status);
				res.end(resolved.reason);
				return;
			}

			const forwardHeaders: http.OutgoingHttpHeaders = {};
			for (const [key, val] of Object.entries(req.headers)) {
				const lower = key.toLowerCase();
				if (lower === "proxy-authorization" || lower === "proxy-connection") {
					continue;
				}
				forwardHeaders[key] = val;
			}
			forwardHeaders.host = parsed.host;

			const upstreamReq = http.request(
				{
					hostname: resolved.target.address,
					port: targetPort,
					family: resolved.target.family,
					method: req.method,
					path: `${parsed.pathname || "/"}${parsed.search}`,
					headers: forwardHeaders,
					agent: false,
					createConnection: () => {
						const sock = dial(
							resolved.target.address,
							targetPort,
							resolved.target.family,
						);
						trackSocket(sock);
						return sock;
					},
				},
				(upstreamRes) => {
					res.writeHead(upstreamRes.statusCode ?? 502, upstreamRes.headers);
					upstreamRes.pipe(res);
				},
			);

			upstreamReq.on("error", () => {
				if (!res.headersSent) {
					res.writeHead(502);
				}
				res.end("Upstream connection failed");
			});

			req.pipe(upstreamReq);
		});
	});

	server.on("connection", (socket) => {
		trackSocket(socket);
	});

	server.on("connect", (req, clientSocket, head) => {
		const netClient = clientSocket as net.Socket;
		trackSocket(netClient);

		if (!verifyProxyAuth(req.headers["proxy-authorization"], expectedAuth)) {
			netClient.end(
				'HTTP/1.1 407 Proxy Authentication Required\r\nProxy-Authenticate: Basic realm="markdownify-proxy"\r\nConnection: close\r\n\r\n',
			);
			return;
		}

		const authority = parseAuthority(req.url ?? "");
		if (!authority) {
			netClient.end("HTTP/1.1 400 Bad Request\r\nConnection: close\r\n\r\n");
			return;
		}

		void resolveAndValidateHost(authority.host, resolver).then((resolved) => {
			if (!resolved.ok) {
				const statusText =
					resolved.status === 403 ? "403 Forbidden" : "502 Bad Gateway";
				netClient.end(`HTTP/1.1 ${statusText}\r\nConnection: close\r\n\r\n`);
				return;
			}

			const upstream = dial(
				resolved.target.address,
				authority.port,
				resolved.target.family,
			);
			trackSocket(upstream);

			upstream.on("connect", () => {
				netClient.write(
					"HTTP/1.1 200 Connection Established\r\nConnection: close\r\n\r\n",
				);
				if (head.byteLength > 0) {
					upstream.write(head);
				}
				upstream.pipe(netClient);
				netClient.pipe(upstream);
			});

			upstream.on("error", () => {
				if (!netClient.destroyed) {
					netClient.end(
						"HTTP/1.1 502 Bad Gateway\r\nConnection: close\r\n\r\n",
					);
				}
			});

			netClient.on("error", () => {
				upstream.destroy();
			});
			netClient.on("close", () => {
				upstream.destroy();
			});
			upstream.on("close", () => {
				netClient.destroy();
			});
		});
	});

	await new Promise<void>((resolve, reject) => {
		server.once("error", reject);
		server.listen(0, "127.0.0.1", () => {
			server.off("error", reject);
			resolve();
		});
	});

	const addr = server.address() as AddressInfo;
	const proxyUrl = `http://proxy:${token}@127.0.0.1:${addr.port}`;
	const proxyEnv: Record<string, string> = {
		HTTP_PROXY: proxyUrl,
		HTTPS_PROXY: proxyUrl,
		ALL_PROXY: proxyUrl,
		http_proxy: proxyUrl,
		https_proxy: proxyUrl,
		all_proxy: proxyUrl,
		NO_PROXY: "",
		no_proxy: "",
	};

	try {
		return await fn(proxyEnv);
	} finally {
		for (const socket of activeSockets) {
			socket.destroy();
		}
		await new Promise<void>((resolve) => {
			server.close(() => resolve());
		});
	}
};

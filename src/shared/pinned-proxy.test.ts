import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import http from "node:http";
import net, { type AddressInfo } from "node:net";
import { withPinnedGitProxy } from "./pinned-proxy.js";

function rawProxyExchange(
	proxyPort: number,
	requestText: string,
): Promise<string> {
	return new Promise((resolve, reject) => {
		const socket = net.connect({ host: "127.0.0.1", port: proxyPort });
		let data = "";
		socket.setTimeout(2_000);
		socket.on("connect", () => {
			socket.write(requestText);
		});
		socket.on("data", (chunk) => {
			data += chunk.toString("utf-8");
			if (data.includes("\r\n\r\n")) {
				socket.end();
			}
		});
		socket.on("end", () => resolve(data));
		socket.on("timeout", () => {
			socket.destroy();
			resolve(data);
		});
		socket.on("error", reject);
	});
}

describe("withPinnedGitProxy (D14, I1)", () => {
	let echoServer: net.Server;
	let echoPort: number;

	beforeAll(async () => {
		echoServer = net.createServer((sock) => {
			sock.once("data", (chunk) => {
				sock.write(`ECHO:${chunk.toString("utf-8")}`);
				sock.end();
			});
		});
		await new Promise<void>((resolve) => {
			echoServer.listen(0, "127.0.0.1", () => {
				echoPort = (echoServer.address() as AddressInfo).port;
				resolve();
			});
		});
	});

	afterAll(async () => {
		await new Promise<void>((resolve) => echoServer.close(() => resolve()));
	});

	test("rejects unauthenticated CONNECT requests with 407", async () => {
		await withPinnedGitProxy(async (proxyEnv) => {
			const proxyUrl = new URL(proxyEnv.HTTPS_PROXY);
			const res = await rawProxyExchange(
				Number(proxyUrl.port),
				`CONNECT example.com:443 HTTP/1.1\r\nHost: example.com:443\r\n\r\n`,
			);
			expect(res).toContain("407 Proxy Authentication Required");
		});
	});

	test("blocks CONNECT to loopback, localhost, and private-resolved hostnames with 403", async () => {
		await withPinnedGitProxy(
			async (proxyEnv) => {
				const proxyUrl = new URL(proxyEnv.HTTPS_PROXY);
				const auth = Buffer.from(
					`${proxyUrl.username}:${proxyUrl.password}`,
				).toString("base64");
				const p = Number(proxyUrl.port);

				const r1 = await rawProxyExchange(
					p,
					`CONNECT 127.0.0.1:${echoPort} HTTP/1.1\r\nHost: 127.0.0.1:${echoPort}\r\nProxy-Authorization: Basic ${auth}\r\n\r\n`,
				);
				expect(r1).toContain("403 Forbidden");

				const r2 = await rawProxyExchange(
					p,
					`CONNECT localhost:${echoPort} HTTP/1.1\r\nHost: localhost:${echoPort}\r\nProxy-Authorization: Basic ${auth}\r\n\r\n`,
				);
				expect(r2).toContain("403 Forbidden");

				const r3 = await rawProxyExchange(
					p,
					`CONNECT private.example:443 HTTP/1.1\r\nHost: private.example:443\r\nProxy-Authorization: Basic ${auth}\r\n\r\n`,
				);
				expect(r3).toContain("403 Forbidden");
			},
			{
				resolver: async () => [{ address: "169.254.169.254", family: 4 }],
			},
		);
	});

	test("resolves DNS once and dials only the validated public IP (immune to DNS rebinding)", async () => {
		let lookupCount = 0;
		const dialedTargets: Array<{ host: string; port: number }> = [];

		await withPinnedGitProxy(
			async (proxyEnv) => {
				const proxyUrl = new URL(proxyEnv.HTTPS_PROXY);
				const auth = Buffer.from(
					`${proxyUrl.username}:${proxyUrl.password}`,
				).toString("base64");
				const p = Number(proxyUrl.port);

				const reply = await new Promise<string>((resolve, reject) => {
					const socket = net.connect({ host: "127.0.0.1", port: p });
					let buf = "";
					let sentPayload = false;
					socket.on("connect", () => {
						socket.write(
							`CONNECT rebind.example:443 HTTP/1.1\r\nHost: rebind.example:443\r\nProxy-Authorization: Basic ${auth}\r\n\r\n`,
						);
					});
					socket.on("data", (chunk) => {
						buf += chunk.toString("utf-8");
						if (!sentPayload && buf.includes("200 Connection Established")) {
							sentPayload = true;
							socket.write("PING");
						}
					});
					socket.on("end", () => resolve(buf));
					socket.on("error", reject);
				});

				expect(reply).toContain("200 Connection Established");
				expect(reply).toContain("ECHO:PING");
			},
			{
				resolver: async () => {
					lookupCount++;
					// First lookup returns a public IP; a 2nd lookup would return 127.0.0.1!
					if (lookupCount === 1) {
						return [{ address: "93.184.216.34", family: 4 }];
					}
					return [{ address: "127.0.0.1", family: 4 }];
				},
				dial: (host, port) => {
					dialedTargets.push({ host, port });
					// Redirect test socket to local echoServer so we don't hit the real internet
					return net.connect({ host: "127.0.0.1", port: echoPort });
				},
			},
		);

		expect(lookupCount).toBe(1);
		expect(dialedTargets).toEqual([{ host: "93.184.216.34", port: 443 }]);
	});

	test("blocks plain HTTP proxy requests to private targets and shuts down cleanly on throw", async () => {
		let observedPort = 0;
		await expect(
			withPinnedGitProxy(
				async (proxyEnv) => {
					const proxyUrl = new URL(proxyEnv.HTTP_PROXY);
					observedPort = Number(proxyUrl.port);
					const auth = Buffer.from(
						`${proxyUrl.username}:${proxyUrl.password}`,
					).toString("base64");

					const status = await new Promise<number>((resolve, reject) => {
						const req = http.request(
							{
								host: "127.0.0.1",
								port: observedPort,
								method: "GET",
								path: `http://127.0.0.1:${echoPort}/secret`,
								headers: {
									host: `127.0.0.1:${echoPort}`,
									"proxy-authorization": `Basic ${auth}`,
								},
							},
							(res) => {
								res.resume();
								resolve(res.statusCode ?? 0);
							},
						);
						req.on("error", reject);
						req.end();
					});
					expect(status).toBe(403);
					throw new Error("simulated child failure");
				},
				{ resolver: async () => [{ address: "127.0.0.1", family: 4 }] },
			),
		).rejects.toThrow("simulated child failure");

		// Confirm proxy server closed after throw
		await expect(
			new Promise<void>((resolve, reject) => {
				const s = net.connect({ host: "127.0.0.1", port: observedPort });
				s.on("connect", () => {
					s.destroy();
					resolve();
				});
				s.on("error", reject);
			}),
		).rejects.toThrow();
	});
});

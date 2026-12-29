import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import http from "node:http";
import type { AddressInfo } from "node:net";
import { gzipSync } from "node:zlib";
import { pinnedHttpRequest } from "./pinned-http.js";

describe("pinnedHttpRequest (D14, I1)", () => {
	let server: http.Server;
	let port: number;
	let lastHostHeader: string | undefined;

	beforeAll(async () => {
		server = http.createServer((req, res) => {
			lastHostHeader = req.headers.host;
			if (req.url === "/ok") {
				res.writeHead(200, { "content-type": "text/html; charset=utf-8" });
				res.end("<h1>Pinned OK</h1>");
				return;
			}
			if (req.url === "/gzip") {
				const gz = gzipSync(Buffer.from("<h1>Gzipped Body</h1>"));
				res.writeHead(200, {
					"content-type": "text/html",
					"content-encoding": "gzip",
				});
				res.end(gz);
				return;
			}
			if (req.url === "/redirect") {
				res.writeHead(302, { location: "/ok" });
				res.end("redirecting");
				return;
			}
			if (req.url === "/big-declared") {
				const body = Buffer.alloc(1024, "a");
				res.writeHead(200, {
					"content-type": "text/plain",
					"content-length": String(body.byteLength),
				});
				res.end(body);
				return;
			}
			if (req.url === "/big-chunked") {
				res.writeHead(200, { "content-type": "text/plain" });
				res.write(Buffer.alloc(300, "x"));
				res.write(Buffer.alloc(300, "y"));
				res.end();
				return;
			}
			if (req.url === "/slow") {
				setTimeout(() => {
					if (!res.writableEnded) {
						res.writeHead(200, { "content-type": "text/plain" });
						res.end("late");
					}
				}, 500);
				return;
			}
			res.writeHead(404);
			res.end("not found");
		});
		await new Promise<void>((resolve) => {
			server.listen(0, "127.0.0.1", () => {
				const addr = server.address() as AddressInfo;
				port = addr.port;
				resolve();
			});
		});
	});

	afterAll(async () => {
		await new Promise<void>((resolve) => server.close(() => resolve()));
	});

	test("dials pinned IP directly without OS DNS and preserves Host header", async () => {
		lastHostHeader = undefined;
		const res = await pinnedHttpRequest(
			`http://rebind.invalid:${port}/ok`,
			[{ address: "127.0.0.1", family: 4 }],
			{ timeoutMs: 5_000, maxBytes: 1024 * 1024 },
		);
		expect(res.ok).toBe(true);
		if (!res.ok) return;
		expect(res.value.status).toBe(200);
		expect(Buffer.from(res.value.body).toString("utf-8")).toBe(
			"<h1>Pinned OK</h1>",
		);
		expect(res.value.contentType).toBe("text/html; charset=utf-8");
		expect<string | undefined>(lastHostHeader).toBe(`rebind.invalid:${port}`);
	});

	test("does not auto-follow 3xx redirects and exposes Location header", async () => {
		const res = await pinnedHttpRequest(
			`http://rebind.invalid:${port}/redirect`,
			[{ address: "127.0.0.1", family: 4 }],
			{ timeoutMs: 5_000, maxBytes: 1024 * 1024 },
		);
		expect(res.ok).toBe(true);
		if (!res.ok) return;
		expect(res.value.status).toBe(302);
		expect(res.value.location).toBe("/ok");
		expect(res.value.body.byteLength).toBe(0);
	});

	test("decompresses gzip responses transparently", async () => {
		const res = await pinnedHttpRequest(
			`http://rebind.invalid:${port}/gzip`,
			[{ address: "127.0.0.1", family: 4 }],
			{ timeoutMs: 5_000, maxBytes: 1024 * 1024 },
		);
		expect(res.ok).toBe(true);
		if (!res.ok) return;
		expect(Buffer.from(res.value.body).toString("utf-8")).toBe(
			"<h1>Gzipped Body</h1>",
		);
	});

	test("enforces maxBytes on declared Content-Length and chunked streams", async () => {
		const r1 = await pinnedHttpRequest(
			`http://rebind.invalid:${port}/big-declared`,
			[{ address: "127.0.0.1", family: 4 }],
			{ timeoutMs: 5_000, maxBytes: 200 },
		);
		expect(r1).toEqual({
			ok: false,
			error: { kind: "too-large", maxBytes: 200 },
		});

		const r2 = await pinnedHttpRequest(
			`http://rebind.invalid:${port}/big-chunked`,
			[{ address: "127.0.0.1", family: 4 }],
			{ timeoutMs: 5_000, maxBytes: 400 },
		);
		expect(r2).toEqual({
			ok: false,
			error: { kind: "too-large", maxBytes: 400 },
		});
	});

	test("aborts with timeout error when timeoutMs is exceeded", async () => {
		const res = await pinnedHttpRequest(
			`http://rebind.invalid:${port}/slow`,
			[{ address: "127.0.0.1", family: 4 }],
			{ timeoutMs: 50, maxBytes: 1024 * 1024 },
		);
		expect(res).toEqual({
			ok: false,
			error: { kind: "timeout", timeoutMs: 50 },
		});
	});

	test("rejects when pinnedAddresses is empty", async () => {
		const res = await pinnedHttpRequest(
			`http://rebind.invalid:${port}/ok`,
			[],
			{ timeoutMs: 5_000, maxBytes: 1024 },
		);
		expect(res.ok).toBe(false);
		if (res.ok) return;
		expect(res.error.kind).toBe("network");
	});
});

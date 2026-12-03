import type { LookupAddress } from "node:dns";
import http from "node:http";
import https from "node:https";
import { isIP } from "node:net";
import type { Readable } from "node:stream";
import { createBrotliDecompress, createGunzip, createInflate } from "node:zlib";
import { normalizeHostname } from "./ip.js";
import { err, ok, type Result } from "./types.js";

export type PinnedAddress = {
	readonly address: string;
	readonly family: number;
};

export type PinnedHttpError =
	| { readonly kind: "timeout"; readonly timeoutMs: number }
	| { readonly kind: "too-large"; readonly maxBytes: number }
	| { readonly kind: "network"; readonly reason: string };

export type PinnedHttpResponse = {
	readonly status: number;
	readonly body: Uint8Array;
	readonly location?: string;
	readonly contentType?: string;
};

export type PinnedHttpOptions = {
	readonly timeoutMs: number;
	readonly maxBytes: number;
	readonly skipBody?: boolean;
};

type LookupOptionsArg = {
	family?: number | string;
	all?: boolean;
};

type LookupCallbackArg = (
	error: NodeJS.ErrnoException | null,
	address?: string | LookupAddress[],
	family?: number,
) => void;

const createPinnedLookup = (
	expectedHost: string,
	pinnedAddresses: readonly PinnedAddress[],
) => {
	return (
		hostname: string,
		optionsOrCallback: LookupOptionsArg | LookupCallbackArg,
		maybeCallback?: LookupCallbackArg,
	): void => {
		const options: LookupOptionsArg =
			typeof optionsOrCallback === "function" ? {} : (optionsOrCallback ?? {});
		const callback: LookupCallbackArg | undefined =
			typeof optionsOrCallback === "function"
				? optionsOrCallback
				: maybeCallback;
		if (!callback) return;

		const requestedHost = normalizeHostname(hostname);
		if (requestedHost !== expectedHost) {
			callback(
				new Error(
					`Pinned DNS mismatch: expected "${expectedHost}", got "${requestedHost}"`,
				),
			);
			return;
		}

		if (options.all) {
			callback(
				null,
				pinnedAddresses.map((entry) => ({
					address: entry.address,
					family: entry.family,
				})),
			);
			return;
		}

		const requestedFamily =
			typeof options.family === "number" ? options.family : 0;
		const chosen =
			(requestedFamily === 4 || requestedFamily === 6
				? pinnedAddresses.find((entry) => entry.family === requestedFamily)
				: undefined) ?? pinnedAddresses[0];
		if (!chosen) {
			callback(
				new Error(`No pinned IP address available for "${expectedHost}"`),
			);
			return;
		}
		callback(null, chosen.address, chosen.family);
	};
};

const firstHeader = (
	value: string | string[] | undefined,
): string | undefined => {
	if (Array.isArray(value)) return value[0];
	return value;
};

const createDecoder = (
	contentEncoding: string | undefined,
): Readable | undefined => {
	if (!contentEncoding) return undefined;
	const normalized = contentEncoding.trim().toLowerCase();
	if (normalized === "" || normalized === "identity") return undefined;
	if (normalized === "gzip" || normalized === "x-gzip") return createGunzip();
	if (normalized === "deflate") return createInflate();
	if (normalized === "br") return createBrotliDecompress();
	return undefined;
};

/**
 * Performs a single-hop HTTP/HTTPS GET pinned at connect time to `pinnedAddresses` (D14, I1).
 * Uses built-in `node:http`/`node:https` with a strict custom `lookup` so neither Node nor Bun
 * performs a second DNS lookup between SSRF validation and TCP connect.
 */
export const pinnedHttpRequest = (
	url: string,
	pinnedAddresses: readonly PinnedAddress[],
	options: PinnedHttpOptions,
): Promise<Result<PinnedHttpResponse, PinnedHttpError>> => {
	if (pinnedAddresses.length === 0) {
		return Promise.resolve(
			err({ kind: "network", reason: `No pinned IP addresses for ${url}` }),
		);
	}

	let parsed: URL;
	try {
		parsed = new URL(url);
	} catch {
		return Promise.resolve(
			err({ kind: "network", reason: `Invalid URL "${url}"` }),
		);
	}

	if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
		return Promise.resolve(
			err({
				kind: "network",
				reason: "Only http: and https: schemes are allowed.",
			}),
		);
	}

	const expectedHost = normalizeHostname(parsed.hostname);
	const isHttps = parsed.protocol === "https:";
	const defaultPort = isHttps ? 443 : 80;
	const port = parsed.port ? Number.parseInt(parsed.port, 10) : defaultPort;
	const requestPath = `${parsed.pathname || "/"}${parsed.search}`;
	const lookup = createPinnedLookup(expectedHost, pinnedAddresses);

	return new Promise((resolve) => {
		let settled = false;
		let activeResponse: http.IncomingMessage | undefined;
		let activeDecoder: Readable | undefined;

		const finish = (result: Result<PinnedHttpResponse, PinnedHttpError>) => {
			if (settled) return;
			settled = true;
			clearTimeout(timer);
			resolve(result);
		};

		const requestOptions: https.RequestOptions = {
			protocol: parsed.protocol,
			hostname: expectedHost,
			port,
			path: requestPath,
			method: "GET",
			agent: false,
			lookup: lookup as unknown as http.RequestOptions["lookup"],
			headers: {
				host: parsed.host,
				"user-agent":
					"markdownify-mcp/2.0 (https://github.com/zcaceres/markdownify-mcp)",
				accept: "*/*",
				"accept-encoding": "gzip, deflate, br",
				connection: "close",
			},
			...(isHttps
				? {
						servername: isIP(expectedHost) === 0 ? expectedHost : undefined,
						rejectUnauthorized: true,
					}
				: {}),
		};

		const req = isHttps
			? https.request(requestOptions)
			: http.request(requestOptions);

		const timer = setTimeout(() => {
			req.destroy();
			activeResponse?.destroy();
			activeDecoder?.destroy();
			finish(err({ kind: "timeout", timeoutMs: options.timeoutMs }));
		}, options.timeoutMs);

		req.on("error", (error: Error) => {
			finish(
				err({ kind: "network", reason: error.message || "Request failed" }),
			);
		});

		req.on("response", (res) => {
			activeResponse = res;
			const status = res.statusCode ?? 0;
			const location = firstHeader(res.headers.location);
			const contentType = firstHeader(res.headers["content-type"]);

			if (
				options.skipBody ||
				(status >= 300 && status < 400 && location !== undefined) ||
				status < 200 ||
				status >= 300
			) {
				res.destroy();
				finish(
					ok({
						status,
						body: new Uint8Array(),
						...(location !== undefined ? { location } : {}),
						...(contentType !== undefined ? { contentType } : {}),
					}),
				);
				return;
			}

			const rawLength = firstHeader(res.headers["content-length"]);
			if (rawLength && /^\d+$/.test(rawLength.trim())) {
				const declared = Number.parseInt(rawLength.trim(), 10);
				if (declared > options.maxBytes) {
					res.destroy();
					finish(err({ kind: "too-large", maxBytes: options.maxBytes }));
					return;
				}
			}

			let wireBytes = 0;
			let decodedBytes = 0;
			const chunks: Buffer[] = [];

			const decoder = createDecoder(
				firstHeader(res.headers["content-encoding"]),
			);
			activeDecoder = decoder;

			const abortTooLarge = () => {
				res.destroy();
				decoder?.destroy();
				finish(err({ kind: "too-large", maxBytes: options.maxBytes }));
			};

			if (decoder) {
				res.on("data", (chunk: Buffer | string) => {
					const buf = typeof chunk === "string" ? Buffer.from(chunk) : chunk;
					wireBytes += buf.byteLength;
					if (wireBytes > options.maxBytes) {
						abortTooLarge();
					}
				});
				res.on("error", (error: Error) => {
					decoder.destroy();
					finish(
						err({
							kind: "network",
							reason: error.message || "Stream read failed",
						}),
					);
				});

				res.pipe(decoder as unknown as NodeJS.WritableStream);

				decoder.on("data", (chunk: Buffer | string) => {
					const buf = typeof chunk === "string" ? Buffer.from(chunk) : chunk;
					decodedBytes += buf.byteLength;
					if (decodedBytes > options.maxBytes) {
						abortTooLarge();
						return;
					}
					chunks.push(buf);
				});
				decoder.on("error", (error: Error) => {
					res.destroy();
					finish(
						err({
							kind: "network",
							reason: error.message || "Decompression failed",
						}),
					);
				});
				decoder.on("end", () => {
					finish(
						ok({
							status,
							body: new Uint8Array(Buffer.concat(chunks)),
							...(contentType !== undefined ? { contentType } : {}),
						}),
					);
				});
				return;
			}

			res.on("data", (chunk: Buffer | string) => {
				const buf = typeof chunk === "string" ? Buffer.from(chunk) : chunk;
				decodedBytes += buf.byteLength;
				if (decodedBytes > options.maxBytes) {
					abortTooLarge();
					return;
				}
				chunks.push(buf);
			});
			res.on("error", (error: Error) => {
				finish(
					err({
						kind: "network",
						reason: error.message || "Stream read failed",
					}),
				);
			});
			res.on("end", () => {
				finish(
					ok({
						status,
						body: new Uint8Array(Buffer.concat(chunks)),
						...(contentType !== undefined ? { contentType } : {}),
					}),
				);
			});
		});

		req.end();
	});
};

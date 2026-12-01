import { lookup } from "node:dns/promises";
import { pinnedHttpRequest } from "../../shared/pinned-http.js";
import { err, ok, type Result } from "../../shared/types.js";
import type {
	FetchedResponse,
	ResolvedAddress,
	WebUrl,
} from "../../web-conversion/nouns.js";
import type {
	FetchError,
	FetchWebUrl,
	ResolveHost,
} from "../../web-conversion/ports.js";
import { shouldPassUrlDirectly } from "../../web-conversion/verbs.js";

export type LiveNetwork = {
	readonly resolveHost: ResolveHost;
	readonly fetchWebUrl: FetchWebUrl;
	readonly fetchCount: () => number;
};

export const createLiveNetwork = (): LiveNetwork => {
	let fetches = 0;

	return {
		fetchCount: () => fetches,
		resolveHost: async (
			hostname: string,
		): Promise<Result<readonly ResolvedAddress[], string>> => {
			try {
				const addresses = await lookup(hostname, { all: true, verbatim: true });
				return ok(addresses);
			} catch (error: unknown) {
				const reason =
					error instanceof Error ? error.message : "DNS lookup failed";
				return err(reason);
			}
		},
		fetchWebUrl: async (
			url: WebUrl,
			limits: { readonly timeoutMs: number; readonly maxBytes: number },
			pinnedAddresses?: readonly ResolvedAddress[],
		): Promise<Result<FetchedResponse, FetchError>> => {
			fetches++;
			if (!pinnedAddresses || pinnedAddresses.length === 0) {
				return err({
					kind: "network",
					reason: `Refusing unpinned live fetch for ${url}`,
				});
			}

			const fetched = await pinnedHttpRequest(url, pinnedAddresses, {
				timeoutMs: limits.timeoutMs,
				maxBytes: limits.maxBytes,
				skipBody: shouldPassUrlDirectly(url),
			});
			if (!fetched.ok) {
				return fetched;
			}

			return ok({
				status: fetched.value.status,
				body: fetched.value.body,
				finalUrl: url,
				...(fetched.value.location !== undefined
					? { location: fetched.value.location }
					: {}),
				...(fetched.value.contentType !== undefined
					? { contentType: fetched.value.contentType }
					: {}),
			});
		},
	};
};

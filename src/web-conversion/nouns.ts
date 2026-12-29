import type { Brand } from "../shared/types.js";

export const WEB_URL_TOOLS = [
	"webpage-to-markdown",
	"youtube-to-markdown",
	"bing-search-to-markdown",
	"convert-web-url",
] as const;

export type WebUrlTool = (typeof WEB_URL_TOOLS)[number];

export type WebUrl = Brand<string, "WebUrl">;

export const WebUrl = (value: string): WebUrl => value as WebUrl;

export {
	DEFAULT_FETCH_TIMEOUT_MS,
	DEFAULT_MARKITDOWN_TIMEOUT_MS,
	DEFAULT_MAX_DOWNLOAD_BYTES,
	DEFAULT_MAX_REDIRECTS,
} from "../shared/limits.js";

export type ResolvedAddress = {
	readonly address: string;
	readonly family: number;
};

export type WebConversionRequest = {
	readonly tool: WebUrlTool;
	readonly url: WebUrl;
};

export type WebConversionLimits = {
	readonly fetchTimeoutMs: number;
	readonly markitdownTimeoutMs: number;
	readonly maxDownloadBytes: number;
	readonly maxRedirects: number;
};

export type WebConversionOptions = Partial<WebConversionLimits>;

export type FetchedResponse = {
	readonly status: number;
	readonly body: Uint8Array;
	readonly finalUrl: string;
	readonly location?: string;
	readonly contentType?: string;
};

export type TemporaryFile = {
	readonly path: string;
	readonly cleanupDir: string;
};

export type MarkdownResult = {
	readonly text: string;
};

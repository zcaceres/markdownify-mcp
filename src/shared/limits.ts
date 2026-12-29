import { err, ok, type Result } from "./types.js";

/** Default bounded conversion limits (D7). */
export const DEFAULT_FETCH_TIMEOUT_MS = 30_000;
export const DEFAULT_MARKITDOWN_TIMEOUT_MS = 60_000;
export const DEFAULT_MAX_DOWNLOAD_BYTES = 25 * 1024 * 1024;
export const DEFAULT_MAX_REDIRECTS = 10;
export const DEFAULT_REPOMIX_TIMEOUT_MS = 120_000;

export const parseIntEnv = (
	env: Readonly<Record<string, string | undefined>>,
	name: string,
	defaultValue: number,
	min: 0 | 1,
): Result<number, string> => {
	const raw = env[name];
	if (raw === undefined || raw.trim() === "") {
		return ok(defaultValue);
	}
	const trimmed = raw.trim();
	const label = min === 1 ? "positive integer" : "non-negative integer";
	if (!/^\d+$/.test(trimmed)) {
		return err(`Invalid ${name} "${raw}": must be a ${label}`);
	}
	const parsed = Number.parseInt(trimmed, 10);
	if (!Number.isSafeInteger(parsed) || parsed < min) {
		return err(`Invalid ${name} "${raw}": must be a ${label}`);
	}
	return ok(parsed);
};

/** Validate all five MD_* conversion limit env vars fail-fast at startup (D7). */
export const validateConversionLimits = (
	env: Readonly<Record<string, string | undefined>>,
): Result<void, string> => {
	const checks: ReadonlyArray<
		readonly [name: string, defaultValue: number, min: 0 | 1]
	> = [
		["MD_FETCH_TIMEOUT_MS", DEFAULT_FETCH_TIMEOUT_MS, 1],
		["MD_MARKITDOWN_TIMEOUT_MS", DEFAULT_MARKITDOWN_TIMEOUT_MS, 1],
		["MD_MAX_DOWNLOAD_BYTES", DEFAULT_MAX_DOWNLOAD_BYTES, 1],
		["MD_MAX_REDIRECTS", DEFAULT_MAX_REDIRECTS, 0],
		["MD_REPOMIX_TIMEOUT_MS", DEFAULT_REPOMIX_TIMEOUT_MS, 1],
	];
	for (const [name, defaultValue, min] of checks) {
		const parsed = parseIntEnv(env, name, defaultValue, min);
		if (!parsed.ok) return parsed;
	}
	return ok(undefined);
};

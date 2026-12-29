/** Bounded subprocess stdout buffer limits (D7). */
export const MARKITDOWN_MAX_BUFFER_BYTES = 50 * 1024 * 1024;
export const REPOMIX_MAX_BUFFER_BYTES = 100 * 1024 * 1024;

const getStringProp = (value: unknown, key: string): string | undefined => {
	if (typeof value !== "object" || value === null || !(key in value)) {
		return undefined;
	}
	const prop = Reflect.get(value, key);
	return typeof prop === "string" ? prop : undefined;
};

const getBooleanProp = (value: unknown, key: string): boolean => {
	if (typeof value !== "object" || value === null || !(key in value)) {
		return false;
	}
	return Reflect.get(value, key) === true;
};

export const getErrorCode = (error: unknown): string | undefined =>
	getStringProp(error, "code");

export const isProcessTimeoutError = (error: unknown): boolean =>
	getBooleanProp(error, "killed") || getErrorCode(error) === "ETIMEDOUT";

export const getProcessStderr = (error: unknown): string | undefined =>
	getStringProp(error, "stderr");

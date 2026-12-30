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

const getExitCode = (error: unknown): number | undefined => {
	if (typeof error !== "object" || error === null || !("code" in error)) {
		return undefined;
	}
	const code = Reflect.get(error, "code");
	return typeof code === "number" ? code : undefined;
};

/** Format a subprocess non-zero exit as a single concise line without leaking raw execFile commands (D8). */
export const formatSubprocessFailure = (
	error: unknown,
	toolName: string,
): string => {
	const stderr = getProcessStderr(error)
		?.replace(/\s*\r?\n+\s*/g, " ")
		.trim();
	if (stderr) return stderr;
	const exitCode = getExitCode(error);
	if (exitCode !== undefined) {
		return `${toolName} exited with code ${exitCode}`;
	}
	return `${toolName} failed`;
};

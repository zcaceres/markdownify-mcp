import path from "node:path";
import { parseIntEnv } from "../shared/limits.js";
import {
	checkFileAccess,
	isAbsoluteOrHomePath,
	validateReadableFile,
} from "../shared/local-access.js";
import { formatMarkitdownError } from "../shared/markitdown.js";
import { err, ok, type Result } from "../shared/types.js";
import {
	DEFAULT_LOCAL_MARKITDOWN_TIMEOUT_MS,
	LOCAL_FILE_TOOLS,
	type LocalFileConversionLimits,
	type LocalFileConversionOptions,
	type LocalFileConversionRequest,
	LocalFilePath,
	type LocalFileTool,
	type MarkdownResult,
} from "./nouns.js";
import type { LocalFileConversionPorts } from "./ports.js";
import { markdownResult } from "./queries.js";

export {
	checkFileAccess,
	EMPTY_ALLOWED_PATHS_MESSAGE,
	HTTP_LOCAL_FILES_DISABLED_MESSAGE,
	isAbsoluteOrHomePath,
	resolveFileAccessPolicy,
	validateReadableFile,
} from "../shared/local-access.js";
export { formatMarkitdownError } from "../shared/markitdown.js";

const isLocalFileTool = (value: string): value is LocalFileTool =>
	(LOCAL_FILE_TOOLS as readonly string[]).includes(value);

export const parseLocalFileLimits = (
	env: Readonly<Record<string, string | undefined>>,
): Result<LocalFileConversionLimits, string> => {
	const markitdownTimeoutMs = parseIntEnv(
		env,
		"MD_MARKITDOWN_TIMEOUT_MS",
		DEFAULT_LOCAL_MARKITDOWN_TIMEOUT_MS,
		1,
	);
	if (!markitdownTimeoutMs.ok) return markitdownTimeoutMs;
	return ok({ markitdownTimeoutMs: markitdownTimeoutMs.value });
};

export const validateLocalFileRequest = (
	tool: string,
	filePath: unknown,
): Result<LocalFileConversionRequest, string> => {
	if (!isLocalFileTool(tool)) {
		return err(`Unknown local file tool "${tool}"`);
	}
	if (typeof filePath !== "string" || filePath.trim() === "") {
		return err("File path is required for this tool");
	}
	const trimmed = filePath.trim();
	if (!isAbsoluteOrHomePath(trimmed)) {
		return err(
			`File path "${trimmed}" must be an absolute path or start with ~/`,
		);
	}
	return ok({ tool, filePath: LocalFilePath(trimmed) });
};

export const convertLocalFile = async (
	request: LocalFileConversionRequest,
	ports: LocalFileConversionPorts,
	options: LocalFileConversionOptions = {},
): Promise<Result<MarkdownResult, string>> => {
	const timeoutMs =
		options.markitdownTimeoutMs ?? DEFAULT_LOCAL_MARKITDOWN_TIMEOUT_MS;
	const accessPolicy = options.accessPolicy ?? { kind: "unrestricted" };
	const delimiter = options.pathDelimiter ?? path.delimiter;
	const expandedPath = path.resolve(ports.expandHome(request.filePath));

	// Enforce Allowed Paths and HTTP fail-closed policy before existence/stat checks (D6, I2).
	const access = await checkFileAccess(
		request.filePath,
		expandedPath,
		accessPolicy,
		ports.resolveRealpath,
		delimiter,
	);
	if (!access.ok) {
		return access;
	}

	const targetPath = access.value;
	const stat = await ports.statFile(targetPath);
	const verified = validateReadableFile(targetPath, stat);
	if (!verified.ok) {
		return verified;
	}

	const converted = await ports.convertWithMarkitdown(targetPath, timeoutMs);
	if (!converted.ok) {
		return err(formatMarkitdownError(converted.error));
	}

	return ok(markdownResult(converted.value));
};

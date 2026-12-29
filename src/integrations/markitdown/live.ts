import { execFile } from "node:child_process";
import { promisify } from "node:util";
import {
	getErrorCode,
	getProcessStderr,
	isProcessTimeoutError,
	MARKITDOWN_MAX_BUFFER_BYTES,
} from "../../shared/process.js";
import { resolveMarkitdownPath } from "../../shared/runtime.js";
import { err, ok, type Result } from "../../shared/types.js";
import type {
	ConvertWithMarkitdown,
	MarkitdownError,
} from "../../web-conversion/ports.js";

const execFileAsync = promisify(execFile);

export type LiveMarkitdown = {
	readonly convert: ConvertWithMarkitdown;
	readonly lastInput: () => string | undefined;
};

export const createLiveMarkitdown = (projectRoot: string): LiveMarkitdown => {
	let recordedInput: string | undefined;

	return {
		lastInput: () => recordedInput,
		convert: async (
			inputPath: string,
			timeoutMs: number,
		): Promise<Result<string, MarkitdownError>> => {
			recordedInput = inputPath;
			const markitdownPath = resolveMarkitdownPath(projectRoot);
			try {
				const { stdout } = await execFileAsync(markitdownPath, [inputPath], {
					maxBuffer: MARKITDOWN_MAX_BUFFER_BYTES,
					timeout: timeoutMs,
					env: { ...process.env, PYTHONUTF8: "1" },
				});
				return ok(stdout);
			} catch (error: unknown) {
				if (getErrorCode(error) === "ENOENT") {
					return err({ kind: "missing" });
				}
				if (isProcessTimeoutError(error)) {
					return err({ kind: "timeout", timeoutMs });
				}
				const stderr = getProcessStderr(error)?.trim();
				const reason =
					stderr ||
					(error instanceof Error ? error.message : "Unknown markitdown error");
				return err({ kind: "failed", reason });
			}
		},
	};
};

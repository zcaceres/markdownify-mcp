import { execFile } from "node:child_process";
import { promisify } from "node:util";
import type {
	RepomixError,
	RepomixOutput,
	RunRepomix,
} from "../../git-repo-conversion/ports.js";
import { withPinnedGitProxy } from "../../shared/pinned-proxy.js";
import {
	getErrorCode,
	getProcessStderr,
	isProcessTimeoutError,
	REPOMIX_MAX_BUFFER_BYTES,
} from "../../shared/process.js";
import { resolveRepomixPath } from "../../shared/runtime.js";
import { err, ok, type Result } from "../../shared/types.js";

const execFileAsync = promisify(execFile);

export type LiveRepomix = {
	readonly run: RunRepomix;
	readonly lastArgs: () => readonly string[] | undefined;
};

export const createLiveRepomix = (projectRoot: string): LiveRepomix => {
	let recordedArgs: readonly string[] | undefined;

	return {
		lastArgs: () => recordedArgs,
		run: async (
			args: readonly string[],
			timeoutMs: number,
		): Promise<Result<RepomixOutput, RepomixError>> => {
			recordedArgs = [...args];
			const repomixPath = resolveRepomixPath(projectRoot);
			try {
				const { stdout, stderr } = await withPinnedGitProxy((proxyEnv) =>
					execFileAsync(repomixPath, [...args], {
						maxBuffer: REPOMIX_MAX_BUFFER_BYTES,
						timeout: timeoutMs,
						env: { ...process.env, ...proxyEnv },
					}),
				);
				return ok({ stdout, stderr });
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
					(error instanceof Error ? error.message : "Unknown repomix error");
				return err({ kind: "failed", reason });
			}
		},
	};
};

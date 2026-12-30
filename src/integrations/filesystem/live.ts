import { randomUUID } from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import type { FileStat } from "../../local-file-conversion/nouns.js";
import type {
	ExpandHome,
	ResolveRealpath,
	StatFile,
} from "../../local-file-conversion/ports.js";
import type { ReadTextFile } from "../../markdown-retrieval/ports.js";
import { getErrorCode } from "../../shared/process.js";
import {
	expandHome as expandOsHome,
	realpathOrAncestor,
} from "../../shared/runtime.js";
import { err, ok, type Result } from "../../shared/types.js";
import type { TemporaryFile } from "../../web-conversion/nouns.js";
import type {
	CleanupTempFile,
	StageTempFile,
} from "../../web-conversion/ports.js";

export type LiveFilesystem = {
	readonly stageTempFile: StageTempFile;
	readonly cleanupTempFile: CleanupTempFile;
	readonly activeTempDirCount: () => number;
	readonly stagedCount: () => number;
	readonly expandHome: ExpandHome;
	readonly resolveRealpath: ResolveRealpath;
	readonly statFile: StatFile;
	readonly readTextFile: ReadTextFile;
};

export const statRealLocalFile = (resolvedPath: string): FileStat => {
	let stats: fs.Stats;
	try {
		stats = fs.statSync(resolvedPath);
	} catch (error: unknown) {
		const code = getErrorCode(error);
		if (code === "EACCES" || code === "EPERM") {
			return { kind: "unreadable" };
		}
		return { kind: "missing" };
	}
	if (stats.isDirectory()) {
		return { kind: "directory" };
	}
	if (!stats.isFile()) {
		return { kind: "not-a-file" };
	}
	try {
		fs.accessSync(resolvedPath, fs.constants.R_OK);
	} catch {
		return { kind: "unreadable" };
	}
	return { kind: "file" };
};

/** Stage a Temporary File inside a private random temp directory (I4). */
export const stageRealTempFile = (
	content: string | Uint8Array,
	extension: string,
): TemporaryFile => {
	const cleanupDir = fs.mkdtempSync(path.join(os.tmpdir(), "markdownify-"));
	const filePath = path.join(
		cleanupDir,
		`markdown_output_${randomUUID()}.${extension}`,
	);
	try {
		fs.writeFileSync(filePath, content, { flag: "wx" });
	} catch (error) {
		fs.rmSync(cleanupDir, { recursive: true, force: true });
		throw error;
	}
	return { path: filePath, cleanupDir };
};

/** Remove a staged Temporary File and its private temp directory (I4). */
export const cleanupRealTempFile = (tempFile: TemporaryFile): void => {
	fs.rmSync(tempFile.cleanupDir, { recursive: true, force: true });
};

export const createLiveFilesystem = (): LiveFilesystem => {
	const activeDirs = new Set<string>();
	let totalStaged = 0;

	return {
		stageTempFile: async (
			content: Uint8Array,
			extension: string,
		): Promise<Result<TemporaryFile, string>> => {
			try {
				const tempFile = stageRealTempFile(content, extension);
				activeDirs.add(tempFile.cleanupDir);
				totalStaged++;
				return ok(tempFile);
			} catch (error: unknown) {
				const message =
					error instanceof Error ? error.message : "Unknown filesystem error";
				return err(message);
			}
		},
		cleanupTempFile: async (tempFile: TemporaryFile): Promise<void> => {
			cleanupRealTempFile(tempFile);
			activeDirs.delete(tempFile.cleanupDir);
		},
		activeTempDirCount: () => activeDirs.size,
		stagedCount: () => totalStaged,
		expandHome: expandOsHome,
		resolveRealpath: async (resolvedPath: string): Promise<string> =>
			realpathOrAncestor(resolvedPath),
		statFile: async (resolvedPath: string): Promise<FileStat> =>
			statRealLocalFile(resolvedPath),
		readTextFile: async (
			resolvedPath: string,
		): Promise<Result<string, string>> => {
			try {
				const text = await fs.promises.readFile(resolvedPath, "utf-8");
				return ok(text);
			} catch (error: unknown) {
				const message =
					error instanceof Error ? error.message : "Unknown filesystem error";
				return err(message);
			}
		},
	};
};

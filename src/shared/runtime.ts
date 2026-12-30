import fs from "node:fs";
import os from "node:os";
import path from "node:path";

export function expandHome(filepath: string): string {
	if (
		filepath === "~" ||
		filepath.startsWith("~/") ||
		filepath.startsWith("~\\")
	) {
		return path.join(os.homedir(), filepath.slice(2));
	}
	return filepath;
}

export function resolveMarkitdownPath(projectRoot: string): string {
	if (process.env.MARKITDOWN_PATH) return process.env.MARKITDOWN_PATH;
	const isWin = process.platform === "win32";
	const venvBin = path.join(
		projectRoot,
		".venv",
		isWin ? "Scripts" : "bin",
		`markitdown${isWin ? ".exe" : ""}`,
	);
	if (fs.existsSync(venvBin)) return venvBin;
	return "markitdown";
}

export function resolveRepomixPath(
	projectRoot: string,
	platform: NodeJS.Platform = process.platform,
): string {
	if (process.env.REPOMIX_PATH) return process.env.REPOMIX_PATH;
	const binName = platform === "win32" ? "repomix.cmd" : "repomix";
	const local = path.join(projectRoot, "node_modules", ".bin", binName);
	if (fs.existsSync(local)) return local;
	return "repomix";
}

export function realpathOrAncestor(p: string, depth = 0): string {
	if (depth > 40) return path.resolve(p);
	let current = path.resolve(p);
	const suffix: string[] = [];
	while (true) {
		try {
			const realCurrent = fs.realpathSync.native(current);
			return suffix.length === 0
				? realCurrent
				: path.join(realCurrent, ...suffix.slice().reverse());
		} catch {
			try {
				if (fs.lstatSync(current).isSymbolicLink()) {
					const resolvedTarget = path.resolve(
						path.dirname(current),
						fs.readlinkSync(current),
					);
					const next =
						suffix.length === 0
							? resolvedTarget
							: path.join(resolvedTarget, ...suffix.slice().reverse());
					return realpathOrAncestor(next, depth + 1);
				}
			} catch {
				// Not a symlink (missing or inaccessible); walk up to parent.
			}
			const parent = path.dirname(current);
			if (parent === current) return path.resolve(p);
			suffix.push(path.basename(current));
			current = parent;
		}
	}
}

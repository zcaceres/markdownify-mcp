import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { getProcessStderr } from "../src/shared/process.ts";

const execFileAsync = promisify(execFile);

export const DEFAULT_DOCKER_IMAGE = "markdownify-mcp:harness";

export const resolveDockerImage = (
	env: Readonly<Record<string, string | undefined>> = process.env,
): string => env.IMAGE?.trim() || DEFAULT_DOCKER_IMAGE;

export const buildDockerImage = async (
	image: string,
	projectRoot: string,
): Promise<void> => {
	try {
		await execFileAsync("docker", ["build", "-t", image, projectRoot], {
			maxBuffer: 20 * 1024 * 1024,
		});
	} catch (error) {
		const detail =
			getProcessStderr(error)?.trim() ||
			(error instanceof Error ? error.message : String(error));
		throw new Error(`Docker build failed: ${detail}`);
	}
};

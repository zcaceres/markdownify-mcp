import {
	createDomainRuntime,
	type LiveFileAccessOptions,
} from "../../src/live-runtime.ts";
import type { Result } from "../../src/shared/types.ts";
import type { World } from "../world.ts";

export type WorldFileAccessOptions = {
	readonly transport?: "stdio" | "http";
};

const worldFileAccessOptions = (
	world: World,
	options: WorldFileAccessOptions,
): LiveFileAccessOptions => ({
	env: world.env,
	...(options.transport !== undefined ? { transport: options.transport } : {}),
	...(world.mode === "mock" ? { pathDelimiter: ":" } : {}),
});

export const executeWorldWebConversion = (
	world: World,
	tool: string,
	url: unknown,
): Promise<Result<{ readonly text: string }, string>> =>
	createDomainRuntime(world).convertWeb(tool, url, world.env);

export const executeWorldLocalFileConversion = (
	world: World,
	tool: string,
	filePath: unknown,
	options: WorldFileAccessOptions = {},
): Promise<Result<{ readonly text: string }, string>> =>
	createDomainRuntime(world).convertLocalFile(
		tool,
		filePath,
		worldFileAccessOptions(world, options),
	);

export const executeWorldGitRepoConversion = (
	world: World,
	repoUrl: unknown,
	branch: string | undefined,
	compress: boolean,
): Promise<Result<{ readonly text: string }, string>> =>
	createDomainRuntime(world).convertGitRepo(
		repoUrl,
		branch,
		compress,
		world.env,
	);

export const executeWorldMarkdownRetrieval = (
	world: World,
	filePath: unknown,
	options: WorldFileAccessOptions = {},
): Promise<Result<{ readonly path: string; readonly text: string }, string>> =>
	createDomainRuntime(world).retrieveMarkdown(
		filePath,
		worldFileAccessOptions(world, options),
	);

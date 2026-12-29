import type { ChildProcess } from "node:child_process";
import { basename, delimiter, dirname } from "node:path";
import type { Client } from "@modelcontextprotocol/client";
import type {
	CaseExecutionOutput,
	CaseOutcome,
	E2eMcpTool,
	FormFactor,
} from "../../src/e2e-verification/nouns.ts";
import { expandHome, realpathOrAncestor } from "../../src/shared/runtime.ts";
import type { Toolset } from "../../src/shared/types.ts";
import { buildDockerImage } from "../docker-utils.ts";

export type ProvisionContext = {
	readonly projectRoot: string;
	readonly sampleDir: string;
	readonly dockerImage: string;
	readonly toolset: Toolset;
	readonly adHocFilePath?: string;
	readonly noBuild: boolean;
	readonly reuseVenv: boolean;
	readonly builtDockerImages: Set<string>;
};

export type ActiveMcpFormFactor = {
	readonly kind: "mcp";
	readonly formFactor: Exclude<FormFactor, "cli">;
	readonly sampleDirPath: string;
	readonly adHocTargetPath?: string;
	readonly client: Client;
	readonly runHttpGuardChecks?: () => Promise<CaseOutcome[]>;
	readonly close: () => Promise<void>;
};

export type ActiveCliFormFactor = {
	readonly kind: "cli";
	readonly formFactor: "cli";
	readonly sampleDirPath: string;
	readonly adHocTargetPath?: string;
	readonly runCliContractChecks: () => Promise<CaseOutcome[]>;
	readonly runCliCase: (
		tool: E2eMcpTool,
		args: Readonly<Record<string, string | boolean>>,
		timeoutMs: number,
	) => Promise<CaseExecutionOutput>;
	readonly close: () => Promise<void>;
};

export type ActiveFormFactor = ActiveMcpFormFactor | ActiveCliFormFactor;

export type ResolvedAdHocFile = {
	readonly resolvedPath: string;
	readonly dir: string;
	readonly name: string;
};

export const resolveAdHocFile = (
	adHocFilePath?: string,
): ResolvedAdHocFile | undefined => {
	if (!adHocFilePath) return undefined;
	const resolvedPath = realpathOrAncestor(expandHome(adHocFilePath));
	return {
		resolvedPath,
		dir: dirname(resolvedPath),
		name: basename(resolvedPath),
	};
};

export const buildLocalAllowedPaths = (
	sampleDir: string,
	extraDir?: string,
): string =>
	extraDir && extraDir !== sampleDir
		? [sampleDir, extraDir].join(delimiter)
		: sampleDir;

export const dockerAdHocMountConfig = (
	adHoc?: ResolvedAdHocFile,
): {
	readonly mountArgs: readonly string[];
	readonly allowedPaths: string;
	readonly targetPath?: string;
} => ({
	mountArgs: adHoc ? ["-v", `${adHoc.dir}:/adhoc:ro`] : [],
	allowedPaths: adHoc ? "/data:/adhoc" : "/data",
	...(adHoc ? { targetPath: `/adhoc/${adHoc.name}` } : {}),
});

export const ensureDockerBuilt = async (
	ctx: ProvisionContext,
): Promise<void> => {
	if (ctx.noBuild || ctx.builtDockerImages.has(ctx.dockerImage)) {
		return;
	}
	await buildDockerImage(ctx.dockerImage, ctx.projectRoot);
	ctx.builtDockerImages.add(ctx.dockerImage);
};

export const killChildCleanly = async (child: ChildProcess): Promise<void> => {
	if (child.exitCode !== null || child.killed) return;
	await new Promise<void>((resolve) => {
		const timer = setTimeout(() => {
			child.kill("SIGKILL");
			resolve();
		}, 3000);
		child.once("exit", () => {
			clearTimeout(timer);
			resolve();
		});
		child.kill("SIGTERM");
	});
};

const AMBIENT_MCP_ENV_DEFAULTS: Record<string, undefined> = {
	MCP_TRANSPORT: undefined,
	MCP_HOST: undefined,
	MCP_PORT: undefined,
	MCP_ALLOWED_HOSTS: undefined,
	MCP_ALLOWED_ORIGINS: undefined,
	MCP_ALLOW_UNRESTRICTED_PATHS: undefined,
	MCP_TOOLSET: undefined,
};

export const envRecord = (
	overrides: Record<string, string | undefined>,
	baseEnv: NodeJS.ProcessEnv = process.env,
): Record<string, string> => {
	const out: Record<string, string> = {};
	for (const [k, v] of Object.entries({
		...baseEnv,
		...AMBIENT_MCP_ENV_DEFAULTS,
		...overrides,
	})) {
		if (v !== undefined) out[k] = v;
	}
	return out;
};

import { execFile } from "node:child_process";
import { access, mkdtemp, readdir, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { promisify } from "node:util";
import { Client } from "@modelcontextprotocol/client";
import { StdioClientTransport } from "@modelcontextprotocol/client/stdio";
import { resolveMarkitdownPath } from "../../src/shared/runtime.ts";
import {
	type ActiveMcpFormFactor,
	dockerAdHocMountConfig,
	ensureDockerBuilt,
	envRecord,
	type ProvisionContext,
	type ResolvedAdHocFile,
} from "./driver-shared.ts";

const execFileAsync = promisify(execFile);

type StdioFormFactorOptions = {
	readonly formFactor:
		| "node-stdio"
		| "bun-stdio"
		| "docker-stdio"
		| "npm-package";
	readonly command: string;
	readonly args: string[];
	readonly env: Record<string, string>;
	readonly sampleDirPath: string;
	readonly adHocTargetPath?: string;
	readonly extraClose?: () => Promise<void>;
};

const connectStdioFormFactor = async (
	options: StdioFormFactorOptions,
): Promise<ActiveMcpFormFactor> => {
	const transport = new StdioClientTransport({
		command: options.command,
		args: options.args,
		env: options.env,
		stderr: "pipe",
	});
	const client = new Client({
		name: `markdownify-e2e-${options.formFactor}`,
		version: "0.0.1",
	});
	try {
		await client.connect(transport);
	} catch (error) {
		await client.close().catch(() => {});
		if (options.extraClose) await options.extraClose().catch(() => {});
		throw error;
	}
	return {
		kind: "mcp",
		formFactor: options.formFactor,
		sampleDirPath: options.sampleDirPath,
		...(options.adHocTargetPath !== undefined
			? { adHocTargetPath: options.adHocTargetPath }
			: {}),
		client,
		close: async () => {
			await client.close().catch(() => {});
			if (options.extraClose) await options.extraClose().catch(() => {});
		},
	};
};

export const provisionNodeOrBunStdio = async (
	formFactor: "node-stdio" | "bun-stdio",
	ctx: ProvisionContext,
	distEntry: string,
	localAllowedPaths: string,
	adHoc?: ResolvedAdHocFile,
): Promise<ActiveMcpFormFactor> => {
	await access(distEntry);
	return connectStdioFormFactor({
		formFactor,
		command: formFactor === "node-stdio" ? "node" : "bun",
		args: [distEntry, `--toolset=${ctx.toolset}`],
		env: envRecord({ MD_ALLOWED_PATHS: localAllowedPaths }),
		sampleDirPath: ctx.sampleDir,
		...(adHoc ? { adHocTargetPath: adHoc.resolvedPath } : {}),
	});
};

export const provisionDockerStdio = async (
	ctx: ProvisionContext,
	adHoc?: ResolvedAdHocFile,
): Promise<ActiveMcpFormFactor> => {
	await ensureDockerBuilt(ctx);
	const mount = dockerAdHocMountConfig(adHoc);
	return connectStdioFormFactor({
		formFactor: "docker-stdio",
		command: "docker",
		args: [
			"run",
			"--rm",
			"-i",
			"-v",
			`${ctx.sampleDir}:/data:ro`,
			...mount.mountArgs,
			"-e",
			`MD_ALLOWED_PATHS=${mount.allowedPaths}`,
			"-e",
			`MCP_TOOLSET=${ctx.toolset}`,
			ctx.dockerImage,
		],
		env: envRecord({}),
		sampleDirPath: "/data",
		...(mount.targetPath ? { adHocTargetPath: mount.targetPath } : {}),
	});
};

// npm-package Form Factor (D37): pack tarball, install into fresh temp dir, invoke bin over stdio
export const provisionNpmPackage = async (
	ctx: ProvisionContext,
	distEntry: string,
	localAllowedPaths: string,
	adHoc?: ResolvedAdHocFile,
): Promise<ActiveMcpFormFactor> => {
	await access(distEntry);
	const tempDir = await mkdtemp(join(tmpdir(), "markdownify-npm-e2e-"));
	try {
		await execFileAsync("npm", ["pack", "--pack-destination", tempDir], {
			cwd: ctx.projectRoot,
			maxBuffer: 20 * 1024 * 1024,
		});
		const entries = await readdir(tempDir);
		const tarball = entries.find((f) => f.endsWith(".tgz"));
		if (!tarball) {
			throw new Error("npm pack did not produce a .tgz tarball");
		}
		const tarballPath = join(tempDir, tarball);
		const installArgs = [
			"install",
			"--no-audit",
			"--no-fund",
			...(ctx.reuseVenv ? ["--ignore-scripts"] : []),
			tarballPath,
		];
		await execFileAsync("npm", installArgs, {
			cwd: tempDir,
			maxBuffer: 20 * 1024 * 1024,
		});
		const binName =
			process.platform === "win32"
				? "mcp-markdownify-server.cmd"
				: "mcp-markdownify-server";
		const binPath = join(tempDir, "node_modules", ".bin", binName);
		await access(binPath);
		const cliBinName =
			process.platform === "win32" ? "mcp-markdownify.cmd" : "mcp-markdownify";
		await access(join(tempDir, "node_modules", ".bin", cliBinName));

		const extraEnv: Record<string, string | undefined> = {
			MD_ALLOWED_PATHS: localAllowedPaths,
			MCP_TOOLSET: ctx.toolset,
			...(ctx.reuseVenv
				? { MARKITDOWN_PATH: resolveMarkitdownPath(ctx.projectRoot) }
				: {}),
		};

		return await connectStdioFormFactor({
			formFactor: "npm-package",
			command: binPath,
			args: [],
			env: envRecord(extraEnv),
			sampleDirPath: ctx.sampleDir,
			...(adHoc ? { adHocTargetPath: adHoc.resolvedPath } : {}),
			extraClose: async () => {
				await rm(tempDir, { recursive: true, force: true }).catch(() => {});
			},
		});
	} catch (error) {
		await rm(tempDir, { recursive: true, force: true }).catch(() => {});
		throw error;
	}
};

import { describe, expect, test } from "bun:test";
import {
	mkdirSync,
	mkdtempSync,
	realpathSync,
	rmSync,
	symlinkSync,
	writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { basename, dirname, join, resolve } from "node:path";
import {
	envRecord,
	type ProvisionContext,
	provisionFormFactor,
	resolveAdHocFile,
} from "./drivers.ts";

describe("resolveAdHocFile (VF-11, D37, I2)", () => {
	test("resolves cross-directory symlinks to their real target directory and basename", () => {
		const root = mkdtempSync(join(tmpdir(), "markdownify-adhoc-test-"));
		try {
			const targetDir = join(root, "real-docs");
			const linkDir = join(root, "links");
			const targetFile = join(targetDir, "notes.md");
			const linkFile = join(linkDir, "alias.md");

			mkdirSync(targetDir, { recursive: true });
			mkdirSync(linkDir, { recursive: true });
			writeFileSync(targetFile, "# Notes\n");
			symlinkSync(targetFile, linkFile);

			const resolved = resolveAdHocFile(linkFile);
			const expectedReal = realpathSync.native(targetFile);
			expect(resolved).toEqual({
				resolvedPath: expectedReal,
				dir: dirname(expectedReal),
				name: basename(expectedReal),
			});
		} finally {
			rmSync(root, { recursive: true, force: true });
		}
	});

	test("returns undefined when adHocFilePath is omitted and does not throw for missing paths", () => {
		expect(resolveAdHocFile(undefined)).toBeUndefined();
		const missing = resolveAdHocFile(
			"/tmp/markdownify-nonexistent-file-check.pdf",
		);
		expect(missing?.name).toBe("markdownify-nonexistent-file-check.pdf");
	});
});

describe("envRecord ambient MCP_* isolation (VF-4, VF-8, VF-10, D33, D37, I5)", () => {
	test("strips ambient MCP_* config variables unless explicitly overridden", () => {
		const env = envRecord(
			{
				MD_ALLOWED_PATHS: "/data",
				MCP_TOOLSET: "compact",
			},
			{
				PATH: "/usr/bin",
				MCP_TRANSPORT: "http",
				MCP_HOST: "0.0.0.0",
				MCP_PORT: "9999",
				MCP_ALLOWED_HOSTS: "evil.example",
				MCP_ALLOWED_ORIGINS: "https://evil.example",
				MCP_ALLOW_UNRESTRICTED_PATHS: "true",
				MCP_TOOLSET: "classic",
			},
		);

		expect(env.PATH).toBe("/usr/bin");
		expect(env.MD_ALLOWED_PATHS).toBe("/data");
		expect(env.MCP_TOOLSET).toBe("compact");
		expect(env.MCP_TRANSPORT).toBeUndefined();
		expect(env.MCP_HOST).toBeUndefined();
		expect(env.MCP_PORT).toBeUndefined();
		expect(env.MCP_ALLOWED_HOSTS).toBeUndefined();
		expect(env.MCP_ALLOWED_ORIGINS).toBeUndefined();
		expect(env.MCP_ALLOW_UNRESTRICTED_PATHS).toBeUndefined();
	});

	test("bun-stdio and node-stdio ignore ambient MCP_TRANSPORT, MCP_PORT, and MCP_HOST", async () => {
		const projectRoot = resolve(import.meta.dir, "..", "..");
		const ctx: ProvisionContext = {
			projectRoot,
			sampleDir: join(projectRoot, "src", "sample-data"),
			dockerImage: "markdownify-mcp:e2e-test",
			toolset: "compact",
			noBuild: true,
			reuseVenv: true,
			builtDockerImages: new Set(),
		};
		const saved = {
			MCP_TRANSPORT: process.env.MCP_TRANSPORT,
			MCP_PORT: process.env.MCP_PORT,
			MCP_HOST: process.env.MCP_HOST,
		};
		process.env.MCP_TRANSPORT = "invalid";
		process.env.MCP_PORT = "not-a-port";
		process.env.MCP_HOST = "   ";

		try {
			for (const formFactor of ["bun-stdio", "node-stdio"] as const) {
				const active = await provisionFormFactor(formFactor, ctx);
				try {
					expect(active.kind).toBe("mcp");
					if (active.kind !== "mcp") {
						throw new Error(`Expected MCP Form Factor, got ${active.kind}`);
					}
					const { tools } = await active.client.listTools();
					expect(tools).toHaveLength(4);
				} finally {
					await active.close();
				}
			}
		} finally {
			for (const [key, value] of Object.entries(saved)) {
				if (value === undefined) delete process.env[key];
				else process.env[key] = value;
			}
		}
	});
});

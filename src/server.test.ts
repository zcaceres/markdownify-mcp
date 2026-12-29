import { describe, expect, test } from "bun:test";
import { realpathSync } from "node:fs";
import { resolve } from "node:path";
import { Client, InMemoryTransport } from "@modelcontextprotocol/client";
import { createMcpHandler } from "@modelcontextprotocol/server";
import {
	CLASSIC_OPEN_WORLD_BY_TOOL,
	COMPACT_OPEN_WORLD_BY_TOOL,
	toolContractAudit,
} from "./mcp-contract/queries.js";
import { createServer } from "./server.js";

describe("MCP server boundary (WU-1, D8)", () => {
	async function withClient<T>(
		run: (client: Client) => Promise<T>,
		serverOptions?: Parameters<typeof createServer>[0],
	): Promise<T> {
		const [clientTransport, serverTransport] =
			InMemoryTransport.createLinkedPair();
		const server = createServer(serverOptions);
		const client = new Client({ name: "test-client", version: "0.0.1" });
		await server.connect(serverTransport);
		await client.connect(clientTransport);
		try {
			return await run(client);
		} finally {
			await client.close();
			await server.close();
		}
	}

	function firstText(res: Awaited<ReturnType<Client["callTool"]>>): string {
		const content = res.content as Array<{ type: string; text?: string }>;
		return content[0]?.text ?? "";
	}

	test("exposes 4 compact tools by default (and all 11 classic tools when opted in) and returns concise isError: true for unknown tools (SC-3, D8, D51)", async () => {
		await withClient(async (client) => {
			const listed = await client.listTools();
			expect(listed.tools.map((tool) => tool.name).sort()).toEqual([
				"convert-git-repo",
				"convert-local-file",
				"convert-web-url",
				"get-markdown-file",
			]);

			const unknown = await client.callTool({
				name: "does-not-exist",
				arguments: {},
			});
			expect(unknown.isError).toBe(true);
			const text = firstText(unknown);
			expect(text).toBe("Error: Tool not found");
			expect(text).not.toContain("\n");
		});

		await withClient(
			async (client) => {
				const listed = await client.listTools();
				expect(listed.tools.map((tool) => tool.name).sort()).toEqual([
					"audio-to-markdown",
					"bing-search-to-markdown",
					"docx-to-markdown",
					"get-markdown-file",
					"git-repo-to-markdown",
					"image-to-markdown",
					"pdf-to-markdown",
					"pptx-to-markdown",
					"webpage-to-markdown",
					"xlsx-to-markdown",
					"youtube-to-markdown",
				]);
			},
			{ toolset: "classic" },
		);
	});

	test("rejects unrecognized tools/list pagination cursor with JSON-RPC -32602 (SC-3, D51)", async () => {
		await withClient(async (client) => {
			let caught: unknown;
			try {
				await client.listTools({ cursor: "unknown-cursor" });
			} catch (error) {
				caught = error;
			}
			expect(caught).toBeDefined();
			expect((caught as { code?: number }).code).toBe(-32602);
		});
	});

	test("returns concise single-line isError: true when tool arguments fail schema validation or include unknown keys (MC-5, D8, D52)", async () => {
		await withClient(async (client) => {
			const res = await client.callTool({
				name: "convert-web-url",
				arguments: { url: 12345 as unknown as string },
			});
			expect(res.isError).toBe(true);
			const text = firstText(res);
			expect(text).toContain("Error: Invalid arguments: url:");
			expect(text).not.toContain("\n");

			const typo = await client.callTool({
				name: "convert-local-file",
				arguments: { file_path: "/data/report.pdf" },
			});
			expect(typo.isError).toBe(true);
			expect(firstText(typo)).toBe(
				'Error: Invalid arguments: Unrecognized key: "file_path"',
			);

			const crossTool = await client.callTool({
				name: "convert-web-url",
				arguments: { url: "https://example.com", branch: "main" },
			});
			expect(crossTool.isError).toBe(true);
			expect(firstText(crossTool)).toBe(
				'Error: Invalid arguments: Unrecognized key: "branch"',
			);
		});
	});

	test("exposes enriched server info, instructions, complete ToolAnnotations, titles, descriptions, and Gemini-safe schemas (MC-1..MC-4, D47, D48, D52)", async () => {
		await withClient(async (client) => {
			const serverInfo = client.getServerVersion();
			expect(serverInfo?.name).toBe("mcp-markdownify-server");
			expect(serverInfo?.title).toBe("Markdownify MCP");
			expect(serverInfo?.version).toBe("2.0.0");
			expect(serverInfo?.description?.length ?? 0).toBeGreaterThan(20);
			expect(serverInfo?.websiteUrl).toBe("https://markdownify.zach.dev");

			const instructions = client.getInstructions();
			expect(instructions).toBeDefined();
			expect(instructions).toContain("convert-web-url");
			expect(instructions).toContain("MD_ALLOWED_PATHS");

			const listed = await client.listTools();
			const audit = toolContractAudit(listed.tools, COMPACT_OPEN_WORLD_BY_TOOL);
			expect(audit.issues).toEqual([]);
			expect(audit.ok).toBe(true);
		});

		await withClient(
			async (client) => {
				expect(client.getInstructions()).toContain("webpage-to-markdown");
				const listed = await client.listTools();
				const audit = toolContractAudit(
					listed.tools,
					CLASSIC_OPEN_WORLD_BY_TOOL,
				);
				expect(audit.issues).toEqual([]);
				expect(audit.ok).toBe(true);
			},
			{ toolset: "classic" },
		);
	});

	test("advertises 1-hour public cacheHints on 2026-07-28 server/discover and tools/list wire responses (MC-2, D48)", async () => {
		const handler = createMcpHandler(() => createServer());
		const envelopeMeta = {
			"io.modelcontextprotocol/protocolVersion": "2026-07-28",
			"io.modelcontextprotocol/clientInfo": {
				name: "wire-probe",
				version: "0.0.1",
			},
			"io.modelcontextprotocol/clientCapabilities": {},
		};
		try {
			for (const method of ["server/discover", "tools/list"]) {
				const res = await handler.fetch(
					new Request("http://127.0.0.1/mcp", {
						method: "POST",
						headers: {
							"Content-Type": "application/json",
							Accept: "application/json, text/event-stream",
							"MCP-Protocol-Version": "2026-07-28",
							"Mcp-Method": method,
						},
						body: JSON.stringify({
							jsonrpc: "2.0",
							id: 1,
							method,
							params: { _meta: envelopeMeta },
						}),
					}),
				);
				expect(res.status).toBe(200);
				const json = (await res.json()) as {
					result?: { ttlMs?: number; cacheScope?: string };
				};
				expect(json.result?.ttlMs).toBe(3_600_000);
				expect(json.result?.cacheScope).toBe("public");
			}
		} finally {
			await handler.close();
		}
	});

	test("returns typed structuredContent alongside content text on get-markdown-file and omits structuredContent on errors (MC-6, D8, D49)", async () => {
		const sampleMd = resolve(import.meta.dir, "sample-data", "test.md");
		const expectedRealPath = realpathSync(sampleMd);
		await withClient(async (client) => {
			const res = await client.callTool({
				name: "get-markdown-file",
				arguments: { filepath: sampleMd },
			});
			expect(res.isError).toBe(false);
			const content = res.content as Array<{ type: string; text?: string }>;
			expect(content[0]?.text).toBe(`Output file: ${expectedRealPath}`);
			expect(content[1]?.text).toContain("# Test Markdown Sample");
			expect(res.structuredContent).toEqual({
				path: expectedRealPath,
				markdown: content[1]?.text,
			});

			const errRes = await client.callTool({
				name: "get-markdown-file",
				arguments: { filepath: "/data/not-markdown.txt" },
			});
			expect(errRes.isError).toBe(true);
			expect(errRes.structuredContent).toBeUndefined();
		});
	});

	test("executes local file conversion directly via live runtime with clean D8 single-line errors (D8, D65)", async () => {
		const samplePdf = resolve(import.meta.dir, "sample-data", "test.pdf");
		await withClient(async (client) => {
			const okRes = await client.callTool({
				name: "convert-local-file",
				arguments: { filepath: samplePdf },
			});
			expect(okRes.isError).toBe(false);
			expect(firstText(okRes)).toContain("Test PDF content");
			expect(okRes.structuredContent).toEqual({ markdown: firstText(okRes) });

			const missingRes = await client.callTool({
				name: "convert-local-file",
				arguments: { filepath: "/nonexistent/d65-check.pdf" },
			});
			expect(missingRes.isError).toBe(true);
			expect(firstText(missingRes)).toBe(
				"Error: File does not exist: /nonexistent/d65-check.pdf",
			);
			expect(firstText(missingRes)).not.toContain(
				"Error processing to Markdown:",
			);
		});
	});

	test("returns structured isError: true when tool arguments are omitted", async () => {
		await withClient(async (client) => {
			const res = await client.callTool({
				name: "convert-web-url",
			});
			expect(res.isError).toBe(true);
			expect(firstText(res)).toBe("Error: URL is required for this tool");
		});
	});

	test("routes web tool calls through validateWebRequest for whitespace and malformed URLs (WU-1, D8)", async () => {
		await withClient(async (client) => {
			const blank = await client.callTool({
				name: "convert-web-url",
				arguments: { url: "   " },
			});
			expect(blank.isError).toBe(true);
			expect(firstText(blank)).toBe("Error: URL is required for this tool");

			const bad = await client.callTool({
				name: "convert-web-url",
				arguments: { url: "not-a-url" },
			});
			expect(bad.isError).toBe(true);
			expect(firstText(bad)).toBe('Error: Invalid URL "not-a-url"');
		});
	});

	test("routes local file tools through validateLocalFileRequest for blank and relative paths (LF-1, LF-2, D17)", async () => {
		await withClient(async (client) => {
			const blank = await client.callTool({
				name: "convert-local-file",
				arguments: { filepath: "   " },
			});
			expect(blank.isError).toBe(true);
			expect(firstText(blank)).toBe(
				"Error: File path is required for this tool",
			);

			const rel = await client.callTool({
				name: "convert-local-file",
				arguments: { filepath: "report.pdf" },
			});
			expect(rel.isError).toBe(true);
			expect(firstText(rel)).toBe(
				'Error: File path "report.pdf" must be an absolute path or start with ~/',
			);

			const relMd = await client.callTool({
				name: "get-markdown-file",
				arguments: { filepath: "README.md" },
			});
			expect(relMd.isError).toBe(true);
			expect(firstText(relMd)).toBe(
				'Error: File path "README.md" must be an absolute path or start with ~/',
			);

			const nonMd = await client.callTool({
				name: "get-markdown-file",
				arguments: { filepath: "/data/notes.txt" },
			});
			expect(nonMd.isError).toBe(true);
			expect(firstText(nonMd)).toBe(
				"Error: Required file is not a Markdown file.",
			);
		});
	});

	test("routes convert-git-repo through validateGitRepoRequest and stays enabled in HTTP mode (GR-1..GR-3, GR-8, D6, D29)", async () => {
		const savedAllowed = process.env.MD_ALLOWED_PATHS;
		const savedOptOut = process.env.MCP_ALLOW_UNRESTRICTED_PATHS;
		delete process.env.MD_ALLOWED_PATHS;
		delete process.env.MCP_ALLOW_UNRESTRICTED_PATHS;
		try {
			await withClient(
				async (client) => {
					const creds = await client.callTool({
						name: "convert-git-repo",
						arguments: { url: "https://token@github.com/owner/repo" },
					});
					expect(creds.isError).toBe(true);
					expect(firstText(creds)).toBe(
						"Error: Repository URLs with embedded credentials are not allowed.",
					);

					const badBranch = await client.callTool({
						name: "convert-git-repo",
						arguments: {
							url: "octocat/Hello-World",
							branch: "--upload-pack=id",
						},
					});
					expect(badBranch.isError).toBe(true);
					expect(firstText(badBranch)).toContain("Invalid branch name");
					expect(firstText(badBranch)).not.toContain(
						"Local file tools are disabled",
					);
				},
				{ transport: "http" },
			);
		} finally {
			if (savedAllowed === undefined) delete process.env.MD_ALLOWED_PATHS;
			else process.env.MD_ALLOWED_PATHS = savedAllowed;
			if (savedOptOut === undefined)
				delete process.env.MCP_ALLOW_UNRESTRICTED_PATHS;
			else process.env.MCP_ALLOW_UNRESTRICTED_PATHS = savedOptOut;
		}
	});

	test("enforces HTTP fail-closed policy, unrestricted opt-out, and empty MD_ALLOWED_PATHS across local file tools including get-markdown-file (LF-3, D6)", async () => {
		const savedAllowed = process.env.MD_ALLOWED_PATHS;
		const savedOptOut = process.env.MCP_ALLOW_UNRESTRICTED_PATHS;
		delete process.env.MD_ALLOWED_PATHS;
		delete process.env.MCP_ALLOW_UNRESTRICTED_PATHS;

		try {
			await withClient(
				async (client) => {
					const pdfRes = await client.callTool({
						name: "convert-local-file",
						arguments: { filepath: "/data/report.pdf" },
					});
					expect(pdfRes.isError).toBe(true);
					expect(firstText(pdfRes)).toContain(
						"Local file tools are disabled in HTTP mode",
					);

					const getRes = await client.callTool({
						name: "get-markdown-file",
						arguments: { filepath: "/data/notes.md" },
					});
					expect(getRes.isError).toBe(true);
					expect(firstText(getRes)).toContain(
						"Local file tools are disabled in HTTP mode",
					);
				},
				{ transport: "http" },
			);

			// D6 opt-out via env var allows proceeding past the HTTP policy gate
			process.env.MCP_ALLOW_UNRESTRICTED_PATHS = "true";
			await withClient(
				async (client) => {
					const res = await client.callTool({
						name: "convert-local-file",
						arguments: { filepath: "/nonexistent/d23-opt-out-check.pdf" },
					});
					expect(res.isError).toBe(true);
					expect(firstText(res)).toContain("File does not exist:");
				},
				{ transport: "http" },
			);
			delete process.env.MCP_ALLOW_UNRESTRICTED_PATHS;

			// D6 opt-out via CLI option allows proceeding past the HTTP policy gate
			await withClient(
				async (client) => {
					const res = await client.callTool({
						name: "convert-local-file",
						arguments: { filepath: "/nonexistent/d23-flag-check.pdf" },
					});
					expect(res.isError).toBe(true);
					expect(firstText(res)).toContain("File does not exist:");
				},
				{ transport: "http", allowUnrestrictedPaths: true },
			);

			// D6: explicitly set empty MD_ALLOWED_PATHS fails closed even in stdio mode
			process.env.MD_ALLOWED_PATHS = "   ";
			await withClient(async (client) => {
				const res = await client.callTool({
					name: "convert-local-file",
					arguments: { filepath: "/data/report.pdf" },
				});
				expect(res.isError).toBe(true);
				expect(firstText(res)).toContain(
					"MD_ALLOWED_PATHS is set but contains no valid directories",
				);
			});
		} finally {
			if (savedAllowed === undefined) delete process.env.MD_ALLOWED_PATHS;
			else process.env.MD_ALLOWED_PATHS = savedAllowed;
			if (savedOptOut === undefined)
				delete process.env.MCP_ALLOW_UNRESTRICTED_PATHS;
			else process.env.MCP_ALLOW_UNRESTRICTED_PATHS = savedOptOut;
		}
	});

	test("compact Toolset exposes 4 capability tools, enforces strict Toolset membership, HTTP D6 gating, and structured outputs (MC-7, D6, D47, D48, D49, D51, D52)", async () => {
		const savedAllowed = process.env.MD_ALLOWED_PATHS;
		const savedOptOut = process.env.MCP_ALLOW_UNRESTRICTED_PATHS;
		delete process.env.MD_ALLOWED_PATHS;
		delete process.env.MCP_ALLOW_UNRESTRICTED_PATHS;
		const sampleMd = resolve(import.meta.dir, "sample-data", "test.md");
		const expectedRealPath = realpathSync(sampleMd);

		try {
			await withClient(
				async (client) => {
					const listed = await client.listTools();
					expect(listed.tools.map((t) => t.name).sort()).toEqual([
						"convert-git-repo",
						"convert-local-file",
						"convert-web-url",
						"get-markdown-file",
					]);
					const audit = toolContractAudit(
						listed.tools,
						COMPACT_OPEN_WORLD_BY_TOOL,
					);
					expect(audit.issues).toEqual([]);
					expect(audit.ok).toBe(true);
					expect(client.getInstructions()).toContain("convert-web-url");

					const classicRejected = await client.callTool({
						name: "pdf-to-markdown",
						arguments: { filepath: "/data/report.pdf" },
					});
					expect(classicRejected.isError).toBe(true);
					expect(firstText(classicRejected)).toBe("Error: Tool not found");

					const mdRes = await client.callTool({
						name: "get-markdown-file",
						arguments: { filepath: sampleMd },
					});
					expect(mdRes.isError).toBe(false);
					expect(mdRes.structuredContent).toEqual({
						path: expectedRealPath,
						markdown: expect.stringContaining("# Test Markdown Sample"),
					});
				},
				{ toolset: "compact" },
			);

			await withClient(
				async (client) => {
					const localBlocked = await client.callTool({
						name: "convert-local-file",
						arguments: { filepath: "/data/report.pdf" },
					});
					expect(localBlocked.isError).toBe(true);
					expect(firstText(localBlocked)).toContain(
						"Local file tools are disabled in HTTP mode",
					);

					const webBadUrl = await client.callTool({
						name: "convert-web-url",
						arguments: { url: "not-a-url" },
					});
					expect(webBadUrl.isError).toBe(true);
					expect(firstText(webBadUrl)).toBe('Error: Invalid URL "not-a-url"');

					const gitBadBranch = await client.callTool({
						name: "convert-git-repo",
						arguments: {
							url: "octocat/Hello-World",
							branch: "--upload-pack=id",
						},
					});
					expect(gitBadBranch.isError).toBe(true);
					expect(firstText(gitBadBranch)).toContain("Invalid branch name");
				},
				{ transport: "http", toolset: "compact" },
			);
		} finally {
			if (savedAllowed === undefined) delete process.env.MD_ALLOWED_PATHS;
			else process.env.MD_ALLOWED_PATHS = savedAllowed;
			if (savedOptOut === undefined)
				delete process.env.MCP_ALLOW_UNRESTRICTED_PATHS;
			else process.env.MCP_ALLOW_UNRESTRICTED_PATHS = savedOptOut;
		}
	});
});

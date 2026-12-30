import {
	type CallToolRequest,
	ProtocolError,
	ProtocolErrorCode,
	Server,
} from "@modelcontextprotocol/server";
import { createLiveRuntime, type LiveMarkdownResult } from "./live-runtime.js";
import {
	formatStructuredToolResult,
	serverCacheHints,
	serverInstructions,
	serverMetadata,
} from "./mcp-contract/queries.js";
import { validateToolArguments } from "./mcp-contract/verbs.js";
import type { Result, Toolset } from "./shared/types.js";
import * as tools from "./tools.js";

export type CreateServerOptions = {
	readonly transport?: "stdio" | "http";
	readonly allowUnrestrictedPaths?: boolean;
	readonly toolset?: Toolset;
};

export function createServer(options: CreateServerOptions = {}) {
	const transport = options.transport ?? "stdio";
	const toolset: Toolset = options.toolset ?? "compact";
	const runtime = createLiveRuntime();
	const server = new Server(serverMetadata(), {
		capabilities: {
			tools: {},
		},
		instructions: serverInstructions(toolset),
		cacheHints: serverCacheHints(),
	});

	server.setRequestHandler("tools/list", async (request) => {
		const cursor = request.params?.cursor;
		if (cursor !== undefined) {
			throw new ProtocolError(
				ProtocolErrorCode.InvalidParams,
				`Invalid cursor: ${cursor}`,
			);
		}
		return {
			tools: [...tools.toolsForToolset(toolset)],
		};
	});

	server.setRequestHandler("tools/call", async (request: CallToolRequest) => {
		const { name, arguments: args } = request.params;

		try {
			const validatedResult = validateToolArguments(name, args, toolset);
			if (!validatedResult.ok) {
				throw new Error(validatedResult.error);
			}
			const validatedArgs = validatedResult.value;
			let result: Result<LiveMarkdownResult, string>;
			switch (name) {
				case tools.YouTubeToMarkdownTool.name:
				case tools.BingSearchResultToMarkdownTool.name:
				case tools.WebpageToMarkdownTool.name:
				case tools.ConvertWebUrlTool.name:
					result = await runtime.convertWeb(name, validatedArgs.url);
					break;

				case tools.PDFToMarkdownTool.name:
				case tools.ImageToMarkdownTool.name:
				case tools.AudioToMarkdownTool.name:
				case tools.DocxToMarkdownTool.name:
				case tools.XlsxToMarkdownTool.name:
				case tools.PptxToMarkdownTool.name:
				case tools.ConvertLocalFileTool.name:
					result = await runtime.convertLocalFile(
						name,
						validatedArgs.filepath,
						{
							transport,
							allowUnrestrictedPaths: options.allowUnrestrictedPaths,
						},
					);
					break;

				case tools.GitRepoToMarkdownTool.name:
				case tools.ConvertGitRepoTool.name:
					result = await runtime.convertGitRepo(
						validatedArgs.url,
						validatedArgs.branch,
						validatedArgs.compress,
					);
					break;

				case tools.GetMarkdownFileTool.name:
					result = await runtime.retrieveMarkdown(validatedArgs.filepath, {
						transport,
						allowUnrestrictedPaths: options.allowUnrestrictedPaths,
					});
					break;

				default:
					throw new Error("Tool not found");
			}

			if (!result.ok) {
				throw new Error(result.error);
			}

			return formatStructuredToolResult(result.value);
		} catch (e) {
			if (e instanceof Error) {
				const message = e.message.replace(/\s*\r?\n+\s*/g, " ").trim();
				return {
					content: [{ type: "text", text: `Error: ${message}` }],
					isError: true,
				};
			}
			console.error(e);
			return {
				content: [{ type: "text", text: "Error: Unknown error occurred" }],
				isError: true,
			};
		}
	});

	return server;
}

import type { CliMarkdownResult } from "./nouns.js";

/** Render CLI usage help for mcp-markdownify (D60, D63). */
export const formatCliUsage = (version: string): string =>
	`mcp-markdownify v${version}

Usage: mcp-markdownify <command> <target> [flags]

Commands:
  web <url>                Convert a public http(s) webpage, YouTube video, Bing page, or hosted document to Markdown
  file <path>              Convert a local file (PDF, DOCX, XLSX, PPTX, image, audio) to Markdown
  repo <url|owner/repo>    Convert a public remote Git repository to Markdown via Repomix
  read <path>              Retrieve an existing local .md or .markdown file verbatim

Flags:
  --json                   Print structured JSON ({ markdown } or { path, markdown }) to stdout
  --branch <ref>           Git branch, tag, or commit (repo command only)
  --compress               Enable Tree-sitter structural compression (repo command only)
  --help                   Show this help message
  --version                Show CLI version

Use "--" before a positional path starting with "-".
`;

/** Format a successful Markdown Result for stdout (verbatim text or --json matching MCP structuredContent) (D49, D50, D62). */
export const formatCliOutput = (
	result: CliMarkdownResult,
	json: boolean,
): string => {
	if (!json) {
		return result.text;
	}
	if (result.path !== undefined) {
		return `${JSON.stringify({ path: result.path, markdown: result.text })}\n`;
	}
	return `${JSON.stringify({ markdown: result.text })}\n`;
};

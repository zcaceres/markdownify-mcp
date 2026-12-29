# Discover & Align MCP: Acceptance Criteria

An **MCP Client** (Anthropic Claude, Google Gemini, OpenAI ChatGPT / Agents SDK, or any MCP 2025/2026 client) discovers
Markdownify MCP's server identity, instructions, cache hints, cross-provider tool metadata, and schemas, invokes tools
with strict per-tool argument validation and typed structured outputs, and an **Operator** optionally selects between
the default `compact` (4-tool) and opt-in `classic` (11-tool) **Toolset** ([plan](plan.md)).

Rules that hold whichever journey is involved, and the decisions (D#), questions (U#) and invariants (I#) cited here,
are in [`REQUIREMENTS.md`](../../../REQUIREMENTS.md). These criteria say what the **MCP Client** and **Operator** can
do and see; they cite rules rather than restate them.

Each criterion is one or more Gherkin scenarios tagged with its id (`@MC-1`) and the decisions, questions and
invariants it cites. Scenarios that share an id make up one criterion.

## Steps

1. **Discover server identity, instructions, and cache hints.** An MCP Client initializes or discovers the server and receives enriched `Implementation` metadata, concise server `instructions`, and `cacheHints` for static catalog responses.
2. **Inspect cross-provider tool metadata & schemas.** An MCP Client calls `tools/list` and receives complete explicit `ToolAnnotations`, top-level `Tool.title`, 2–4 sentence tool descriptions with concise single-sentence non-empty parameter descriptions, and Gemini-safe flat `inputSchema` definitions.
3. **Validate strict arguments & return typed structured outputs.** An MCP Client invokes tools with valid or malformed/unknown arguments and receives either full untruncated `Markdown Result` content paired with `structuredContent` matching `outputSchema`, or concise single-line `isError: true` errors without `structuredContent`.
4. **Select & enforce active Toolset.** An Operator selects `compact` (default) or `classic` (opt-in) via Server Configuration, and `tools/call` strictly enforces the active Toolset.

## 1. Discover server identity, instructions, and cache hints

```gherkin
@MC-1 @D48
Scenario: Server exposes enriched Implementation metadata and concise server instructions
  Given a connected MCP Client initializing or discovering Markdownify MCP
  When the client inspects server info and server instructions
  Then server info includes name, title, version, description, and websiteUrl, and server instructions provide concise cross-tool routing, local-path, HTTP-mode, and capability guidance

@MC-2 @D48
Scenario: Server advertises static public cacheHints for tools/list and server/discover
  Given a 2026-07-28 MCP Client connecting to Markdownify MCP
  When the client discovers server capabilities or lists tools
  Then cacheHints for tools/list and server/discover specify public caching with a 3,600,000 ms TTL
```

## 2. Inspect cross-provider tool metadata & schemas

```gherkin
@MC-3 @D47 @D48 @D51
Scenario: Every exposed tool declares top-level title, all four explicit ToolAnnotations booleans, and rich multi-sentence descriptions
  Given an MCP Client calls tools/list on Markdownify MCP
  When the client inspects each returned Tool definition
  Then every tool declares top-level title matching annotations.title, explicit readOnlyHint (true), destructiveHint (false), idempotentHint (true), and openWorldHint (true for remote/network tools, false for local filesystem tools), plus 2-4 sentence tool descriptions explaining usage, sibling tools, and key limits and concise single-sentence non-empty parameter descriptions

@MC-4 @D52
Scenario: Every tool name, parameter name, and wire inputSchema is compatible with Anthropic, Gemini, and OpenAI
  Given an MCP Client calls tools/list on Markdownify MCP
  When the client inspects each tool name, parameter name, and inputSchema
  Then tool names stay <= 63 characters matching [a-zA-Z_][a-zA-Z0-9_.:-]*, parameter names match [a-zA-Z_][a-zA-Z0-9_]*, and wire inputSchema objects are flat JSON Schema objects free of Gemini-incompatible keywords (additionalProperties, $schema, $ref, $defs)
```

## 3. Validate strict arguments & return typed structured outputs

```gherkin
@MC-5 @D8 @D52
Scenario: Per-tool strict runtime validation rejects unknown or cross-tool argument keys
  Given an MCP Client invokes a tool with an unexpected argument key (such as file_path instead of filepath, or url passed to pdf-to-markdown, or branch passed to webpage-to-markdown)
  When the server validates the tool call arguments at the boundary
  Then the server rejects the call with a concise single-line isError: true error naming the unrecognized key without invoking any converter

@MC-6 @D8 @D49
Scenario: Successful calls return full untruncated Markdown in both content text and structuredContent matching outputSchema
  Given an MCP Client calls any conversion tool or get-markdown-file
  When the tool succeeds
  Then the tool advertises an outputSchema and returns untruncated Markdown in both backwards-compatible content text blocks and matching structuredContent ({ markdown } for conversions, { path, markdown } for get-markdown-file)

@MC-6 @D8 @D49
Scenario: Error responses omit structuredContent and preserve the single-line error format
  Given an MCP Client invokes a tool with invalid arguments, a policy violation, or a runtime failure
  When the tool returns isError: true
  Then structuredContent is omitted and content contains a single concise error line
```

## 4. Select & enforce active Toolset

```gherkin
@MC-7 @D32 @D51
Scenario: Server Configuration defaults to the 4-tool compact Toolset when unset or blank
  Given no --toolset CLI flag is passed and MCP_TOOLSET is unset or blank
  When Server Configuration is parsed
  Then the active Toolset is "compact" (convert-web-url, convert-local-file, convert-git-repo, get-markdown-file)

@MC-7 @D32 @D51
Scenario: Operator opts into the 11-tool classic Toolset with normalized flag or environment values
  Given --toolset or MCP_TOOLSET is set to "classic" (with arbitrary casing or surrounding whitespace, CLI taking precedence)
  When Server Configuration is parsed
  Then the active Toolset is "classic" and all 11 format-specific tools are exposed

@MC-7 @D8 @D32 @D51
Scenario: Invalid or empty --toolset CLI flag values fail fast at startup
  Given an Operator passes an unknown or explicitly empty --toolset CLI value or an unknown MCP_TOOLSET value
  When Server Configuration is parsed
  Then startup fails fast with a clear configuration error

@MC-7 @D47 @D48 @D49 @D51 @D52
Scenario: Compact Toolset exposes only the 4 capability tools with full cross-provider contracts
  Given Markdownify MCP is running with Toolset "compact"
  When an MCP Client calls tools/list and invokes any of the 4 compact tools
  Then tools/list exposes only the 4 compact tools with complete titles, annotations, descriptions, Gemini-safe schemas, and typed structured outputs

@MC-7 @D6 @D8 @D51
Scenario: Compact Toolset enforces HTTP fail-closed local-file gating on local tools only
  Given Markdownify MCP is running in HTTP mode with Toolset "compact" and MD_ALLOWED_PATHS unset without unrestricted opt-in
  When an MCP Client invokes convert-local-file, get-markdown-file, convert-web-url, or convert-git-repo
  Then convert-local-file and get-markdown-file fail closed with isError: true while convert-web-url and convert-git-repo remain available

@MC-7 @D8 @D51
Scenario: Active Toolset rejects calls to unexposed tool names
  Given Markdownify MCP is running with Toolset "compact"
  When an MCP Client attempts to invoke a classic-only tool name such as pdf-to-markdown
  Then the server rejects the call with a concise tool-not-found isError: true response
```

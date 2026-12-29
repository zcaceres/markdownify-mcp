# Verify Across Form Factors: Acceptance Criteria

An **Operator** (including an AI coding agent verifying the server) runs `bun run harness e2e` to test Markdownify MCP
end-to-end across all seven supported **Form Factors** (`node-stdio`, `bun-stdio`, `local-http`, `docker-stdio`,
`docker-http`, `npm-package`, `cli`) against a curated real-world **Verification Corpus** and ad-hoc URL/file probes,
producing a **Verification Report** with three-state outcomes and exit codes ([plan](plan.md)).

Rules that hold whichever journey is involved, and the decisions (D#), questions (U#) and invariants (I#) cited here,
are in [`REQUIREMENTS.md`](../../../REQUIREMENTS.md). These criteria say what the **Operator** can do and see; they
cite rules rather than restate them.

Each criterion is one or more Gherkin scenarios tagged with its id (`@VF-1`) and the decisions, questions and
invariants it cites. Scenarios that share an id make up one criterion.

## Steps

1. **Parse E2E options & load Verification Corpus.** The harness parses CLI flags (failing fast on unknown flags or invalid selections) and validates the Verification Corpus manifest.
2. **Provision & connect each selected Form Factor.** The harness starts each selected Form Factor (including real binary fixtures, Docker builds/containers, or `npm pack` temp installs) and connects a real MCP Client or CLI runner.
3. **Run Form Factor transport & security checks.** The harness verifies the active Toolset (`compact` 4-tool default or opt-in `classic` 11-tool mode) on `tools/list` plus HTTP `Host`/`Origin`, routing, and fail-closed `File Access Policy` guards on HTTP Form Factors.
4. **Execute Verification Cases & classify outcomes.** The harness runs curated corpus cases or ad-hoc probes against real internet and binary inputs, evaluates profile-aware expectations (`full` vs `slim-pdf`), enforces per-case timeouts, and classifies each outcome as `PASS`, `FAIL`, or `BLOCKED`.
5. **Tear down resources & emit Verification Report.** The harness cleans up every spawned server, container, and temporary directory, renders text or JSON output, and exits `0`, `1`, or `2`.

## 1. Parse E2E options & load Verification Corpus

```gherkin
@VF-1 @D37
Scenario: E2E CLI parses valid Form Factor filters, corpus filters, and ad-hoc probe flags
  Given an Operator invokes "bun run harness e2e" with defaults, Form Factor filters, category or case filters, Toolset selection, ad-hoc URL/file probe flags, or output/build flags
  When E2E options are parsed
  Then valid option combinations resolve cleanly with "node-stdio" and "compact" as defaults

@VF-1 @D37
Scenario: E2E CLI rejects invalid flags, unknown targets, and conflicting ad-hoc probe arguments
  Given an Operator passes an unknown flag, unknown Form Factor, unknown category, conflicting "--url" and "--file" flags, or an ad-hoc probe missing "--tool"
  When E2E options are parsed
  Then parsing fails fast with a clear configuration error

@VF-2 @D37 @D38 @D51
Scenario: Verification Corpus manifest is validated at the boundary and case filters fail on unknown case ids
  Given a Verification Corpus manifest with valid or malformed entries (duplicate ids, unknown tool names, invalid categories, missing profile expectations)
  When the manifest is parsed and filtered by category or case id
  Then valid manifests load cleanly, malformed manifests fail with structured validation errors, and unknown "--case=" ids or empty filter matches fail cleanly
```

## 2. Provision & connect each selected Form Factor

```gherkin
@VF-3 @D4 @D16 @D22 @D37 @D38
Scenario: Real minimal binary fixtures convert accurately on full profile and surface slim-profile hints on slim Docker
  Given the Verification Corpus provides real minimal valid binary fixtures (PDF, DOCX, XLSX, PPTX, JPEG, Markdown, plus WAV verified separately when network speech recognition is available)
  When local full-profile tools convert offline local-binary fixtures and slim Docker converts non-PDF binaries
  Then full-profile conversions produce expected Markdown (or empty output on a visionless image) and slim Docker rejects non-PDF Office binaries with an actionable full-install hint

@VF-8 @D37
Scenario: Local MCP Form Factors connect via real MCP stdio and Streamable HTTP transports
  Given the built server and local Python environment
  When the Operator runs "bun run harness e2e" targeting "node-stdio", "bun-stdio", or "local-http"
  Then each Form Factor starts cleanly, connects via real MCP stdio or Streamable HTTP transport, and runs selected Verification Cases end-to-end

@VF-9 @D4 @D22 @D37
Scenario: Docker Form Factors verify the slim image over stdio and Streamable HTTP
  Given a running local Docker daemon
  When the Operator runs "bun run harness e2e --form=docker-stdio,docker-http" (or "bun run harness docker")
  Then the slim image builds (unless "--no-build"), verifies PDF conversion, Allowed Paths containment, actionable slim-Docker hints on real binary Office fixtures, and container HTTP guards on "docker-http", and reports a clear error if Docker is unavailable

@VF-10 @D37
Scenario: "npm-package" Form Factor verifies packed tarball installation and shipped binaries
  Given a fresh temporary directory outside the workspace
  When the Operator runs "bun run harness e2e --form=npm-package" (with full Python provisioning, or "--reuse-venv" for fast local iteration)
  Then the packed tarball installs cleanly, starts "mcp-markdownify-server" over MCP stdio, executes Verification Cases, and removes the temporary directory on exit
```

## 3. Run Form Factor transport & security checks

```gherkin
@VF-4 @D37 @D51 @I2
Scenario: Every MCP Form Factor verifies the active Toolset and Allowed Paths containment
  Given a provisioned MCP Form Factor transport
  When Form Factor transport and security checks run
  Then tools/list exposes the active Toolset (4 compact tools by default or 11 classic tools when opted in) and Allowed Paths blocks out-of-bounds reads

@VF-4 @D6 @D33 @D37 @I5
Scenario: HTTP Form Factors verify routing, Host/Origin guards, and fail-closed local file blocking
  Given a provisioned HTTP Form Factor ("local-http" or "docker-http")
  When HTTP security checks run
  Then the server enforces HTTP 404/405 with Allow: POST, HTTP 403 on bad Host or Origin headers, and fail-closed local file refusal when MD_ALLOWED_PATHS is unset
```

## 4. Execute Verification Cases & classify outcomes

```gherkin
@VF-5 @D4 @D22 @D37 @D38 @D39
Scenario: Profile-aware outcome classifier distinguishes PASS, FAIL, and BLOCKED across full and slim-pdf profiles
  Given a Verification Case with per-profile expectations ("full" vs "slim-pdf") and optional upstream block matchers
  When a tool invocation succeeds, fails with an expected profile error (such as a missing-dependency error with slim-profile hint on "slim-pdf"), fails with an unexpected server error or timeout, or fails with a matching upstream bot-wall or rate-limit error
  Then expected profile matches classify as "PASS", upstream bot-wall or rate-limit matches classify as "BLOCKED", and unexpected errors, timeouts, transport errors, or contract mismatches classify as "FAIL"

@VF-11 @D16 @D37 @D38 @D39
Scenario: Curated real-internet corpus and ad-hoc CLI probes execute end-to-end across all input categories
  Given outbound network access and the curated Verification Corpus (static HTML/redirects/404, JS framework SSR conversion and unconverted raw-HTML rejection, hosted binaries, YouTube/Bing, multi-language Git repos, offline local binaries) or an ad-hoc "--url=" / "--file=" probe
  When the Operator runs "bun run harness e2e" against the corpus or an ad-hoc target
  Then every selected target runs through the real MCP tool (or CLI) boundary and records its classified outcome and duration in the Verification Report
```

## 5. Tear down resources & emit Verification Report

```gherkin
@VF-6 @D37 @D39
Scenario: Verification Report computes totals, renders text or JSON, and maps outcomes to three-state exit codes
  Given a set of classified Verification Case, ad-hoc, contract, and transport outcomes
  When the derived Verification Report is computed and rendered
  Then exit code is 0 when all pass, 1 when any check is "FAIL", and 2 when zero checks are "FAIL" and one or more checks are "BLOCKED", with both human-readable and "--json" formats including totals and per-case diagnostics

@VF-7 @D37
Scenario: Spawned servers, Docker containers, and temporary directories are always cleaned up on completion or failure
  Given an E2E run that completes normally or encounters a case failure or timeout
  When the run finishes
  Then every child server process, Docker container, and temporary install/probe directory is torn down before the harness exits
```

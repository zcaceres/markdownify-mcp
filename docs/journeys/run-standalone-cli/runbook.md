# Runbook: Run Standalone CLI

How a person, or an agent, walks the journey by hand. Everything that can be scripted is a scenario, listed below; the
[acceptance criteria](acceptance-criteria.md) each step shows are in brackets.

## Before you start

```bash
bun install --frozen-lockfile
bun run build
bun run harness     # interactive (mock)
```

## Scenarios

| Scenario                                                      | Shows                                                                                                                                                                     |
| ------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `scenarios/run-standalone-cli/01-cli-commands-and-output.txt` | Help/version, strict flags & startup `MD_*` fail-fast, cwd-relative paths & `MD_ALLOWED_PATHS`, `web`/`file`/`repo`/`read` execution, raw vs `--json` output [CL-1..CL-7] |

```bash
bun run harness run scenarios/run-standalone-cli
```

## By hand / Built binary verification

### 1. Real built binary smoke check (`D37`, `D58`)

```bash
node dist/cli.js --version
node dist/cli.js --help
node dist/cli.js file src/sample-data/test.pdf
node dist/cli.js read src/sample-data/test.md --json
bun run harness e2e --form=cli --category=local-binary
```

Expect `--version` to print `2.0.0`, `file` to print converted PDF Markdown cleanly on stdout, `read --json` to print `{"path":"<realpath>","markdown":"..."}` on stdout, and `harness e2e --form=cli --category=local-binary` to exit `0` with all cases `PASS`. [CL-1, CL-3, CL-5, CL-7, CL-8]

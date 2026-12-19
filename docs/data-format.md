# Data format

The application expects GitHub Copilot user-level metrics NDJSON files as provided by the GitHub Copilot Metrics Dashboard Export. See [`src/types/metrics.ts`](../src/types/metrics.ts) for the full `CopilotMetrics` interface.

If some records are invalid, the viewer keeps the valid records and shows counts and up to three examples in the upload warning and Leadership Brief. Use the file name, line number and reason to correct the export and upload it again. Blank lines count toward line numbers but are not records.

Upload reports for one enterprise at a time. Every parsed record must have the same nonblank `enterprise_id`. Report dates can overlap or have gaps. The viewer counts identical records for the same `user_id` and `day` once, keeping the full report span. If the records disagree, including on adoption phase or version, it excludes **all** copies of that user-day. The upload warning shows how many records were ignored or excluded. If none remain, upload a consistent set of reports to retry.

AI Adoption Phases groups each user's activity under their latest reported `ai_adoption_phase`. Reports spanning the [v1 to v2 transition](https://blog.github.com/changelog/2026-12-11-two-fixes-to-copilot-usage-reporting-ga/#coming-in-january) show separate cohorts by version. GitHub changed the criteria for phases 2 and 3, so a shift in counts does not necessarily mean usage changed.

## Demo sample

[`public/data/sample-report.ndjson`](../public/data/sample-report.ndjson) contains
synthetic usage data for 797 users in the November 18-December 15, 2026 reporting window,
including Copilot App usage, server-counted client traffic, and reporting-quality
observations. The data demonstrates app capabilities, not historical API
evidence. Client requests remain separate from legacy interactions and LOC.

Search the Users table for these profiles:

| Story | User | What to explore |
|---|---|---|
| App power user | `agile-crab-walnut` | App sessions, prompts, tokens, models, and impact from November 26 |
| CLI customizer | `fearless-badger-apricot` | Existing skills, custom agents, MCPs, slash commands, and plugins; CLI/SDK traffic |
| Multi-client user | `agile-cobra-almond` | App, CLI, editor, and rotating server-counted clients in daily details |
| Fleet Health recovery | `agile-camel-sage` | Missing telemetry from November 21, received telemetry from November 29, and met requirements from December 3 |

The sample includes both unreported and reported-empty client traffic. Recovery
observations do not erase earlier issues. No third-party-agent scenario is added.

# GitHub Copilot Usage Metrics Viewer

Visualize GitHub Copilot usage metrics from your organization. Upload metrics NDJSON files to analyze user engagement, feature usage, and adoption patterns.

![Next.js](https://img.shields.io/badge/Next.js-16-black?logo=next.js&logoColor=white)
![TypeScript](https://img.shields.io/badge/TypeScript-5-blue?logo=typescript&logoColor=white)
![Tailwind CSS](https://img.shields.io/badge/Tailwind-4-blue?logo=tailwindcss&logoColor=white)

## Features

- Upload and parse GitHub Copilot metrics NDJSON files
- Executive summary with key adoption metrics
- User breakdowns: unique users, chat users, agent users, CLI users, completion-only users
- Interactive charts for usage patterns and trends
- Drill down into individual user activity with feature adoption radar charts
- Model usage analysis
- CLI adoption trends, sessions, and token usage
- IDE, CLI, and Copilot App productivity-proxy comparison
- IDE and VS Code extension version analysis
- Statistics by programming language and Copilot feature
- Responsive layout, deployable as a static site to GitHub Pages

## Deployment

The GitHub Actions workflow publishes two static exports from `main`: the existing GitHub Pages site under `/copilot-user-level-statistics-viewer`, and an Azure Storage static website at the root of `copilot-adoption.cloud-eng.nl`. The Azure build uses `NEXT_PUBLIC_BASE_PATH=/`; leave it unset for GitHub Pages.

The Azure job uses the `copilot-adoption` GitHub environment with `AZURE_CLIENT_ID`, `AZURE_TENANT_ID`, `AZURE_SUBSCRIPTION_ID`, and `AZURE_STORAGE_ACCOUNT`. The Azure identity uses GitHub OIDC and needs Storage Blob Data Contributor on the site's `$web` container. Enable static website hosting with `index.html` and `404.html`, and configure the custom hostname in Cloudflare and Azure.

## Getting Started

### Prerequisites

- Node.js (^22.22.2 || ^24.15.0 || >=26.0.0)
- npm

### Installation

1. Clone the repository:
```bash
git clone https://github.com/asizikov-demos/copilot-user-level-statistics-viewer.git
cd user-level-metrics-viewer
```

2. Install dependencies:
```bash
npm install
```

3. Run the development server:
```bash
npm run dev
```

4. Open [http://localhost:3000](http://localhost:3000)

## Commands

```bash
npm run dev       # Start development server with Turbopack
npm run build     # Build for production (static export)
npm run lint      # Run ESLint
npm run test:run  # Run tests
npm run benchmark:worker  # Measure the production worker (3 runs, scale 2)
```

### Worker benchmark

`npm run benchmark:worker -- 3 2` takes repetitions (1-10) and scale (1-4).
It rebuilds the minified worker and runs each upload in a fresh Node worker thread.
The parent prepares one File per case: the bundled sample, scaled copies with
distinct user IDs and logins, and that same synthetic dataset repeated twice.
Each JSON result includes a SHA-256 digest of the aggregate and four uncached
profile responses (sample IDs 1, 82, 95, 358), excluding progress. Compare
digests on the same runtime and sample across revisions.

`passes` lists scan, optional repeat comparison, then replay including finalization.
`peakMiB` samples absolute V8 used heap at stream reads and pass/result boundaries;
it can miss short spikes. `idleMiB` and `retainedMiB` are post-GC heap before
upload and after upload but before profiles. These include runtime overhead, not
RSS, external File storage or browser UI memory. `ms` and `profileMs` cover worker
handling through posting results, not parent delivery or rendering. `rowsPerSec`
counts uploaded rows, including duplicates. Compare medians and ranges, not single runs.

On Node 26.8.2 (macOS arm64), three alternating pairs at scale 2 gave these
medians before and after deferring CLI customization summaries (baseline `55ff623`):

| Upload (rows / included) | Sampled peak MiB | Retained MiB | Upload ms | Rows/s |
| --- | ---: | ---: | ---: | ---: |
| Sample (6,415 / 6,415) | 63.82 → 60.86 | 32.02 → 27.39 | 322 → 295 | 19,898 → 21,756 |
| Unique (12,830 / 12,830) | 97.21 → 90.26 | 55.86 → 46.61 | 578 → 562 | 22,192 → 22,830 |
| Repeated (25,660 / 12,830) | 112.05 → 100.65 | 54.54 → 45.28 | 2,285 → 2,287 | 11,232 → 11,222 |

Replay dominated heap; repeat comparison dominated repeated-upload time.
Repeated retained heap ranged from 54.53–56.16 to 45.28–45.29 MiB;
upload times overlapped (2,145–2,353 vs 2,112–2,387 ms). Median profile
latency rose from 1.27 to 1.44 ms across 36 requests per revision.
All response digests matched. Host load affected even unchanged scan times
in separate batches, so treat the timing differences as indicative only.

### Dependency projections

The **Projections** workflow uploads a `projections` artifact and writes a job
summary for pull requests and pushes to `main`. Follow the
`projections compare --ci` command in the summary to compare a pull request's
merge commit with its base once both artifacts are available.

### Actions workflow lockfile

`.github/workflows/actions.lock` pins the direct and transitive action dependencies
of `deploy.yml` and `update-plugins.yml`. After changing their action references,
regenerate and verify the lockfile with the official CLI extension:

```bash
gh extension install github/gh-actions-lock
gh actions-lock .github/workflows/deploy.yml .github/workflows/update-plugins.yml
gh actions-lock --verify .github/workflows/deploy.yml .github/workflows/update-plugins.yml
```

Review both the lockfile and any action version changes generated by the tool.
Always pass these workflow paths: running without paths would also onboard the
agentic workflows, which use their own lock system described below.
See [GitHub's workflow lockfile documentation](https://docs.github.com/en/actions/how-tos/secure-your-work/lock-workflow-dependencies).

### Agentic workflows

The workflows in `.github/workflows/*.md` are compiled with `gh aw` v1.0.1.
After editing them, regenerate the `.lock.yml` files rather than editing generated YAML:

```bash
gh extension upgrade gh-aw --force  # Upgrade even if the local extension is pinned
gh aw version                     # Confirm the compiler version before regenerating
gh aw compile
```

Keep the compiler-generated `agentics-maintenance.yml` alongside the lock files;
it handles expiration of workflow-created issues and pull requests.

The code duplication scan and Model Sync use the documented [`sonnet` model alias](https://github.github.com/gh-aw/reference/model-tables/)
to resolve an available model from the live Copilot catalog rather than pinning an unavailable model ID.
Model Sync enables [Copilot SDK mode](https://github.github.com/gh-aw/reference/engines/copilot/)
for its proxy-aware `web-fetch` tool and lets the SDK select the resolved model's wire API.
Account policies can still restrict model availability.

## Data Format

The application expects GitHub Copilot user-level metrics NDJSON files as provided by the GitHub Copilot Metrics Dashboard Export. See [`src/types/metrics.ts`](src/types/metrics.ts) for the full `CopilotMetrics` interface.

If some records are invalid, the viewer keeps the valid records and shows counts and up to three examples in the upload warning and Leadership Brief. Use the file name, line number and reason to correct the export and upload it again. Blank lines count toward line numbers but are not records.

Upload reports for one enterprise at a time. Every parsed record must have the same nonblank `enterprise_id`. Report dates can overlap or have gaps. The viewer counts identical records for the same `user_id` and `day` once, keeping the full report span. If the records disagree, including on adoption phase or version, it excludes **all** copies of that user-day. The upload warning shows how many records were ignored or excluded. If none remain, upload a consistent set of reports to retry.

AI Adoption Phases groups each user's activity under their latest reported `ai_adoption_phase`. Reports spanning the [v1 to v2 transition](https://blog.github.com/changelog/2026-12-11-two-fixes-to-copilot-usage-reporting-ga/#coming-in-january) show separate cohorts by version. GitHub changed the criteria for phases 2 and 3, so a shift in counts does not necessarily mean usage changed.

### Demo sample

[`public/data/sample-report.ndjson`](public/data/sample-report.ndjson) contains
synthetic usage data for 797 users in the May 24-June 20, 2026 reporting window,
including Copilot App usage, server-counted client traffic, and reporting-quality
observations. The data demonstrates app capabilities, not historical API
evidence. Client requests remain separate from legacy interactions and LOC.

Search the Users table for these profiles:

| Story | User | What to explore |
|---|---|---|
| App power user | `agile-crab-walnut` | App sessions, prompts, tokens, models, and impact from May 29 |
| CLI customizer | `fearless-badger-apricot` | Existing skills, custom agents, MCPs, slash commands, and plugins; CLI/SDK traffic |
| Multi-client user | `agile-cobra-almond` | App, CLI, editor, and rotating server-counted clients in daily details |
| Fleet Health recovery | `agile-camel-sage` | Missing telemetry from May 27, received telemetry from June 4, and met requirements from June 8 |

The sample includes both unreported and reported-empty client traffic. Recovery
observations do not erase earlier issues. No third-party-agent scenario is added.

## Contributing

See [CONTRIBUTING.md](CONTRIBUTING.md).

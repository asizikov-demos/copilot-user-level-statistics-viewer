# Architecture and data flow

The viewer is a client-side Next.js App Router app (TypeScript, Tailwind, Primer,
and Chart.js via `react-chartjs-2`). `output: 'export'` targets
[GitHub Pages and Azure Storage](deployment.md); there are no SSR or API routes.

## Architecture invariants

- **Keep parsing and aggregation in the Web Worker.** The `parseAndAggregate`
  flow returns compact, grouped aggregates, never raw `CopilotMetrics[]` in
  main-thread state or view props.
- **Bundle before loading Next.js.** [The esbuild script](../scripts/build-worker.mjs)
  produces a self-contained IIFE at `public/workers/metricsWorker.js`. `npm run dev`
  and `npm run build` bundle it automatically. For other entry points that load
  [Next's config](../next.config.ts), make sure the bundle exists (`npm run build:worker`).
  Next hashes it into `NEXT_PUBLIC_METRICS_WORKER_VERSION`; the
  [worker client](../src/workers/metricsWorkerClient.ts) loads `metricsWorker.js?v=<hash>`.
  Never bump a version by hand. Restart `npm run dev` after rebuilding the worker,
  and stop it before building the site because both use `.next`.
- **Give each aggregate one owner.** Each metric family creates, consumes, and
  finalizes its own accumulator. The coordinator assembles the grouped contract
  in one aggregation pass; don't duplicate calculation in a view or another family.
- **Share one inclusive report window.** [Core stats](../src/domain/aggregation/coreStatsAggregation.ts)
  takes the min/max of declared bounds and observed dates across accepted
  records, independent of file order. It drives report summaries, every
  profile's active-day denominator, calendars, and padded series. Gaps count
  toward the span but don't create observations or determine whether a series
  uses gaps or zeros. The [Leadership Brief](adoption-and-impact.md#leadership-brief)
  is observed-only.
- **Keep read models pure and route-local.** Selectors preserve nested references:
  no copying, sorting, filtering, or mutation of aggregates just to project
  them. Deterministic feature-specific scalar/date derivations are fine. Only
  the active route projects its data; unrelated routes don't do profile lookups
  or population ranking. Release-metadata-dependent client health uses a
  memoized pure selector because that metadata loads on the main thread.

## Data flow

```mermaid
flowchart LR
  U[Upload NDJSON] --> P[MetricsWorkerProvider / typed client]
  P -->|parseAndAggregate| W[Worker: stream, parse, aggregate]
  W -->|grouped aggregates + warnings| M[MetricsContext]
  M --> R[ViewRouter]
  R --> S[Selected standard route]
  S --> RM[Read-model selector]
  RM --> V[Feature view / charts]
  R --> D[UserDetailsRoute]
  D -->|computeUserDetails| P
  P -->|selected user result| D
  D --> DV[User details view]
```

### Input, integrity, and diagnostics

- [The input contract](../src/types/metrics.ts) is one user-day per NDJSON
  record, not an aggregate enterprise/organization report. Use the new LOC
  schema (`loc_added_sum`, `loc_deleted_sum`, `loc_suggested_*`). The parser
  rejects deprecated `generated_loc_sum` / `accepted_loc_sum` at the root or
  in a `totals_by_feature` row, missing required LOC, and nonfinite core counts
  at the root, in reported editor/feature/model/language breakdown counts, or
  for prompts in dedicated App totals. Other schema conformity is expected
  upstream. See [the parser](../src/domain/metricsParser.ts) and the
  [upload format and demo sample](data-format.md).
- [Dataset integrity](../src/infra/datasetIntegrity.ts) requires one nonblank
  trimmed `enterprise_id` per upload and indexes rows by `(user_id, day)`.
  [Streaming replays](../src/infra/metricsFileParser.ts) read each file's
  successfully parsed prefix, preserving first-seen order without retaining
  a raw array. A short replay or consumer failure is fatal. Only repeated
  user-days need an intermediate comparison pass: SHA-256 via Web Crypto
  (HTTPS or localhost) compares accepted JSON values before derived counts
  overwrite reported ones. Sort object keys, preserve array order, and ignore
  report bounds and the separately checked enterprise ID. Identical copies
  contribute once with combined bounds; conflicting groups contribute nothing
  even if some copies agree.
- Progress counts parsed rows on the first pass; replays don't affect progress
  or [parser diagnostics](../src/types/importDiagnostics.ts). Count rejected
  nonblank lines and retain at most three
  examples (file index/name, 1-based physical line, reason code), not raw input
  or parser exception text. The worker's `recordCount` counts included
  user-days after integrity checks, separate from duplicate and conflict
  counts. It returns aggregates and enterprise name with import diagnostics
  and file-read errors for display in the banner and Leadership Brief. If no
  user-days remain, show the error on upload and retain no profile.

### Aggregation and selected-user details

- [The coordinator](../src/domain/metricsAggregator.ts) binds independent
  families (including impact, productivity, App, and customizations) once per
  upload. Its single raw-record loop resolves shared signals, counts records,
  tracks the first enterprise login suffix, and lets clients, languages, and
  models update core stats. It passes the report window to profiles, clients,
  and engagement/adoption; read-only CLI usage to engagement/adoption; and
  user summaries to AI and overview calculations.
- Worker-owned `ai.creditsSummary` includes statement and monthly totals,
  concentration, and the top five users. Views only format it.
- The worker keeps compact [user-day snapshots](../src/domain/calculators/userDaySnapshot.ts):
  profile/day-dialog inputs, customization and agent observations, and version
  observations, not raw records or duplicate per-user dimensional period maps.
  CLI customization counts are validated on upload; the
  [detail calculator](../src/domain/calculators/userDetailCalculator.ts) builds
  daily and period summaries from the same observations on request. The worker
  memoizes at most one detail response and clears it on new upload.
- `UserDetailedMetrics.presentationSummary` carries selected-user feature
  totals, distributions, daily credits, CLI totals, and data for the client
  table and daily activity charts. Labels and colors stay in presentation. The
  [profile selector](../src/read-models/userDetails.ts) prepares impact series
  and section visibility; [the day hook](../src/components/features/user-details/day-details/useUserDayDialog.ts)
  owns day selection and navigation.

### Upload and view recovery

1. `useFileUpload` shares the file and sample import path. `MetricsContext` starts
   a replacement in `loading`, clears the previous report, and resets the
   worker. Only the current generation can submit a fetched sample, report
   progress, or finish with a complete `ready` report or `failed` error.
   Reset invalidates pending work and returns to `empty`. Dismissing a warning
   hides the banner, not the Leadership Brief limitation.
2. `MetricsWorkerProvider` owns the lazy worker. The client signals crashes
   even when idle, never on reset or disposal. A crash during import fails it;
   after success, `detailsLost` preserves the aggregates and their identity
   and warnings while disabling profiles until re-upload.
3. `ViewRouter` displays progress and import failures on the upload screen.
   **Return to upload** resets data and navigation. `UserDetailsRoute` owns
   selection, invalidation, stale-result rejection, cleanup, and effect-only
   redirects. Ordinary detail request failures remain retryable.
4. `ViewErrorBoundary` contains active-view render failures without unmounting
   the header, navigation, or upload/reset controls. It offers retry and
   overview navigation, and resets on view, selected-user identity, or
   aggregate reference change. Worker loss on the active profile replaces a
   stale retry fallback with upload recovery.
5. Section views and the user profile download on demand. `routes/sectionViews.ts`
   wraps each view's `import()` in `lazySection` (`components/ui`), so the upload
   screen ships neither section code nor Chart.js. Each section shows an empty
   `status` region for 400 ms, then "Loading <section>…", and a failed download
   shows "Could not load <section>" with **Try again**. Unlike `React.lazy`, a
   failure is not cached: retrying or revisiting starts a new download, and
   render errors still reach `ViewErrorBoundary`. `useSectionPrefetch` downloads
   Overview while a report processes and the other sections one at a time when
   idle; sidebar hover or focus and a profile request download theirs early.
   Loading never changes navigation or history.

### Navigation and browser history

The report lives only in memory, so the app keeps its own browser history
instead of a router. [`ReportHistory`](../src/state/navigation/reportHistory.ts)
is the only code that calls the History API; components use
[`NavigationContext`](../src/state/NavigationContext.tsx).

- Each page has a hash address from [the route table](../src/state/navigation/routes.ts),
  such as `#/users` or `#/fleet-health`, which works under the GitHub Pages
  base path in a static export. The uploader has no hash.
- Logins never reach the URL, page title, or `history.state`. A user profile
  uses an opaque per-report number (`#/users/3`) mapped to the user in memory.
  `history.state.metricsViewer` holds only `{ report, entry, parent }`: the
  report's random ID (`MetricsContext` assigns one per upload), an entry
  number, and whether the previous entry is the page's parent. Every entry
  keeps the Next.js router's own `__`-prefixed keys; without them, Back
  reloads the page.
- Back and Forward move between the uploader, sections, and profiles. A page
  shows the report only when the entry's report ID matches the loaded one
  (`useIsReportShown`). Back to the uploader keeps the report in memory, so
  Forward returns to it. **Back to Users** calls `history.back()` when Users
  opened the profile, otherwise it replaces the entry, so no duplicates pile up.
- Opening or reloading an address without a report shows the uploader and
  corrects the address, as do entries of a replaced or reset report and
  unknown hand-typed addresses. An unknown profile number shows Users.
  Starting an upload forgets the previous report; **Upload new file** and
  **Return to upload** add an uploader entry.
- The page title names the section. Navigation focuses the main landmark and
  announces the new title politely, without stealing focus on startup. New
  pages scroll to the top; Back and Forward restore each entry's position
  after its content mounts. In-page section links scroll and focus without
  changing the address or history.
- Users search, filters, sort, and page are kept in memory per history entry,
  so returning from a profile restores the list without exposing its state in
  the address or `history.state`. `ReportHistory` owns these per-entry keys and
  scroll positions; replacing an entry or forgetting the report releases them.

## Code map and ownership

| Location | Responsibility |
|---|---|
| `src/app/` | App Router entry points and providers |
| `src/components/layout/` | Shell, navigation, router, typed standard-route registry |
| `src/components/features/` | Feature views, sections, companions, feature-only charts, CSS modules, and focused tests; route adapters import section views by file path through `routes/sectionViews.ts` so each downloads separately |
| `src/components/ui/`, `src/components/charts/` | Shared primitives, Chart.js visualizations and utilities; charts used by multiple features stay here |
| `src/state/`, `src/components/MetricsContext.tsx` | Navigation and browser history (`state/navigation/`), worker access/lifecycle, aggregate/loading/error/warning state |
| `src/hooks/`, `src/read-models/` | Upload and reusable interaction hooks; pure feature projections |
| `src/workers/`, `src/infra/` | Framework-free worker entry, typed client and messages; streaming parser and integrity checks |
| `src/domain/aggregation/`, `src/domain/calculators/` | Metric-family lifecycles and pure calculations |
| `src/domain/modelConfig.ts` | Curated model names, categories, vendors, normalization, aliases and unknown/empty detection |
| `src/types/`, `src/utils/` | Contracts and shared utilities |

About, AI Credits, Clients, and Models own their views in `features/about`,
`features/ai-credits`, `features/clients`, and `features/models`. Copilot App
Adoption shares `features/adoption`. Leadership Brief, its stylesheet, and its
participation chart live in `features/executive-summary`. Keep feature-only
companions with their views; see [test placement](ui-guide.md#component-tests).

| [Aggregate slice](../src/types/aggregatedMetrics.ts) | Owns |
|---|---|
| `overview` | Core stats, engagement, chat usage, executive summary |
| `users` | User summaries |
| `adoption` | Feature adoption and VS Code Agents window usage |
| `impact` | Agent, completion, edit, inline, ask, CLI, and joined impact; pull request summary |
| `languages` | Language stats, feature impact, generation and LOC series |
| `clients` | IDE stats/counts, plugin versions, telemetry warnings |
| `models` | Daily model usage and model breakdown |
| `cli`, `copilotApp` | Separate session, token, and adoption series |
| `ai` | Adoption phases, usage distribution, and credits |
| `productivity` | Surface reach, active user-days, attributed LOC, and overlap cohorts |

Executive Summary composes `overview` and `adoption`.

## Dependency boundaries

[ESLint](../eslint.config.mjs) enforces these rules for static imports and
static-specifier dynamic `import()` through `@/*`, `#domain/*`, and relative
paths. Computed dynamic imports are rejected in production modules.

- Main-thread/shared layers (`app`, `components`, `hooks`, `state`,
  `read-models`, `types`, `utils`, shared `domain` helpers outside
  `aggregation/` and `calculators/`, and non-entrypoint `workers` modules)
  cannot import parsing/aggregation implementations (`domain/aggregation/*`,
  `domain/metricsAggregator`, `domain/metricsParser`) or the `workers/metricsWorker`
  entrypoint. They may only `import type` from `domain/calculators/*`.
  `infra/*` is not available at runtime; only non-entrypoint worker
  client/contract modules may import its types.
- Production `domain`, `infra`, `utils`, and `workers` stay framework-free
  (no React, Next.js, JSX, or imports up into UI, hooks, state, or read models).
  `domain` and `utils` also cannot import `infra` or `workers`; `infra` cannot
  import `workers`.
- Shared UI and charts cannot import features, layout routes, or `app`.
  Read models depend on grouped contracts and pure domain helpers; worker
  implementations depend on `infra` parsing, domain aggregation/calculators,
  and message contracts. Tests may use lower-level fixtures and characterization
  helpers.

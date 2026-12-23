# Client metrics and reporting quality

Use this guide for Client Analysis, Fleet Health, client identity, and
telemetry inputs. For changes to the individual calendar or day dialog, see
[user profiles](user-profiles.md#reporting-quality).

## Client model traffic

- Optional `totals_by_client` preserves absent/null versus an empty array, raw
  client/model IDs, and future selection modes. The parser validates counts
  and token averages and interns IDs. Requests are model calls, not prompts;
  zero reported sessions do not imply no traffic.
- The [worker calculator](../src/domain/calculators/clientTrafficCalculator.ts)
  exposes period/daily traffic, reported-record coverage, distinct users with
  positive requests, sums of reported sessions, and model/selection-mode
  breakdowns. Recompute token averages from summed tokens divided by requests;
  no requests means null. User details retain traffic and compute the same
  summaries on demand.
- Traffic never enters legacy IDE, CLI, App, interaction, or LOC totals or
  feature flags. Add clients with positive requests, sessions, or tokens to
  `clients_used` alongside historical clients; zero-only rows do not imply use.
  The worker picks the legacy interaction-based `top_client` first, including
  CLI prompts/usage fallback. Otherwise use the largest sum of positive
  requests per trimmed client ID, breaking ties lexically. Session/token-only
  traffic cannot establish a primary client. The profile header and Users
  table consume that same result.
- Client Analysis shows a separate sortable traffic table with coverage counts
  and observed dates. Distinguish unavailable from reported-empty. Its traffic,
  client-user, and engagement tables paginate independently at 10 rows and
  reset on sort or data changes, using the same controls as Fleet Health.

## Client identities and Copilot App evidence

Keep metric identities distinct. Some views [join the App aliases for display](adoption-and-impact.md#overview-reach),
not in the source counters. Client icons are not identity keys: OpenCode,
Claude Code, and Codex use MIT-licensed vendor SVGs; Slack uses a CC0 SVG.
GitHub Desktop/Mobile use Primer device icons and Web uses the GitHub mark.
App/SDK/Cloud Agent use Copilot icons, Agentic Workflows uses `workflow-16`,
and Code Review uses `code-review-16`. See [icon attribution](icon-attribution.md)
and [chart styling](ui-guide.md#charts).

### Copilot App evidence

[`clientActivityEvidence.ts`](../src/domain/clientActivityEvidence.ts) separates
presence from activity. Before defaulting flags or synthesizing IDE rows,
the parser preserves the reported App flag and positive `copilot_app` IDE
evidence. A reported flag (including `false`) or dedicated totals contributes to
App source coverage; missing/null fields do not.

- A zero-only App totals object or feature row is evidence for adoption and can
  show the day pill, but does not by itself establish client reach or a local
  working pattern. The day usage card needs dedicated totals.
- Positive `github_app` or `copilot_app` traffic counts toward reach and local
  working patterns without implying adoption or a day pill.

## Telemetry and version-gap inputs

Optional `client_telemetry_present` is `boolean | null`; optional
`usage_metrics_requirements` is `{ met: string[]; unmet: string[]; unknown: string[] } | null`.
Older exports can omit either field. Preserve absence, null, false, and
reported empty arrays without defaults. Require all three string arrays if
the object is present and reject invalid shapes with a field-specific warning.
Raw identifiers (including unfamiliar values like `1.138.0:`) keep spelling,
order, and duplicates without a closed catalog. Missing/null is unavailable,
not false or zero. True is not proof of completeness; false is not inactivity
or a diagnosis. See the [announcement](https://blog.github.com/changelog/2026-11-05-usage-metrics-api-flags-telemetry-and-version-gaps/)
and [API reference](https://docs.github.com/en/enterprise-cloud@latest/copilot/reference/copilot-usage-metrics/copilot-usage-metrics).

## Fleet Health

[`clients.reportingQuality`](../src/domain/calculators/reportingQualityCalculator.ts)
is worker-owned; the Client Versions read model projects it. Count distinct
user IDs affected anywhere in the uploaded period independently for explicit
false telemetry and nonempty `unmet`. Daily counts and per-component
unmet/unknown counts also deduplicate IDs independently. Don't add overlapping
categories, components, or daily counts to obtain period uniques. Unknown means
unverifiable, not below minimum; missing requirements don't create unknown
failures.

- The trend covers the [full report window](architecture.md#architecture-invariants),
  with signal-specific gaps on unreported days and zeros only when the signal
  is reported. Use separate record-level coverage for telemetry and
  requirements, not licensed seats.
- All [Fleet Health tables](../src/components/features/client-versions/FleetHealthView.tsx)
  paginate independently at 10 rows, reset on sorting/data changes, and
  have no show-all controls. Affected-user pagination also resets on filter
  changes (Missing telemetry / Below minimum / Either). Link to existing
  profiles and show distinct issue dates, unmet components, and the latest
  observation per issue. Missing telemetry is user-level, never assigned to
  an IDE. Global Users filters are outside this slice.
- In the sortable requirements table and affected-users unmet-component column,
  use canonical IDE names and framed icons for known prefixes, with raw IDs
  underneath. Keep extension suffixes and IDEs separate; show unknown IDs as-is
  without a guessed icon. Display aliases don't merge rows, counts, or sort
  keys. Match the Users table's frame and small body typography; use Primer
  status pills for issue types.
- Release metadata is a separate comparison, not API minimum-requirement
  evidence. The VS Code and JetBrains metadata in `public/data/` is context,
  not primary metrics. VS Code uses Copilot Chat versions bundled with stable
  builds and their update-service timestamps; the 20-version rolling window
  limits historical classification.
- Use the [October 6, 2026 guidance](https://blog.github.com/changelog/2026-10-06-update-your-ide-to-restore-agent-activity-in-copilot-usage-metrics/)
  only in a collapsed, explicitly historical Fleet Health fallback when
  neither API signal is reported. The guidance supplies IDE baselines, not
  plugin baselines or affected lower bounds. The [calculator](../src/domain/calculators/clientTelemetryCalculator.ts)
  deduplicates users per observed version (including zero-activity server-side
  IDE rows) and excludes CLI-only users. Historical observations don't prove
  current faults. Retain raw IDE versions for this fallback; don't infer
  upgrades from them in ordinary profiles.

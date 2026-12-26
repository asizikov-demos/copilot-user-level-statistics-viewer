# Users, profiles, and day details

Use this guide for user-facing drill-downs. See
[architecture](architecture.md#aggregation-and-selected-user-details) for
what the worker retains and computes on demand, and
[client metrics](client-metrics.md) for what the report signals mean.

## Users table

- Search by username and intersect the search with active filter groups.
  Within the client and feature groups, match any selected value; an empty
  selection leaves its group unrestricted. Use searchable Primer multi-select
  panels, with client icons. Client options combine historical and
  server-traffic usage and deduplicate canonical aliases. Group `github_app`
  and legacy `copilot_app` under Copilot App, matching either source without
  changing raw identities. Distinct clients with the same icon stay separate.
- Sort option labels alphabetically with letter-prefixed names first,
  digit-prefixed names next, and other prefixes last; sort embedded numbers
  naturally. Anchors show at most two selected labels followed by `...`,
  with the full selection in the accessible name and tooltip.
- **Server Side Only Telemetry** matches users with at least one uploaded
  record with `client_telemetry_present: false`, even if others are true.
  Missing/null don't qualify. It intersects with the other filters; changing
  it resets paging and Clear resets it. Only explicit `true` qualifies for
  the Local BYOK filter (see [Local BYOK](#local-byok)).
- Use 200 rows per page and retain profile links. Responsive columns use
  container width, not viewport width (sidebars reduce usable space): hide
  Days Active, Cloud Agent, and Code Review below 100rem (1600px) and Features
  Used below 80rem (1280px). Follow the [shared table rules](ui-guide.md#tables).

## Calendar and availability

The [calendar calculator](../src/domain/calculators/activityCalendarCalculator.ts)
uses logarithmic intensity from root interactions + generations + acceptances +
CLI prompts relative to the user's busiest legacy day. Positive requests,
sessions, or tokens make a traffic-only date level 1; overlapping traffic
doesn't inflate legacy shading. Missing/null/zero-only traffic doesn't
establish activity. The header counts distinct positive-level dates,
independently of the user summary's uploaded-date `days_active`.

Omit unreported customizations, wholly unavailable VS Code Agents window
sections, and empty feature/client/language/model breakdowns. Explicit zeros
remain visible; navigation links only to rendered sections. The shared inline
`FeaturesUsed` row takes caller-owned labels and usage evidence in summary
and day views. Retain ordinary profile plugin/CLI version tables; don't
infer IDE upgrades from historical versions.

## Reporting quality

- Keep detached optional telemetry/requirements in compact `UserDayData`.
  The worker computes `UserDetailedMetrics.reportingQuality`; read models
  project the selected date. Calendar server icons mark explicit false,
  without changing activity shading, intensity, or active-day counts.
  The legend counts distinct server-side-only dates and telemetry coverage
  across uploaded dates for that user, not over the full displayed range.
  Deduplicate dates: any false observation marks the date even if another
  observation reports true. Deduplicate requirements by exact component and
  status without merging IDE and extension identities.
- Hover/focus previews show the date, telemetry availability, independent
  below-minimum and unknown counts, at most three affected component
  observations, and an overflow count. Clicking, keyboard activation, and
  tapping still open day details. True is not proof of completeness and
  false doesn't establish a cause.
- The day dialog shows only that date's Received / Missing / Not reported
  telemetry and Meets minimum / Below minimum / Unknown component
  observations. Null/omitted requirements are unavailable; empty arrays mean
  no listed components, not all passed. Don't include October inference,
  period totals, or a separate profile reporting-quality section. Navigation
  updates the evidence; switching users closes/resets the dialog and preview.

## Activity by Client

Use one section with Interactions / Reported sessions / Model requests; offer
traffic measures only when traffic is reported. Default to the first positive
measure in that order, falling back to interactions for all-zero data. Manual
switching stays available. Model requests are model calls, not prompts or user
interactions. Daily grouped traffic bars cover the full report range; keep
reported zeros, use null for missing days, and never backfill with legacy
interactions.

Join client IDs across legacy activity and server traffic for the table,
including traffic-only clients. Combine `github_app` and legacy `copilot_app`
into one App row and one series per daily traffic measure; raw identities
don't change. Show all available measure columns, use **Not reported** for
unavailable values, and paginate 10 clients per page. Session totals only include reported user-days, aren't
deduplicated across clients/days, and aren't added to legacy CLI/App counts.
Version history shows sampled versions (not support status) in five-row pages.

## Summary measures and Usage Profile

- Keep all three distribution tiles visible. Clients and Models independently
  offer Interactions / Model requests; default to positive legacy/assumed
  interactions first (including CLI prompts for Clients), then positive
  requests, then interactions for all-empty data. Keep manual choices for the
  current user and reset on user change. If the selected distribution has no
  positive finite values, show the shared empty state rather than a doughnut;
  don't hide the selector.
- Client requests use `totals_by_client[].request_count`; model requests
  sum its `totals_by_model` across clients and selection modes. Use compact
  selectors in a row with stable Clients / Models titles; Languages shows
  its fixed Generations measure in the same row. Provide visually hidden
  accessible selector labels and print the selected measure as text.
  Use the selected measure's units; never mix requests and interactions.
- The Usage Profile radar uses worker-aggregated model requests for GitHub
  Web, Code Review, Cloud Agent, and App & CLI (`github_app`, `copilot_app`,
  `copilot_cli`); Agent Mode and Completions use interactions. Tooltips state
  the units. Keep request axes unplotted when no client traffic was reported.

## Model and day breakdowns

- **Activity by Model and Feature:** default to client-side interactions,
  falling back to server-side model requests when only that source has
  activity. Worker-prepared request series sum across clients and selection
  modes over the full range, with gaps on unreported days. The server-side
  disclosure shows requests and prompt/output tokens by model, client, and
  selection mode. Include model/client icons, paginate the table, and reset
  manual source selection on user change.
- **Day dialog:** client and model tables independently choose Legacy
  activity / Model requests. Prefer positive legacy activity, then positive
  day-local requests from `totals_by_client`. Client legacy detection uses
  recorded/assumed interactions and CLI prompts; the legacy language/model
  table uses its generation, acceptance, and LOC counters. Request rows keep
  client/model selection mode and token detail without inventing feature or
  language attribution. The client doughnut follows the client selector and
  includes request-only activity. Show an explicit empty state for a missing
  selected measure and keep reported zeros visible. Day client tables page
  at five rows and model tables at ten. Reset manual choices when reopening
  or changing date/user. Selector arrow keys must not navigate dates.

## Agent activity and customizations

- Profile agent activity uses dedicated CLI/App/VS Code Agents window totals,
  not feature interactions. Don't deduplicate sessions across surfaces or
  equate prompts and messages; keep tokens separate, unreported counts null,
  and explicit zeros visible. The VS Code Agents window is not editor Agent
  Mode. See [calculator](../src/domain/calculators/agentActivityCalculator.ts).
- Third-party agent interactions from `totals_by_3rd_party_agent` are
  aggregated by ID and day for the user. If entries are reported, show a
  separate full-range daily chart below native agent activity; don't add
  these counts to Copilot interactions or LOC.
- Customization totals sum reported daily `distinct_*_use_count`, not
  period-wide uniques or item-list lengths. Missing/null is unavailable;
  empty lists and explicit zero counts are reported zeros. Item lists are
  top-five observations per record; don't reconstruct hidden `other`/`custom`
  names. `interaction_count` takes precedence over
  `user_initiated_interaction_count`, even for zero; supplied counts must be
  nonnegative safe integers. Names without counts are valid, but the affected
  item/category interaction totals, invoked days, and averages are unavailable.
  Invoked days are distinct dates with positive counts; zero-only averages
  are undefined. MCP events are connection attempts, not tool calls.
  Day details use day-local counts independent of CLI sessions. Customization
  item tables paginate at five rows. See [calculator](../src/domain/calculators/cliCustomizationCalculator.ts)
  and [tests](../src/domain/calculators/__tests__/cliCustomizationCalculator.test.ts).

## Local BYOK

Preserve missing, null, and false on a day. User summaries OR reported flags
only; profile/day labels and the Users table filter indicate usage only for
explicit `true`. Don't infer it from a [model provider label](model-metrics.md#custom-model-providers).

## Pull requests

Use the worker-computed Copilot Review Coverage card: the share of the user's
merged PRs that had a Copilot review, supporting totals, distinct report days,
and weekly stacked bars of merges with and without Copilot reviews. Keep
reported zeros distinct from unreported weeks. Show the day card only when
`pull_requests` is reported for that day. See the
[organization Impact rules](adoption-and-impact.md#impact-pull-requests-and-languages).

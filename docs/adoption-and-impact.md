# Adoption and impact metrics

Use this guide for changes to Overview, Copilot Adoption, Impact, Language
analysis, and the Leadership Brief. Keep reach, sessions, interactions, and
attributed LOC separate; see [client traffic](client-metrics.md#client-model-traffic)
for the model-call source.

## Overview reach

Overview keeps its billing/activity header, followed by Copilot working
patterns and two reach lenses linking to Clients and Copilot Adoption. Both
lenses use all distinct uploaded users as the denominator, not licensed seats
or the narrower feature-adoption population. The former standalone engagement
and Chat charts are not rendered here; their underlying aggregates remain.

- `overview.clientReachData` ranks distinct users per client from finalized
  `clients_used` summaries: active historical IDE rows, CLI/App usage signals,
  and positive client traffic, without adding the counters. Join server
  `github_app` and legacy `copilot_app` for display before deduplicating users,
  as in [profile client activity](user-profiles.md#activity-by-client). Other
  IDs remain distinct; don't change stored client IDs or source counters.
  Preview the top six, not an additive total. Unreported traffic is explicitly
  unavailable; coverage of uploaded records does not establish completeness.
- The workflow lens reuses feature-adoption counts for completions, editor Agent
  Mode, Ask, Plan, code review, and coding agent. CLI/App reach remains on the
  client side; other workflows remain in Adoption.

## Copilot working patterns

The [engagement/adoption lifecycle](../src/domain/aggregation/engagementAdoptionAggregation.ts)
owns `overview.workingPatterns`. The [calculator](../src/domain/calculators/workingPatternsCalculator.ts)
keeps per-user evidence flags and a set of four local surfaces:

| Pattern | Evidence |
|---|---|
| Assistance | Completions and non-Agent Ask/Inline/Edit/Plan activity, not generic Chat flags or root generations |
| Local agents | Editor Agent Mode, CLI, App, and VS Code Agents window from explicit flags, active dedicated totals/feature rows, or recognized positive client traffic |
| Delegated workflows | Cloud-agent resolver, active/passive code-review flags, or positive `cloud_agent`, `code_review`, or `agentic_workflows` client traffic |

These overlap: don't assign a stage, score, or exclusive cohort. For the
two-or-more count, deduplicate surface types across days; don't count IDEs,
models, agents, or concurrent sessions. Local + delegated is a same-user intersection
anywhere in the [report window](architecture.md#architecture-invariants).
Use all distinct uploaded users for percentages. Unknown clients and zero-only
rows alone do not establish a pattern. Feature evidence can include assumed
completion interactions or nonzero signed LOC.

Report source availability separately, not as completeness. Parser provenance
captures reported sources before flag defaults/synthetic rows and distinguishes
[App presence and activity](client-metrics.md#copilot-app-evidence). Delegated
reach and its intersection default to null if neither cloud/review flags nor
client traffic are reported, unless positive evidence establishes the relevant
count (for example via the legacy coding-agent resolver). With reported
sources, zero is zero. Disclose users without pattern evidence without
calling them inactive. This measures observed breadth, not orchestration or
causal productivity.

## Copilot App and VS Code Agents window

- Copilot App Adoption retains the former CLI page's adoption trend, daily
  users, sessions, tokens, and model usage charts under the `cliAdoption`
  navigation key. App series come from `totals_by_copilot_app` and App usage
  signals; the App model breakdown only uses `copilot_app` feature
  interactions. CLI aggregates stay separate. Daily model charts use canonical
  catalog names and fall back to the reported identifier for uncatalogued models.
- Adoption trend charts (User, App, Fusion) show daily bars only. A user is
  "first seen" on their first active day in the report, so earlier use is
  invisible and the seen-earlier share tends to rise as the window progresses.
  Don't present that share as retention. Average over days with activity.
- App repeat use comes from the worker's
  [calculator](../src/domain/calculators/repeatUsageCalculator.ts): days active
  per user and distinct users per full seven-day block, aligned to the report
  end. Users first seen in the last seven days have had less than a week to
  return, so show them separately and exclude them from the came-back share.
  The days-of-use chart also exposes both cohort counts per bucket as text
  for screen readers.
- VS Code Agents window is separate from editor Agent Mode. Keep optional
  flags and counts null or absent when unreported. The
  [calculator](../src/domain/calculators/vscodeAgentUsageCalculator.ts) counts
  active users via explicit flags and deduplicated IDs, exposes field-level
  coverage against uploaded user-days, and totals sessions and messages
  independently. Don't add these metrics to generic client, interaction, LOC,
  or Agent Mode rollups. See also [profile agent activity](user-profiles.md#agent-activity-and-customizations).

## AI Adoption Phases

Phase 0's display label is **Chat-first users**; the API's `No Cohort` value and
phase number aren't rewritten. These active users fell below the qualifying
threshold (usage on at least two days in the 28-day period), not necessarily
because they used chat alone. App feature counts describe observed use, not
that phase threshold. Keep [version-specific cohorts and definitions](data-format.md)
when a report spans the v1/v2 transition.

## Impact, pull requests, and languages

- Impact and user details have no separate Edit Mode Impact chart. Include
  Edit Mode data in the combined impact totals.
- Copilot Impact opens with reporting coverage and a Pull Requests card:
  sum created, merged, merged with a Copilot review, and Copilot reviews from
  `pull_requests` per user-day. Show Copilot-created counts as sublabels.
  Copilot reviews can exceed user reviews; do not present them as a share of
  user reviews. The [profile and day cards](user-profiles.md#pull-requests)
  use different denominators.
- Language normalization is uploaded-period activity, not weekly rates or
  productivity rankings. Observed users are distinct IDs with a language-feature
  entry (including zero activity) and can overlap across languages.
  Generation shares include all rows, even unknown languages and rows on
  other pages. A zero denominator is undefined; sort by unrounded values.
  See [aggregation](../src/domain/aggregation/languageAggregation.ts) and
  [tests](../src/domain/aggregation/__tests__/languageAggregation.test.ts).

## Leadership Brief

The worker derives the Brief from finalized user summaries and daily
engagement. Its span is observed dates only: gaps remain unreported and
weekday means use recorded dates. Feature reach uses observed users and
allows overlap. Credits normalize missing values to zero, retain signed
totals, and suppress concentration shares when a user total is negative or
the overall total is nonpositive. Root LOC totals stay signed.

Show upload warning limitations even if the banner is dismissed; clear them on
reset/re-upload. Keep the Brief print-stable without expandable content,
controls, or app chrome. It doesn't measure license utilization, shipped
code, financial ROI, or causal productivity. See [calculator](../src/domain/calculators/executiveSummaryCalculator.ts),
[tests](../src/domain/calculators/__tests__/executiveSummaryCalculator.test.ts),
and [view](../src/components/features/executive-summary/ExecutiveSummaryView.tsx).

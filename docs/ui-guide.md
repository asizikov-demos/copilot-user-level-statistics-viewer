# UI conventions

Follow [AGENTS.md](../AGENTS.md) for Primer-first components, token-only
colors, and the no-show-all rule. Follow the [architecture boundaries](architecture.md#dependency-boundaries)
when deciding what belongs in shared UI or a feature.

## Primer, tokens, and theming

- Use Primer for form controls, navigation, dialogs, feedback, and labels.
  Store semantic roles/variants, not Tailwind classes, in metadata.
  `BaseStyles` owns text, fonts, and links; use Primer `Link` for links.
  Import experimental components only via local `EmptyState` and
  `SkeletonText` wrappers.
- Style Primer using props, wrappers, or token-based CSS Modules. Unlayered
  Primer/CSS Module styles outrank Tailwind layers; reserve Tailwind for
  layout, spacing, and print. [`globals.css`](../src/app/globals.css) imports
  only `@primer/tailwind-config/color` from the Primer preset, disabling the
  default color palette without resetting spacing, typography, or other theme
  settings. Use semantic utilities (`text-default`, `text-muted`, `bg-muted`,
  `border-default`) and `var(--token)` values for unmapped rings/outlines.
  ESLint runs the Primer plugin and rejects palette/arbitrary-hex strings
  in production `src/app` and `src/components`. Use the Primer breakpoints
  configured in `globals.css`, not Tailwind defaults.
- `AppThemeProvider` starts in Light for deterministic static export, then
  restores the saved Light or GitHub Dimmed choice. The toggle works before
  upload. Both stylesheets are bundled; changing theme updates the root,
  Primer context, and Chart.js token cache/defaults without remounting views.
  The provider calls `refreshChartTheme` in `chartTheme.ts`; `chartSetup`
  subscribes when Chart.js loads, so the shell never imports Chart.js.
  `BaseStyles` and Tailwind share Primer's system font stack.

## Navigation

The desktop sidebar is fixed under the app header and full-width report bar,
flush with the left edge and extending to the bottom. Its bottom control
toggles labels and an icon rail with accessible names and tooltips; content
follows its width. Below 63.25rem width or 42rem height, use the header's
navigation menu so every destination stays reachable without sidebar
scrolling. The right-hand section index is independent.

## Tables

- Keep group disclosures, row details, and metric-detail column toggles.
  `MetricsTable.pageSize` owns independent paging, reset on data/order or
  page-size changes. Language tables use 10 rows. See [users and profiles](user-profiles.md),
  [Fleet Health](client-metrics.md#fleet-health), and
  [Client Analysis](client-metrics.md#client-model-traffic) for their page sizes
  and reset rules.
- `TableCard` owns the bordered `bg-default` surface, title/description,
  optional compact `headerActions`, full-width `toolbar`, and `footer`.
  Callers own search/filter controls and counts in the toolbar; external
  paging composes `TablePagination` in the footer. Explorer keeps 20-row pages
  and inline details. Explorer and Users display the range for a single page,
  hide unnecessary navigation, and replace empty tables with contextual empty states.

## Charts

Use the [chart instructions](../.github/instructions/charts.instructions.md)
for registration, options, datasets, ranges, and the approved exceptions to
Primer's bar/line/area guidance. They also apply to feature-owned charts. In
particular:

- [Chart theme](../src/components/charts/utils/chartTheme.ts) reads Primer
  tokens with static Light fallbacks for prerender/tests. Token-based canvases
  and HTML legends subscribe to Primer's `useTheme` and include `colorScheme`
  in color/configuration memos so theme changes don't reset filters.
- Canonical client and language brand chart palettes are explicit exceptions.
  Use `getIdeColor` in [ideMetadata.ts](../src/utils/ideMetadata.ts) across
  organization/profile/day views and measures. Hues are stable, not rank-based;
  unknown clients use gray. App aliases share the active Primer foreground for
  contrast in both themes but remain separate metric identities. Don't recolor
  icons or change original names.
- Client bar comparisons have opt-in **Show client patterns** with matching
  chart/legend textures and keyboard-operable bar-series visibility buttons.
  Six repeating motifs supplement names and numeric breakdowns; they aren't
  unique IDs. Doughnuts use solid colors and client icons, without pattern
  controls.
- Every standalone doughnut uses `CompositionChartCard` (shared
  `ChartContainer` + `CompositionChart`) for headings, spacing, controls,
  and empty states. `CompositionChart` shows at most the top four slices
  plus expandable Other, with values/shares in an HTML legend. Labels stay on
  one line, preserving both ends when truncated; hover or focus a truncated
  label to read its full name. Callers own
  data preparation, selector state, and units; keep controls available even
  for empty selections. Hide the center total for overlapping populations:
  the sum is not a unique-user count.

## Component tests

Keep focused tests with their feature; use `src/components/__tests__/` for
cross-feature integration and Primer smoke tests. DOM tests opt into jsdom;
the Vitest config inlines `@primer/*` and shared setup supplies polyfills.
Stub `matchMedia` as needed. Use Testing Library and query by role, name,
label, or text. Assert semantic roles, text, or attributes rather than markup
or CSS classes; add a comment if a class is itself the behavior under test.
Use `react-dom/server` only to test prerendered output. Banner renders
actions in both responsive layouts.

Build test data with typed [factories](../src/__tests__/factories) for records,
user days, totals rows, and aggregates. Pass values the test relies on as
overrides; local helpers should only name scenarios on top of them.

## Browser smoke test

Stop `npm run dev` first. The browser test is separate from `npm run test:run`:

```sh
npm run build
npx playwright install chromium --only-shell
node --test scripts/tests/upload-dashboard.mjs
```

It serves the GitHub Pages export locally and uploads a synthetic report in
Chromium. CI's required `build` job runs it on pull requests.

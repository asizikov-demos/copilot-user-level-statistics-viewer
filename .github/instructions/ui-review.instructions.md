---
applyTo: "src/app/**,src/components/**"
excludeAgent: "cloud-agent"
---

# UI Review: Reuse and Consistency

UI conventions are in `AGENTS.md` and `docs/ui-guide.md`. Chart conventions are in
`.github/instructions/charts.instructions.md` and also apply to charts under
`src/components/features/`.

## Reuse

- When a change adds a component, wrapper, hook, or helper, check whether
  `src/components/ui`, `src/components/charts`, `src/hooks`, `src/utils`, or a
  sibling feature already has one that does the job. If so, suggest it and link
  to the existing file.
- Suggest extraction only when the behavior is shared. Similar-looking JSX,
  spacing, borders, class names, or field shapes alone do not justify it.

## Consistency with sibling views

- Compare a changed view, table, or chart with its closest siblings: the same kind
  of chart or table in the same feature, or the same metric in another view.
- Check only the behavior the change touches:
  - tooltips, including zero values, units, and totals
  - zero, empty, loading, and unavailable states; "not reported" is not zero
  - sorting, filtering, and pagination, including when they reset
  - responsive layout
- Name the sibling file and the specific difference.

## When to comment

- Comment only on behavior this pull request adds or changes. Unchanged code is
  evidence, not a review target, and moved or renamed code is not new.
- State the concrete effect on users or maintainers and a fix that works with the
  existing code.
- Respect differences that the pull request, code, or docs explain as intentional.
- Skip lint findings, speculation about future callers, and minor notes.

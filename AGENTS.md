# Copilot Session Context

## Project Overview

Next.js App Router single-page application. TypeScript, Tailwind CSS, Chart.js for visualization. Static export only (`output: 'export'`) — no SSR, no API routes. Deployed to GitHub Pages. See `docs/project-overview.md` for full architecture, data flow, and code organization.

## Critical Architecture Constraint

All parsing and metrics aggregation should run in a **Web Worker** via the `parseAndAggregate` flow — avoid persisting raw metrics on the main thread. The worker is pre-bundled via esbuild (`scripts/build-worker.mjs` → `public/workers/metricsWorker.js`). The `build:worker` step runs automatically before `next build` and `next dev`.

## Development

Stop `npm run dev` before running `npm run build` because both use `.next`.

## UX Patterns

- **Pagination** for long data tables: choose a page size appropriate to the table; do not add show-all row actions. Group disclosures and row/column details remain separate.

## UI Conventions

- **Primer components first** (`@primer/react`, `@primer/octicons-react`); reach for custom markup only when no Primer component fits. Experimental Primer components are imported only through one local wrapper each (`src/components/ui/EmptyState.tsx`, `SkeletonText.tsx`).
- **Token-only colors.** Use Primer token utilities (`text-default`, `bg-muted`, `border-default`, ...) or `[var(--token)]` values. Tailwind stays for layout, spacing, and `print:`. Both Light and GitHub Dimmed themes must remain supported.
- **Palette guard.** ESLint rejects Tailwind palette color utilities (`bg-blue-500`) and arbitrary hex classes (`bg-[#fff]`) in `src/app` and `src/components`; the Primer ESLint plugin also runs (see `eslint.config.mjs`).
- **Primer overrides.** Primer CSS is unlayered and beats Tailwind utilities, so style Primer components via props, wrappers, or CSS Modules.
- **Chart-type exceptions.** Pie/doughnut (via `CompositionChart`) and the user Usage Profile radar are documented exceptions to Primer chart guidance; do not add new ones. Chart colors come from `chartTheme`/`chartColors` (see `.github/instructions/charts.instructions.md`).

## Workflow Conventions

- Scan/audit tasks are **read-only** — no surprise code changes

## Git Workflow

- **Post-merge cleanup** (user says "merged", "pr merged", or similar) — execute immediately, no confirmation needed
- **Branch cleanup and rebasing** — execute immediately
- **Branch creation, commits, and PR creation** — only after the Commit Gate below is satisfied
- **Procedures** for branches, commits, PRs, and visual walkthroughs live in the `git-workflow` skill (`.github/skills/git-workflow/SKILL.md`). In an app worktree session, stay on the session's branch.

### Commit Gate

Do NOT create branches, commits, or PRs automatically after completing code changes. When the implementation work is done, use the `ask_user` tool to ask whether the user wants to proceed with commits and PR creation. Only proceed if they confirm.

Exception: if the user's original prompt explicitly requests commits/PR (e.g., "…create atomic commits and PR"), skip the confirmation and proceed directly.

### Pre-Commit Validation

Validate changes according to their scope:

- **Application logic or non-trivial source changes** — run a read-only code-review sub-agent, then `npm run build && npm run lint && npm run test:run`.
- **Test-only changes** — run the affected tests and, if needed, `npm run typecheck` or a build to cover changed contracts.
- **Configuration changes** — validate the changed configuration and run only directly affected checks.
- **Documentation-only changes** — no application validation is required unless documentation checks exist.

Use `npm run typecheck` for a standalone type check; it generates the required Next.js types without running a build.

If a validation fix changes application logic, repeat the code review. After validation, follow the Commit Gate before committing, pushing, or creating a PR.


<!-- github-knowledge-base-start -->
## Knowledge Base

### Purpose

This repository uses the Knowledge Base at [https://github.com/asizikov-demos/copilot-user-level-statistics-viewer](https://github.com/asizikov-demos/copilot-user-level-statistics-viewer) on branch `main`.

### Required behavior

1. Before changing code, read `docs/index.md` from that branch.
2. Use the index to open only the knowledge files relevant to the task.
3. If the index is unavailable, stop and report that the Knowledge Base could not be loaded.

### Source of truth

Generated knowledge tracks the code. When the knowledge and code disagree, trust the code.
<!-- github-knowledge-base-end -->

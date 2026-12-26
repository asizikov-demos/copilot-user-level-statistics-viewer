---
description: Weekly dependency audit — find vulnerabilities and outdated packages, apply updates, and open a PR.

on:
  workflow_dispatch:
  schedule: weekly on monday
  skip-if-match:
    query: 'is:pr is:open in:title "[deps]"'
    max: 1

permissions:
  contents: read
  actions: read
  pull-requests: read
  copilot-requests: write

concurrency:
  group: dependency-audit
  cancel-in-progress: false

strict: true
engine:
  id: copilot
  model: sonnet
network: defaults

runtimes:
  node:
    version: "22"

tools:
  edit:
  bash: ["npm:*", "node:*", "npx:*", "cat:*", "jq:*", "git:*"]
  github:
    toolsets: [repos, pull_requests]

safe-outputs:
  create-pull-request:
    title-prefix: "[deps] "
    labels: ["dependencies", "automated"]
    reviewers: ["copilot"]
    draft: true
    expires: 14d

timeout-minutes: 30

steps:
  - name: Checkout
    uses: actions/checkout@v5
    with:
      persist-credentials: false

  - name: Install dependencies
    run: npm ci
---

# Weekly Dependency Audit

Perform a full dependency audit, apply safe updates, and open a pull request.

## Assessment command protocol

- Run each assessment as a separate shell tool call using exactly
  `npm audit --json` or `npm outdated --json`. Save their JSON tool outputs with
  the provided edit/write tool as `/tmp/gh-aw/agent/npm-audit.json` and
  `/tmp/gh-aw/agent/npm-outdated.json`.
- Do not wrap these calls in directory creation, output redirection, exit-code
  assignments, `exit`, `|| true`, or other commands. Every operation in a
  compound command needs separate permission; an allowed npm command does not
  authorize the rest of the shell expression.
- Exit code 1 can mean vulnerabilities or outdated packages were found, not
  that the command was blocked. Read each saved report in a separate `cat`
  call and inspect its JSON before classifying the result.
- If an assessment is accidentally wrapped and denied, retry only the
  corresponding exact standalone command once. Do not switch to offline mode
  or infer a network failure from a tool denial.
- If a standalone call is denied, report `missing_tool` with reason `security` and
  `report_incomplete` with the exact denied command. Stop without dependency
  changes or a PR. Invalid JSON or an npm registry/error response is also an
  incomplete assessment, never evidence that dependencies are up to date.

## Phase 1 — Assess

1. Run `npm audit --json` and save the output. Identify all vulnerabilities grouped by severity (critical, high, moderate, low). For each vulnerability, note whether it affects a **production** dependency or a **dev-only** dependency.
2. Run `npm outdated --json` and save the output. Identify all outdated packages, noting which have **major** version bumps vs minor/patch.
3. If there are **no** vulnerabilities and **no** outdated packages, call `noop` with the message "All dependencies are up to date and no vulnerabilities found." and stop.

## Validation and commit protocol (Phases 2–4)

Use the current `HEAD` as the baseline for each phase's update and each
individual major upgrade. It includes any earlier successful update commits.
After the update command, before building or linting, run
`git diff --exit-code HEAD -- package.json package-lock.json`.

- Exit code 0: Neither file changed. Record the attempt as a no-op and move on
  without building, linting, or committing.
- Exit code 1: At least one file changed. Run `npm run build` and `npm run lint`.
  If both pass, create the phase's atomic commit containing only
  `package.json` and `package-lock.json`. If either fails, restore both files
  to the baseline with `git restore --source=HEAD --staged --worktree -- package.json package-lock.json`,
  record which checks failed, and move on.
- Any other exit code or a denied comparison: Report the comparison failure as
  an incomplete run and stop without opening a PR. Do not assume the files
  were unchanged.

## Phase 2 — Fix vulnerabilities

1. First run `npm audit fix --dry-run` to check if any non-breaking fixes are available. If no fixes would be applied, skip to Phase 3.
2. If fixes are available, run `npm audit fix` (without `--force`).
3. Follow the validation and commit protocol with commit message
   `fix(deps): resolve npm audit vulnerabilities`, then continue to Phase 3.

## Phase 3 — Update minor and patch versions

1. Run `npm update` to apply all semver-compatible (minor + patch) updates.
2. Follow the validation and commit protocol with commit message
   `chore(deps): update minor and patch dependencies`, then continue to Phase 4.

## Phase 4 — Major version updates (one at a time)

For each outdated package that has a **major** version update available (from the Phase 1 assessment):

1. Run `npm install <package>@latest` for that single package.
2. Follow the validation and commit protocol with commit message
   `feat(deps): update <package> to v<new-version>` before attempting the next
   package. Record any skipped upgrade and its actual reason for the PR description.

## Phase 5 — Create the pull request

If **any** commits were made in Phases 2–4, create a pull request:
- **Title**: `Weekly dependency update — <date>`  (use today's date in YYYY-MM-DD format)
- **Body** must include all sections below. Use **markdown tables**, not raw JSON.

### Required PR body sections

1. **Summary** — one-paragraph overview of what changed.

2. **Changes Applied** — for each phase that made changes, list the updated packages in a table:

   | Package | Previous | Updated | Type |
   |---------|----------|---------|------|
   | example | 1.0.0    | 1.1.0   | minor |

3. **Vulnerability Report** (before fixes) — summarise `npm audit` results in a table:

   | Package | Severity | Dev-only? | Fix available | Notes |
   |---------|----------|-----------|---------------|-------|

   Include a short note at the top stating total counts per severity and how many are production vs dev-only dependencies.

4. **Outdated Packages** (before updates) — summarise `npm outdated` results in a table:

   | Package | Current | Wanted | Latest | Update type |
   |---------|---------|--------|--------|-------------|

5. **Skipped Updates** — list any major updates that were skipped and why (e.g., "no dependency file changes", "breaks build", "breaks lint"). If none, state "None".

6. **Validation** — confirm that every commit passed build and lint checks.

If no commits were made, call `noop` and explain why: no eligible fixes,
attempts that made no dependency file changes, failed validation, or a mix of
these. Do not report no-op attempts as validation failures or claim the
dependencies are up to date unless Phase 1 confirmed it.

---
description: Manual code duplication audit for the user-level metrics viewer.

on:
  workflow_dispatch:

permissions:
  contents: read
  issues: read
  pull-requests: read
  actions: read
  copilot-requests: write

concurrency:
  group: code-duplication-scan
  cancel-in-progress: false

strict: true
engine:
  id: copilot
  model: sonnet
network: defaults

tools:
  github:
    toolsets: [issues, pull_requests, repos]
  bash: ["find:*", "grep:*", "sed:*", "awk:*", "sort:*", "uniq:*", "head:*", "tail:*", "wc:*", "git:*", "node:*"]

safe-outputs:
  create-issue:
    title-prefix: "[duplication] "
    labels: ["enhancement"]
    assignees: ["copilot"]
    max: 8
    group: true
    expires: false

timeout-minutes: 20

steps:
  - name: Verify manual dispatch authorization
    if: ${{ github.event_name == 'workflow_dispatch' }}
    uses: actions/github-script@v9
    with:
      github-token: ${{ secrets.GITHUB_TOKEN }}
      script: |
        const { data } = await github.rest.repos.getCollaboratorPermissionLevel({
          owner: context.repo.owner,
          repo: context.repo.repo,
          username: context.actor,
        });

        const allowedPermissions = new Set(['admin', 'maintain', 'write']);
        if (!allowedPermissions.has(data.permission)) {
          core.setFailed(`Actor ${context.actor} has ${data.permission} permission and is not authorized to run this workflow.`);
        }

  - name: Checkout
    uses: actions/checkout@v5
    with:
      persist-credentials: false
---

# Code Duplication Scan

Find duplicated behavior in `${{ github.repository }}` whose removal would make the code simpler or safer. Choose where and how to look. Follow `AGENTS.md`, `docs/project-overview.md`, and the applicable area guides, including `.github/instructions/charts.instructions.md` for chart components. This is a read-only scan apart from the configured safe outputs.

## Evidence needed to file

Use `create_issue` only when you can make the case below. File one implementation-ready issue per root problem, grouping all its callers. Present each piece of evidence once; use these headings or an equally clear structure, without a second checklist.

- **Problem and current impact:** Cite a present bug, inconsistency, recent coordinated maintenance, measured resource cost, or concrete testing burden. Name the specific change that could make callers diverge and how; hypothetical drift alone is not current impact. Cosmetic similarity or repeated syntax alone does not qualify.
- **History and alternatives:** Check open and closed issues, merged and closed PRs, existing helpers, and relevant tests for the same behavior. Account for prior fixes and rejections, including `[duplication]` findings. Explain what gap remains and why simply reusing an existing helper or making a local fix would not close it. Revisit a rejected idea only with a materially different proposal.
- **Production callers and validation:** Require at least three production call sites, or exactly two with substantial, independently evidenced current impact. Name every production caller by file and symbol, including canonical paths, and explain how you verified completeness. For each caller, identify relevant existing unit, integration, or architecture coverage and the tests to retain or add for its observable behavior. Helper-only tests are insufficient.
- **Feasible change and net value:** Sketch one bounded implementation that migrates every listed caller to one owner without weakening behavior or contracts, including runtime, data flow, error handling, streaming/chunk boundaries, memory, and types where relevant. Distinguish established policy from repeated mechanics. Estimate production additions and removals (code, modules, exports, types, branches, adapters, wrappers, glue, and dependency edges), excluding tests. Mechanics must yield a concrete net simplification. A net-neutral or additive change must consolidate an established invariant with a quantified benefit that exceeds the added cost. Reject pass-through wrappers, redundant types, and conversion or mutation glue that merely makes unlike callers fit.

## Calibration

Use the July 31 findings to calibrate the bar, not as new candidates:

- **#587, NDJSON parsing — reject:** omitted the primary worker streaming path and could not preserve chunk continuity or distinct caller policies; PRs #455, #467, #506, and #533 already consolidated parts of the behavior.
- **#589, aggregate LOC totals — reject:** field-addition mechanics gained a public mutating type and shape adapters (+126/-114 production lines), without caller-level tests.
- **#594, CLI-aware dates — reject:** a set union/sort gained a redundant type and accessor (+86/-78 production lines); tests covered the helper, not the four callers.
- **#591 / PR #595, user-details charts — qualifies:** roughly 200 lines of duplicated setup created a concrete maintenance and testing burden. The change reused established chart policies, reduced production code, and tested the production builders.
- **#588 / PR #592, activity metric columns — conditional:** a canonical metadata owner can pay off, but only if the established policy benefit demonstrably outweighs production growth, exports, adapters, and dependency edges.

If no candidate qualifies or the evidence is uncertain, call `noop` with a short summary. Prefer no issue to a speculative one.

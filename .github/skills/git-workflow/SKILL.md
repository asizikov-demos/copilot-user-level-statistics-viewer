---
name: git-workflow
description: >
  Handles git workflow: creating branches, atomic commits with conventional prefixes,
  PR creation with structured summaries, keeping PR descriptions updated on follow-up pushes,
  Changes walkthroughs for visual PRs, and post-merge cleanup.
  Use when the user asks to commit, create a PR, push changes, or says a PR was merged.
---

# Git Workflow

Manage the git workflow for this project. Follow these conventions strictly.
Classify the requested workflow, then read only the matching reference file(s).

## Routing

| User intent | Load |
| --- | --- |
| Create branch or commits | `reference/branch-and-commit.md` |
| Push committed changes without PR creation | `reference/branch-and-commit.md` |
| Create a new PR | `reference/pr-creation.md` and `reference/branch-and-commit.md` |
| Push follow-up commits to an existing PR | `reference/pr-follow-up.md` and `reference/branch-and-commit.md` |
| Update an existing PR without pushing commits | `reference/pr-follow-up.md` |
| Publish or refresh a Changes walkthrough | `reference/pr-walkthrough.md` |
| PR was merged or cleanup requested | `reference/post-merge-cleanup.md` |

For "push changes" requests, check whether the current branch already has an
open PR. If it does, use the PR follow-up route; otherwise, use the standalone
push route.

Do not load every reference file by default. Load the smallest set that covers
the user's request.

## Always apply

- Follow the loaded reference instructions strictly.
- Before committing, pushing, creating a PR, or updating an existing PR, load
  and follow the matching reference for that phase. Do not treat skill
  activation or an earlier phase as a substitute for reading it.
- Before the first commit, present the commit plan required by the commit
  reference. Before every push or PR creation, inspect the actual outgoing
  commits and their diffs, even when they already exist; confirm they match the
  plan. When creating or updating a PR, confirm its summary covers every current
  commit. If the necessary Git history or diff is unavailable, stop and ask for
  it rather than infer commit boundaries.
- Before updating a PR, read its current description and preserve its relevant
  context. Summarize every commit in the outgoing change. Preserve any existing
  assessment block on unrelated edits; create or refresh one only when the
  active assessment policy requires it, without inventing scores or revisions.
- If the user's request spans multiple workflow phases, load each corresponding
  reference file just before that phase.

## Changes walkthrough for visual PRs

PRs with user-visible UI changes need a **Changes walkthrough** in the PR's
**Artifacts** tab, showing only synthetic data. Non-visual PRs don't need one.
Follow `reference/pr-walkthrough.md`.

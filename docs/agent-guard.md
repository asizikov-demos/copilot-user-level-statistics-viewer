# Agent guard

Package installs, builds, and test runs execute third-party code that can
rewrite `AGENTS.md`, add a skill, and hide it with an ignore rule.
`scripts/agent-guard.mjs` detects this by hashing files on disk, so
`.gitignore` does not affect what it sees. Hooks in
`.github/hooks/agent-guard.json` run it in Copilot CLI and cloud agent sessions.

## What is watched

- Instruction, skill, agent, prompt, hook, and MCP files anywhere in the
  project outside `node_modules` and `.next`.
- User-level configuration under `~/.copilot` (or `COPILOT_HOME`), `~/.agents`,
  `~/.claude`, `~/.codex`, and `~/.cursor`, plus `AGENTS.md` and `CLAUDE.md` in
  parent directories.
- Ways to hide changes: `.gitignore`, `.git/info/exclude`, the global excludes
  file, git hooks, `core.hooksPath`, and `assume-unchanged`/`skip-worktree`.
- The guard script itself.

Fingerprints include executable bits. Protected tracked paths marked
assume-unchanged or skip-worktree are reported at session start even when Git
hides their modifications. Staged protected changes are reported even when the
working tree matches HEAD. Baselines made before executable bits were recorded
cannot establish the previous mode and may report existing files as changed.

## When it runs

| Hook | Behavior |
| --- | --- |
| `sessionStart` | Records a baseline and reports carried-forward drift and protected files that already differ from HEAD. |
| `postToolUse`, `postToolUseFailure` | Reports new drift to the agent, naming the tool call after which it appeared. |
| `preToolUse` | Asks the user before commit, push, PR creation, remote file publishing, progress publishing, or skill loading while drift is unapproved, and before any `accept` or interactive shell write. Autopilot modes deny instead of asking. |
| `agentStop` | Forces one more turn to report drift not yet seen, such as from a background process. |

Creates and single-text replacements with a verifiable expected result are
attributed to the session. Other edit formats, edits that overlap external
writes, and edits to a file that already has drift remain unapproved and are
reported. Anything written through a shell command is reported.
The pre-tool hook asks before any tool if checking fails; its wrapper denies a
call if the guard process cannot start or exits with an error. Hooks after
session start do not create a replacement baseline if one is missing.
When drift is unapproved, recognizable `gh api` calls ask for approval, including
reads, because request options and input can change the HTTP method. Command
matching does not evaluate shell expansions.

## Commands

```bash
node scripts/agent-guard.mjs start            # baseline, only where hooks do not run
node scripts/agent-guard.mjs check            # exit 1 on unapproved drift or a missing baseline
node scripts/agent-guard.mjs accept <path>    # only with the user's approval
```

`check` also lists all other worktree changes. The guard cannot attribute those,
because builds and installs legitimately modify files; the agent must confirm
each one belongs to the task.

Without a matching session ID, as in manual commands and some subagents, the
newest baseline for the worktree is used, so run one session per worktree.

User-level files and the default and globally configured Git excludes files
share a baseline across worktrees using the same guard state directory. A
verified edit or explicit `accept` of a shared file applies to those worktrees;
project files and worktree-specific Git settings retain local baselines.
On migration, conflicting earlier baselines remain unapproved until explicitly
accepted. Initialization is serialized; an interrupted initialization may
leave a lock and cause checks to fail closed rather than replace a baseline.
Worktrees running older guard versions cannot enforce the shared baseline.

## Limits

This is a tripwire, not a sandbox. Code running as your user can alter the
baseline in `~/.copilot/agent-guard`, the guard, or its hooks. It does not scan
`node_modules`, other locations outside those listed, or remote configuration.
Symlinks are reported when added or retargeted, but not followed.
For untrusted dependencies, use a sandbox or `npm ci --ignore-scripts`.

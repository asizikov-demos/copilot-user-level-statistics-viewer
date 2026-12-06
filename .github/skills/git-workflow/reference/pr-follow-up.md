# PR follow-up workflow

Use this reference when a branch already has an open PR and you push additional
commits or update its title or description. If no commits are being pushed,
skip the commit-boundary and push steps; keep the read, preserve, verify, and
update safeguards.

Before publishing, complete the commit-boundary gate in
`reference/branch-and-commit.md` for the outgoing commits. Review-feedback fixes
still need coherent boundaries; do not rewrite previously published commits
without the required authorization.

1. Read the current PR title and body with `gh pr view` and use the exact
   content as the base for your update. Do not generate a fresh description
   from scratch.
2. Push the branch updates.
3. Before editing the PR, reread its title and body and confirm neither has
   changed since the initial read. If another edit is present, reconcile it
   instead of overwriting it.
4. Refresh the PR description with `gh pr edit` so it reflects the latest state
   of the branch.
5. Treat the PR body as a surgical update, not a full rewrite:
   - Preserve existing sections such as `## Why`, summary prose, and other
     reviewer context.
   - Refresh `## Why` only when the new commits materially change the motivation
     or reviewer context.
   - Update the summary table to include every current commit, checking the
     actual outgoing history rather than relying on previous table contents.
   - Remove or rewrite outdated entries when the implementation changed.
   - Mention review feedback fixes in the description when the new commits
     address PR comments.
   - Keep an existing assessment block unchanged for unrelated body edits. If
     the active assessment policy requires refreshing it, put it at the very
     top, before `## Why`, and use only verified evidence and the actual PR head
     revision.
6. If the PR body does not already contain a summary table, add one without
   removing the rest of the description.
7. Do not add a routine validation or testing block when updating the PR body.
8. Before running `gh pr edit`, verify the updated body still contains the
   important sections from the original PR description.

Never leave the PR description stale after pushing fixes to an existing PR.

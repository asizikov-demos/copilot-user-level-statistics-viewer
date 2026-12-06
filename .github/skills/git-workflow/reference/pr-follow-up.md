# PR follow-up workflow

Use this reference when a branch already has an open PR and you push additional
commits or update its title or description. If no commits are being pushed,
skip the commit-boundary and push steps; keep the read, preserve, verify, and
update safeguards.

Before publishing, complete the commit-boundary gate in
`reference/branch-and-commit.md` for the outgoing commits. Review-feedback fixes
still need coherent boundaries; do not rewrite previously published commits
without the required authorization.

1. Read the exact current title and body with `gh pr view --json title,body`.
   Use these raw fields as the base for the update, not the formatted CLI view;
   do not generate a fresh description from scratch.
2. Push the branch updates, if any.
3. Before editing the PR, reread the raw title and body and confirm neither
   has changed since the initial read. If another edit is present, reconcile it
   instead of overwriting it.
4. Apply the requested title to the title field. Update the body when requested
   or when new commits need to be summarized. For a title-only update with no
   new commits, omit the body; for a body-only update, omit the title. Use the
   host's guarded PR update tool when available, and reconcile any reported
   concurrent edit before retrying.
5. When updating the PR body, treat it as a surgical update, not a full rewrite:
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
6. When updating the body, if it does not already contain a summary table, add
   one without removing the rest of the description.
7. Do not add a routine validation or testing block when updating the PR body.
8. Before writing an updated body, verify it still contains the important
   sections from the original PR description.

Never leave the PR description stale after pushing fixes to an existing PR.

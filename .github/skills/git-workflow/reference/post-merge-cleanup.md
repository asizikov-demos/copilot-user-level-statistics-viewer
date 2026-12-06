# Post-merge cleanup workflow

Use this reference when told a PR is merged.

1. Verify the PR is merged and identify its repository and exact head branch.
   Do not rely on a branch name supplied without checking the PR.
2. Inspect `git worktree list --porcelain` and the current branch before
   changing or deleting anything. Check whether the PR branch is checked out in
   any worktree, including the primary checkout.
3. Do not switch a shared checkout to `main`, and do not delete a branch that
   is checked out in any worktree. If the PR worktree is still active, leave it
   untouched and report that its owner must finish or remove it through its
   normal session workflow.
4. If the branch is not checked out in any worktree, fetch the PR's target
   branch and delete the local head branch only with
   `git branch -d <head-branch>`. If Git refuses the deletion, stop; do not
   force-delete or prune worktrees.
5. Confirm the target branch is current from its remote-tracking ref without
   checking it out in another session's worktree.

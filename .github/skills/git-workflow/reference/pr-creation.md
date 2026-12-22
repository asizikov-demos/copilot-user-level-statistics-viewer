# PR creation workflow

Use this reference after all intended commits are ready.

Before publishing, complete the commit-boundary gate in
`reference/branch-and-commit.md`, including when the commits already exist.
Do not treat one PR or feature as evidence that one commit is appropriate.

1. Push the branch: `git push -u origin <branch-name>`.
2. Create the PR with the host's native PR tool when one is available (for
   example `create_pull_request` in the GitHub Copilot app). Use
   `gh pr create --body-file <file>` only when no native tool exists or the
   user asks for `gh`.
3. Use a concise PR title based on the commit messages, fix messages, or the
   user's requested title.
4. Start the body with `## Why`:
   - Write 1-2 concise sentences explaining why the change was made.
   - Base the motivation on the session context and the user's prompting.
   - Focus on reviewer context and intent, not implementation details.
5. After `## Why`, include a summary table of all commits.
   Read the actual outgoing commits and include one accurate row for every
   commit. Do not omit follow-up or review-fix commits.
6. Add an Agent assessment block only when the host's assessment policy is
   enabled, and place it where that policy says. Do not invent scores,
   evidence, or a revision.

```markdown
## Why

This change addresses <reason from the session or user request>. It helps reviewers understand <intended outcome or context>.

| Commit | Change |
|--------|--------|
| `fix:` description | What was fixed and why |
| `feat:` description | What was added |
```

Do not add a separate validation or testing block for routine build, lint, or
test commands. Those checks are expected to run before PR creation and add noise
to the description.

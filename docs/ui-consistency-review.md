# UI consistency review

The [agentic workflow](../.github/workflows/ui-consistency-review.md) reviews UI
reuse and consistency and publishes one ordinary PR comment. Reruns replace its
previous comment. It does not change code, submit a blocking review, or create
issues. Do not add its jobs as required branch-protection checks.

Automatic reviews run for same-repository PRs when opened, updated, reopened, or
marked ready for review. The agent is skipped for drafts and for PRs that change
neither production files under `src/app` or `src/components` nor UI dependencies.
TypeScript helpers inside those two folders count; helpers elsewhere, such as
`src/utils`, do not trigger a review on their own.
Execution is restricted to actors with write, maintain, or admin access.

## Review an older PR

Once the compiled workflow is on the default branch, open **Actions > UI
Consistency Review > Run workflow** and supply a PR number, `#number`, or a full
PR URL from this repository. Open, closed, and merged PRs are supported:

```sh
gh workflow run ui-consistency-review.lock.yml -f pr=719
gh workflow run ui-consistency-review.lock.yml \
  -f pr=https://github.com/asizikov-demos/copilot-user-level-statistics-viewer/pull/762
```

Manual runs also accept draft, closed, and merged PRs, but still skip PRs without
relevant UI changes and reject fork PRs and cross-repository URLs. **They publish
a real comment**, including on historical PRs; they are not dry runs. Historical
reviews compare the PR's changes and base-revision reuse candidates under today's
trusted default-branch policies.
Later changes to the PR head supersede an in-flight review: a guard job re-reads the PR head before publication and skips the comment if it moved.

## Scope and limitations

The reviewer inventories new and changed UI, checks existing local/Primer
patterns and opportunities within the PR, and reports third-party changes.
Findings require concrete evidence and behavioral fit, not just similar JSX.
Successful reuse and intentional differences should be recognized.

Preparation supplies the full file inventory and merge-base/head-pinned UI
patches and dependency deltas, not unrelated patches. Tests, fixtures, generated
files, pure moves, and unrelated dependency changes (including test-only React
tooling) don't independently trigger reviews. Verify equal merge-base/head
blob SHAs before treating a binary rename as a pure move; binary UI changes
require visual review. Missing/truncated patches, revision races, or packet
limits (30 UI files, 20 KB per patch, 120 KB total) fail explicitly.

The agent reads source only: it does not install dependencies, execute PR code,
or verify rendered layout. Missing/truncated evidence must be reported as
incomplete, not a clean review. Agent or publication failures remain visible in
Actions; operational failure reports do not open issues.

Read unchanged code only to resolve a changed-line candidate. File-content
reads explicitly accept untrusted PR revisions, restricted to this repository
and the pinned head/merge-base SHAs. Retain threat detection, head/base publication guards,
and the trusted default-branch review policies. Preparation loads its helper
at the immutable workflow-source SHA, so helper/workflow changes work before
merge without executing the reviewed application.

Publish at most three actionable findings in a 250-word advisory comment;
leave inventory and coverage in summaries/logs. A no-findings result replaces
earlier advice with one sentence. If an open PR loses UI relevance, a
freshness-guarded job updates existing bot advice without invoking the agent
or creating a new comment.

The analysis token is read-only apart from Copilot inference permission.
Comment publication uses gh-aw's separate, permission-controlled safe output,
restricted to the PR number validated by the preparation job. No fork execution
or privileged `pull_request_target` trigger is enabled.

## Maintenance and calibration

Edit the Markdown workflow, then regenerate its committed lock file using the
repository's compiler version:

```sh
gh aw compile ui-consistency-review --validate
npm run test:ui-review
```

`npm run test:ui-review` verifies preparation and workflow wiring and also
runs in CI's `validate` job. Do not edit the generated YAML or drop
`.gitattributes`' `merge=ours` rule.
Before enabling automatic reviews, calibrate
against representative PRs: #696 (shared Primer primitives), #719 (new feature
UI), #755/#759 (cross-view color/icon alignment), and #762 (successful chart
reuse). Expect opportunities only where evidence supports a simpler compatible
implementation; a new abstraction is not inherently an improvement.

import type { CSSProperties } from 'react';
import { ProgressBar } from '@primer/react';
import type { DailyPullRequestCounts, PullRequestSummary } from '../../../../types/metrics';
import ChartContainer from '../../../ui/ChartContainer';
import UserPullRequestCoverageChart from '../charts/UserPullRequestCoverageChart';
import { formatCoverage } from '../charts/pullRequestCoverageWeeks';

interface UserDetailsPullRequestsSectionProps {
  sectionId: string;
  summary: PullRequestSummary;
  dailyPullRequests: DailyPullRequestCounts[];
  reportStartDay: string;
  reportEndDay: string;
}

export default function UserDetailsPullRequestsSection({
  sectionId,
  summary,
  dailyPullRequests,
  reportStartDay,
  reportEndDay,
}: UserDetailsPullRequestsSectionProps) {
  const hasData = summary.reportedRecords > 0;
  const covered = summary.mergedReviewedByCopilot;
  const facts = [
    { label: 'Created', value: summary.created, detail: `${summary.createdByCopilot.toLocaleString()} by Copilot` },
    { label: 'Merged PRs created by Copilot', value: summary.mergedCreatedByCopilot, detail: `of ${summary.merged.toLocaleString()} merged` },
    { label: 'Reviewed by user', value: summary.reviewed, detail: 'pull requests' },
    { label: 'Copilot reviews', value: summary.reviewedByCopilot, detail: 'counted separately' },
  ];

  return (
    <div id={sectionId} className="scroll-mt-28">
      <ChartContainer
        title="Copilot Review Coverage"
        description="How many of this user's merged pull requests had a Copilot review."
        isEmpty={!hasData}
        emptyState="No pull request data reported"
        stats={[{ label: 'Reported days', value: summary.reportedDays.length.toLocaleString() }]}
        chartHeight="h-auto"
        footer={
          <p className="text-xs text-muted">
            PRs merged in this report may have been created earlier. Weeks without reported data are blank.
          </p>
        }
      >
        <div className="grid gap-6 lg:grid-cols-3">
          <div className="space-y-4">
            <div>
              <p className="text-4xl font-semibold text-default">{formatCoverage(covered, summary.merged)}</p>
              <p className="text-sm text-default">
                {summary.merged > 0
                  ? `${covered.toLocaleString()} of ${summary.merged.toLocaleString()} merged PRs had a Copilot review`
                  : 'No merged PRs reported'}
              </p>
              <ProgressBar className="mt-3" aria-hidden="true">
                <ProgressBar.Item
                  progress={summary.merged > 0 ? Math.min(1, covered / summary.merged) * 100 : 0}
                  style={{ '--progress-bg': 'var(--data-purple-color-emphasis)' } as CSSProperties}
                />
              </ProgressBar>
            </div>
            <dl className="m-0 text-sm">
              {facts.map(fact => (
                <div key={fact.label} className="flex items-baseline justify-between gap-4 border-t border-default py-2">
                  <dt className="text-muted">{fact.label}</dt>
                  <dd className="m-0 text-right tabular-nums text-default">
                    <span className="font-semibold">{fact.value.toLocaleString()}</span>{' '}
                    <span className="text-xs text-muted">{fact.detail}</span>
                  </dd>
                </div>
              ))}
            </dl>
          </div>
          <div className="relative h-72 min-w-0 lg:col-span-2">
            <UserPullRequestCoverageChart data={dailyPullRequests} reportStartDay={reportStartDay} reportEndDay={reportEndDay} />
          </div>
        </div>
      </ChartContainer>
    </div>
  );
}

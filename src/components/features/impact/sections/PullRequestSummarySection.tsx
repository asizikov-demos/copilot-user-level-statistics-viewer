import type { PullRequestSummary } from '../../../../types/metrics';
import { formatShortDate } from '../../../../utils/formatters';
import ChartContainer from '../../../ui/ChartContainer';

interface PullRequestSummarySectionProps {
  sectionId: string;
  summary: PullRequestSummary;
}

function formatCoverage({ reportedUsers, reportedDays }: PullRequestSummary): string {
  const first = reportedDays[0];
  const last = reportedDays[reportedDays.length - 1];
  const range = first === last ? formatShortDate(first) : `${formatShortDate(first)} – ${formatShortDate(last)}`;
  const days = reportedDays.length === 1 ? '1 day' : `${reportedDays.length} days`;
  return `${reportedUsers.toLocaleString()} users · ${days} (${range})`;
}

export function PullRequestSummarySection({ sectionId, summary }: PullRequestSummarySectionProps) {
  const isEmpty = summary.reportedRecords === 0;

  return (
    <div id={sectionId} className="scroll-mt-28">
      <ChartContainer
        title="Pull Requests"
        description="Pull requests created, merged, and reviewed by users, and how Copilot was involved."
        isEmpty={isEmpty}
        emptyState="Pull request data not reported"
        stats={isEmpty ? undefined : [{ label: 'Reported for', value: formatCoverage(summary) }]}
        summaryStats={[
          {
            value: summary.created.toLocaleString(),
            label: 'PRs Created',
            sublabel: `${summary.createdByCopilot.toLocaleString()} created by Copilot`,
          },
          {
            value: summary.merged.toLocaleString(),
            label: 'PRs Merged',
            sublabel: `${summary.mergedCreatedByCopilot.toLocaleString()} created by Copilot`,
          },
          {
            value: summary.mergedReviewedByCopilot.toLocaleString(),
            label: 'Merged with Copilot Review',
            sublabel: `of ${summary.merged.toLocaleString()} merged PRs`,
          },
          {
            value: summary.reviewedByCopilot.toLocaleString(),
            label: 'Copilot Reviews',
            sublabel: `for ${summary.usersWithCopilotReviews.toLocaleString()} users`,
          },
        ]}
        chartHeight="h-auto"
      >
        <p className="text-xs text-muted">
          Counts are summed per user and day from <code>pull_requests</code>. Users also reviewed{' '}
          {summary.reviewed.toLocaleString()} PRs themselves. Copilot reviews are counted separately and can
          exceed user reviews, and PRs merged on a day may have been created earlier.
        </p>
      </ChartContainer>
    </div>
  );
}

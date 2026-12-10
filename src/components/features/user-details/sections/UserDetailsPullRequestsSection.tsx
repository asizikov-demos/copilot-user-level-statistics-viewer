import type { DailyPullRequestCounts, PullRequestSummary } from '../../../../types/metrics';
import ChartContainer from '../../../ui/ChartContainer';
import UserPullRequestsChart from '../charts/UserPullRequestsChart';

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

  return (
    <div id={sectionId} className="scroll-mt-28 space-y-6">
      <ChartContainer
        title="Pull Request Statistics"
        description="Pull request activity for this user across reported days."
        isEmpty={!hasData}
        emptyState="No pull request data reported"
        stats={[{ label: 'Reported days', value: summary.reportedDays.length.toLocaleString() }]}
        summaryStats={[
          { value: summary.created.toLocaleString(), label: 'Created', sublabel: `${summary.createdByCopilot.toLocaleString()} by Copilot` },
          { value: summary.merged.toLocaleString(), label: 'Merged', sublabel: `${summary.mergedCreatedByCopilot.toLocaleString()} created by Copilot` },
          { value: summary.mergedReviewedByCopilot.toLocaleString(), label: 'Merged with Copilot review' },
          { value: summary.reviewed.toLocaleString(), label: 'Reviewed by user' },
          { value: summary.reviewedByCopilot.toLocaleString(), label: 'Copilot reviews' },
        ]}
        chartHeight="h-auto"
      >
        <p className="text-xs text-muted">
          Copilot reviews are counted separately from user reviews. PRs merged in this report may have been created earlier.
        </p>
      </ChartContainer>
      {hasData && (
        <UserPullRequestsChart data={dailyPullRequests} reportStartDay={reportStartDay} reportEndDay={reportEndDay} />
      )}
    </div>
  );
}

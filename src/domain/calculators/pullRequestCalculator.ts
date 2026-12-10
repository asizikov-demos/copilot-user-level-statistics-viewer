import type { CopilotMetrics, DailyPullRequestCounts, PullRequestCounts, PullRequestSummary } from '../../types/metrics';
import { getPullRequestCount } from '../pullRequests';

export interface PullRequestAccumulator extends PullRequestCounts {
  reportedRecords: number;
  users: Set<number>;
  days: Set<string>;
  usersWithCopilotReviews: Set<number>;
}

export function createPullRequestAccumulator(): PullRequestAccumulator {
  return {
    reportedRecords: 0,
    users: new Set(),
    days: new Set(),
    usersWithCopilotReviews: new Set(),
    created: 0,
    createdByCopilot: 0,
    merged: 0,
    mergedCreatedByCopilot: 0,
    reviewed: 0,
    reviewedByCopilot: 0,
    mergedReviewedByCopilot: 0,
  };
}

function addCounts(target: PullRequestCounts, counts: PullRequestCounts): void {
  target.created += counts.created;
  target.createdByCopilot += counts.createdByCopilot;
  target.merged += counts.merged;
  target.mergedCreatedByCopilot += counts.mergedCreatedByCopilot;
  target.reviewed += counts.reviewed;
  target.reviewedByCopilot += counts.reviewedByCopilot;
  target.mergedReviewedByCopilot += counts.mergedReviewedByCopilot;
}

export function accumulatePullRequests(
  accumulator: PullRequestAccumulator,
  metric: Pick<CopilotMetrics, 'day' | 'user_id' | 'pull_requests'>,
  dailyCounts?: Map<string, DailyPullRequestCounts>,
): void {
  const totals = metric.pull_requests;
  if (typeof totals !== 'object' || totals === null) return;
  const counts = {
    created: getPullRequestCount(totals, 'total_created'),
    createdByCopilot: getPullRequestCount(totals, 'total_created_by_copilot'),
    merged: getPullRequestCount(totals, 'total_merged'),
    mergedCreatedByCopilot: getPullRequestCount(totals, 'total_merged_created_by_copilot'),
    reviewed: getPullRequestCount(totals, 'total_reviewed'),
    reviewedByCopilot: getPullRequestCount(totals, 'total_reviewed_by_copilot'),
    mergedReviewedByCopilot: getPullRequestCount(totals, 'total_merged_reviewed_by_copilot'),
  };
  accumulator.reportedRecords++;
  accumulator.users.add(metric.user_id);
  accumulator.days.add(metric.day);
  addCounts(accumulator, counts);
  if (counts.reviewedByCopilot > 0) accumulator.usersWithCopilotReviews.add(metric.user_id);
  if (dailyCounts) {
    const day = dailyCounts.get(metric.day);
    if (day) addCounts(day, counts);
    else dailyCounts.set(metric.day, { date: metric.day, ...counts });
  }
}

export function computePullRequestSummary(accumulator: PullRequestAccumulator): PullRequestSummary {
  return {
    reportedRecords: accumulator.reportedRecords,
    reportedUsers: accumulator.users.size,
    reportedDays: [...accumulator.days].sort(),
    created: accumulator.created,
    createdByCopilot: accumulator.createdByCopilot,
    merged: accumulator.merged,
    mergedCreatedByCopilot: accumulator.mergedCreatedByCopilot,
    reviewed: accumulator.reviewed,
    reviewedByCopilot: accumulator.reviewedByCopilot,
    mergedReviewedByCopilot: accumulator.mergedReviewedByCopilot,
    usersWithCopilotReviews: accumulator.usersWithCopilotReviews.size,
  };
}

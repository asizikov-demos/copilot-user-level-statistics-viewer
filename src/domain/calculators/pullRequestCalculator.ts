import type { CopilotMetrics, PullRequestSummary } from '../../types/metrics';
import { getPullRequestCount } from '../pullRequests';

export interface PullRequestAccumulator {
  reportedRecords: number;
  users: Set<number>;
  days: Set<string>;
  usersWithCopilotReviews: Set<number>;
  created: number;
  createdByCopilot: number;
  merged: number;
  mergedCreatedByCopilot: number;
  reviewed: number;
  reviewedByCopilot: number;
  mergedReviewedByCopilot: number;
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

export function accumulatePullRequests(
  accumulator: PullRequestAccumulator,
  metric: Pick<CopilotMetrics, 'day' | 'user_id' | 'pull_requests'>,
): void {
  const totals = metric.pull_requests;
  if (typeof totals !== 'object' || totals === null) return;
  accumulator.reportedRecords++;
  accumulator.users.add(metric.user_id);
  accumulator.days.add(metric.day);
  accumulator.created += getPullRequestCount(totals, 'total_created');
  accumulator.createdByCopilot += getPullRequestCount(totals, 'total_created_by_copilot');
  accumulator.merged += getPullRequestCount(totals, 'total_merged');
  accumulator.mergedCreatedByCopilot += getPullRequestCount(totals, 'total_merged_created_by_copilot');
  accumulator.reviewed += getPullRequestCount(totals, 'total_reviewed');
  const reviewedByCopilot = getPullRequestCount(totals, 'total_reviewed_by_copilot');
  accumulator.reviewedByCopilot += reviewedByCopilot;
  if (reviewedByCopilot > 0) accumulator.usersWithCopilotReviews.add(metric.user_id);
  accumulator.mergedReviewedByCopilot += getPullRequestCount(totals, 'total_merged_reviewed_by_copilot');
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

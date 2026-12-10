import { describe, expect, it } from 'vitest';
import {
  accumulatePullRequests,
  computePullRequestSummary,
  createPullRequestAccumulator,
} from '../pullRequestCalculator';

describe('pullRequestCalculator', () => {
  it('sums reported pull requests, ignoring missing blocks and invalid counts', () => {
    const accumulator = createPullRequestAccumulator();
    accumulatePullRequests(accumulator, { day: '2026-12-03', user_id: 1, pull_requests: {
      total_created: 2, total_merged: 1, total_reviewed: 1, total_reviewed_by_copilot: 3,
      total_merged_reviewed_by_copilot: 1, total_created_by_copilot: 0,
    } });
    accumulatePullRequests(accumulator, { day: '2026-12-02', user_id: 2, pull_requests: {
      total_created: 1, total_created_by_copilot: 1, total_merged: 2, total_merged_created_by_copilot: 1,
      total_reviewed_by_copilot: 0, total_reviewed: Number.NaN,
    } });
    accumulatePullRequests(accumulator, { day: '2026-12-03', user_id: 1, pull_requests: { total_created: -4 } });
    accumulatePullRequests(accumulator, { day: '2026-12-01', user_id: 3 });
    accumulatePullRequests(accumulator, { day: '2026-12-01', user_id: 4, pull_requests: null });

    expect(computePullRequestSummary(accumulator)).toEqual({
      reportedRecords: 3,
      reportedUsers: 2,
      reportedDays: ['2026-12-02', '2026-12-03'],
      created: 3,
      createdByCopilot: 1,
      merged: 3,
      mergedCreatedByCopilot: 1,
      reviewed: 1,
      reviewedByCopilot: 3,
      mergedReviewedByCopilot: 1,
      usersWithCopilotReviews: 1,
    });
  });
});

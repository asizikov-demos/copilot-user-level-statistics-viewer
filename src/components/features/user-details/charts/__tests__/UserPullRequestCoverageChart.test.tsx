// @vitest-environment jsdom
import { cleanup, render } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { ChartData } from 'chart.js';
import UserPullRequestCoverageChart from '../UserPullRequestCoverageChart';
import type { DailyPullRequestCounts } from '../../../../../types/metrics';

const { bar } = vi.hoisted(() => ({ bar: vi.fn<(props: { data: ChartData<'bar'>; role?: string; 'aria-label'?: string }) => void>() }));
vi.mock('react-chartjs-2', () => ({
  Bar: (props: { data: ChartData<'bar'>; role?: string; 'aria-label'?: string }) => {
    bar(props);
    return <div />;
  },
}));

function day(date: string, merged: number, mergedReviewedByCopilot: number): DailyPullRequestCounts {
  return {
    date, created: 0, createdByCopilot: 0, merged, mergedCreatedByCopilot: 0,
    reviewed: 0, reviewedByCopilot: 0, mergedReviewedByCopilot,
  };
}

afterEach(cleanup);

describe('UserPullRequestCoverageChart', () => {
  it('sums merged PRs into Monday-based weeks and keeps unreported weeks distinct from reported zeros', () => {
    // 2026-12-02 is a Wednesday; the range spans a partial first week, two full weeks, and a partial last week.
    render(
      <UserPullRequestCoverageChart
        reportStartDay="2026-12-02"
        reportEndDay="2026-12-22"
        data={[
          day('2026-12-02', 2, 1),
          day('2026-12-06', 3, 3),
          day('2026-12-15', 0, 0),
          day('2026-12-21', 1, 0),
        ]}
      />,
    );

    const { datasets, labels } = bar.mock.lastCall![0].data;
    expect(labels).toEqual(['Dec 2 – Dec 6', 'Dec 7 – Dec 13', 'Dec 14 – Dec 20', 'Dec 21 – Dec 22']);
    expect(datasets.map(dataset => [dataset.label, dataset.data])).toEqual([
      ['With Copilot review', [4, null, 0, 0]],
      ['Without Copilot review', [1, null, 0, 1]],
    ]);
    expect(bar.mock.lastCall![0]).toMatchObject({
      role: 'img',
      'aria-label': 'Weekly merged pull requests with and without Copilot review',
    });
  });
});

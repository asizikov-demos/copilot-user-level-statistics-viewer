import { renderToStaticMarkup } from 'react-dom/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { ChartData } from 'chart.js';
import UserPullRequestsChart from '../UserPullRequestsChart';

const { bar } = vi.hoisted(() => ({ bar: vi.fn<(props: { data: ChartData<'bar'> }) => void>() }));
vi.mock('react-chartjs-2', () => ({
  Bar: (props: { data: ChartData<'bar'> }) => {
    bar(props);
    return <div />;
  },
}));

describe('UserPullRequestsChart', () => {
  beforeEach(() => bar.mockClear());

  it('plots pull request counts per day across the report range with totals', () => {
    const markup = renderToStaticMarkup(
      <UserPullRequestsChart
        reportStartDay="2026-12-01"
        reportEndDay="2026-12-03"
        days={[
          { day: '2026-12-02' },
          { day: '2026-12-03', pull_requests: {
            total_created: 5, total_created_by_copilot: 1, total_merged: 4, total_reviewed: 2,
            total_reviewed_by_copilot: 6, total_merged_reviewed_by_copilot: 3,
          } },
        ]}
      />,
    );

    const { datasets, labels } = bar.mock.lastCall![0].data;
    expect(labels).toHaveLength(3);
    expect(datasets.map(dataset => [dataset.label, dataset.data])).toEqual([
      ['Created', [0, 0, 5]],
      ['Merged', [0, 0, 4]],
      ['Merged with Copilot review', [0, 0, 3]],
      ['Reviewed', [0, 0, 2]],
      ['Copilot reviews', [0, 0, 6]],
    ]);
    expect(markup).toContain('1 by Copilot');
    expect(markup).toContain('3 with Copilot review');
  });

  it('shows an empty state when no day reports pull requests', () => {
    const markup = renderToStaticMarkup(
      <UserPullRequestsChart reportStartDay="2026-12-01" reportEndDay="2026-12-03" days={[{ day: '2026-12-02' }]} />,
    );
    expect(markup).toContain('No pull request data reported');
    expect(bar).not.toHaveBeenCalled();
  });
});

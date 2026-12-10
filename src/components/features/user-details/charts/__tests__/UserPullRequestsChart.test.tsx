import { renderToStaticMarkup } from 'react-dom/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { ChartData } from 'chart.js';
import UserPullRequestsChart from '../UserPullRequestsChart';

const { bar } = vi.hoisted(() => ({ bar: vi.fn<(props: { data: ChartData<'bar'>; role?: string; 'aria-label'?: string }) => void>() }));
vi.mock('react-chartjs-2', () => ({
  Bar: (props: { data: ChartData<'bar'>; role?: string; 'aria-label'?: string }) => {
    bar(props);
    return <div />;
  },
}));

describe('UserPullRequestsChart', () => {
  beforeEach(() => bar.mockClear());

  it('plots reported pull request counts across the report range, leaving unreported days as gaps', () => {
    const markup = renderToStaticMarkup(
      <UserPullRequestsChart
        reportStartDay="2026-12-01"
        reportEndDay="2026-12-03"
        days={[
          { day: '2026-12-02' },
          { day: '2026-12-03', pull_requests: {
            total_created: 5, total_created_by_copilot: 1, total_merged: 4, total_reviewed: 0,
            total_reviewed_by_copilot: 6, total_merged_reviewed_by_copilot: 3,
          } },
        ]}
      />,
    );

    const { datasets, labels } = bar.mock.lastCall![0].data;
    expect(labels).toHaveLength(3);
    expect(datasets.map(dataset => [dataset.label, dataset.data])).toEqual([
      ['Created', [null, null, 5]],
      ['Merged', [null, null, 4]],
      ['Merged with Copilot review', [null, null, 3]],
      ['Reviewed', [null, null, 0]],
      ['Copilot reviews', [null, null, 6]],
    ]);
    expect(markup).toContain('1 by Copilot');
    expect(markup).toContain('3 with Copilot review');
    expect(bar.mock.lastCall![0]).toMatchObject({ role: 'img', 'aria-label': 'Daily pull requests' });
  });

  it('shows an empty state when no day reports pull requests', () => {
    const markup = renderToStaticMarkup(
      <UserPullRequestsChart reportStartDay="2026-12-01" reportEndDay="2026-12-03" days={[{ day: '2026-12-02' }]} />,
    );
    expect(markup).toContain('No pull request data reported');
    expect(bar).not.toHaveBeenCalled();
  });
});

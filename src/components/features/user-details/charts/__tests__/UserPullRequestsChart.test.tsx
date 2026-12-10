import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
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
  it('includes all reported days, including those outside the first report window, and leaves gaps for missing days', () => {
    renderToStaticMarkup(
      <UserPullRequestsChart
        reportStartDay="2026-12-02"
        reportEndDay="2026-12-04"
        data={[
          {
            date: '2026-12-01', created: 5, createdByCopilot: 1, merged: 4, mergedCreatedByCopilot: 1,
            reviewed: 2, reviewedByCopilot: 6, mergedReviewedByCopilot: 3,
          },
          {
            date: '2026-12-03', created: 0, createdByCopilot: 0, merged: 0, mergedCreatedByCopilot: 0,
            reviewed: 0, reviewedByCopilot: 0, mergedReviewedByCopilot: 0,
          },
          {
            date: '2026-12-05', created: 1, createdByCopilot: 0, merged: 0, mergedCreatedByCopilot: 0,
            reviewed: 0, reviewedByCopilot: 0, mergedReviewedByCopilot: 0,
          },
        ]}
      />,
    );

    const { datasets, labels } = bar.mock.lastCall![0].data;
    expect(labels).toHaveLength(5);
    expect(datasets.map(dataset => [dataset.label, dataset.data])).toEqual([
      ['Created', [5, null, 0, null, 1]],
      ['Merged', [4, null, 0, null, 0]],
      ['Merged with Copilot review', [3, null, 0, null, 0]],
      ['Reviewed', [2, null, 0, null, 0]],
      ['Copilot reviews', [6, null, 0, null, 0]],
    ]);
    expect(bar.mock.lastCall![0]).toMatchObject({ role: 'img', 'aria-label': 'Daily pull requests' });
  });
});

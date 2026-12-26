import { describe, it, expect } from 'vitest';
import type { TooltipItem } from 'chart.js';
import {
  createAdoptionTrendChartConfig,
  createAdoptionTrendSummaryStats,
  createDaysActiveChartConfig,
  getAdoptionTrendMetrics,
  padAdoptionTrendData,
} from './adoptionTrendChart';

describe('padAdoptionTrendData', () => {
  it('fills missing days with zeros and carries forward cumulative users', () => {
    const padded = padAdoptionTrendData(
      [
        { date: '2024-01-01', newUsers: 2, returningUsers: 0, totalActiveUsers: 2, cumulativeUsers: 2 },
        { date: '2024-01-03', newUsers: 1, returningUsers: 1, totalActiveUsers: 2, cumulativeUsers: 3 },
      ],
      '2024-01-01',
      '2024-01-03'
    );

    expect(padded).toEqual([
      { date: '2024-01-01', newUsers: 2, returningUsers: 0, totalActiveUsers: 2, cumulativeUsers: 2 },
      { date: '2024-01-02', newUsers: 0, returningUsers: 0, totalActiveUsers: 0, cumulativeUsers: 2 },
      { date: '2024-01-03', newUsers: 1, returningUsers: 1, totalActiveUsers: 2, cumulativeUsers: 3 },
    ]);
  });
});

describe('getAdoptionTrendMetrics', () => {
  const data = [
    { date: '2024-01-01', newUsers: 3, returningUsers: 1, totalActiveUsers: 4, cumulativeUsers: 3 },
    { date: '2024-01-02', newUsers: 0, returningUsers: 0, totalActiveUsers: 0, cumulativeUsers: 3 },
    { date: '2024-01-03', newUsers: 1, returningUsers: 3, totalActiveUsers: 4, cumulativeUsers: 4 },
  ];

  it('averages over days with activity so empty days do not dilute the result', () => {
    expect(getAdoptionTrendMetrics(data)).toEqual({
      activeDays: 2,
      avgDailyActive: 4,
      peakUsers: 4,
      cumulativeTotal: 4,
    });
  });
});

describe('createAdoptionTrendChartConfig', () => {
  const data = [
    { date: '2024-01-01', newUsers: 2, returningUsers: 1, totalActiveUsers: 3, cumulativeUsers: 2 },
    { date: '2024-01-02', newUsers: 0, returningUsers: 0, totalActiveUsers: 0, cumulativeUsers: 2 },
  ];

  it('stacks first-seen and seen-earlier users on one axis', () => {
    const { chartData, options } = createAdoptionTrendChartConfig({ data, yAxisLabel: 'Daily Active Users' });

    expect(chartData.datasets.map(({ label, data }) => ({ label, data }))).toEqual([
      { label: 'First seen in this report', data: [2, 0] },
      { label: 'Seen earlier in this report', data: [1, 0] },
    ]);
    expect(Object.keys(options.scales)).toEqual(['x', 'y']);
    expect([options.scales.x.stacked, options.scales.y.stacked]).toEqual([true, true]);
    expect(options.plugins.tooltip.callbacks.afterBody!([{ dataIndex: 1 } as TooltipItem<'bar'>])).toEqual([
      '',
      'Total active: 0',
      'Users seen so far: 2',
    ]);
  });

  it('forces whole-number ticks only for small counts', () => {
    const stepSize = (totalActiveUsers: number) => createAdoptionTrendChartConfig({
      data: [{ ...data[0], totalActiveUsers }],
      yAxisLabel: 'Users',
    }).options.scales.y.ticks.stepSize;

    expect(stepSize(10)).toBe(1);
    expect(stepSize(11)).toBeUndefined();
  });
});

describe('createDaysActiveChartConfig', () => {
  it('separates users who have had less than a week to return', () => {
    const { chartData } = createDaysActiveChartConfig({
      totalUsers: 6,
      repeatUsers: 3,
      earlierUsers: 4,
      earlierRepeatUsers: 3,
      recentStartDay: '2026-12-09',
      daysActive: [
        { label: '1 day', earlierUsers: 1, recentUsers: 2 },
        { label: '2–4 days', earlierUsers: 3, recentUsers: 0 },
      ],
      weeklyActiveUsers: [],
    });

    expect(chartData.labels).toEqual(['1 day', '2–4 days']);
    expect(chartData.datasets.map(({ label, data }) => ({ label, data }))).toEqual([
      { label: 'First seen before Dec 9', data: [1, 3] },
      { label: 'First seen Dec 9 or later', data: [2, 0] },
    ]);
  });
});

describe('createAdoptionTrendSummaryStats', () => {
  it('shows a single period-wide user count alongside daily adoption metrics', () => {
    expect(createAdoptionTrendSummaryStats(
      { activeDays: 3, avgDailyActive: 2.5, peakUsers: 4, cumulativeTotal: 8 },
      { totalUsersLabel: 'Total Users' }
    )).toEqual([
      { value: 8, label: 'Total Users', colorClass: 'text-done' },
      { value: '2.5', label: 'Avg Users per Active Day', colorClass: 'text-success' },
      { value: 4, label: 'Peak Daily Users', colorClass: 'text-done' },
    ]);
  });
});

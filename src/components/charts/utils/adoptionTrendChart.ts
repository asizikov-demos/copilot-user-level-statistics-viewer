'use client';

import type { TooltipItem } from 'chart.js';
import { createStackedBarChartOptions } from './chartOptions';
import { formatShortDate } from '../../../utils/formatters';
import { padReportRangeWithCarryForward } from '../../../utils/timeSeries';
import { createBarDataset } from './chartStyles';
import { chartColors } from './chartColors';
import type { RepeatUsage } from '../../../domain/calculators/repeatUsageCalculator';
import type { SummaryStatItem } from '../../ui/ChartContainer';

export interface AdoptionTrendPoint {
  date: string;
  newUsers: number;
  returningUsers: number;
  totalActiveUsers: number;
  cumulativeUsers: number;
}

interface AdoptionTrendChartConfig {
  data: AdoptionTrendPoint[];
  yAxisLabel: string;
  newUsersBarColor?: { background: string; border: string };
}

interface AdoptionTrendSummaryConfig {
  totalUsersLabel: string;
  avgDailyActiveLabel?: string;
}

interface AdoptionTrendMetrics {
  activeDays: number;
  avgDailyActive: number;
  peakUsers: number;
  cumulativeTotal: number;
}

export const FIRST_SEEN_NOTE =
  '“First seen” means first seen in this report, so it can include people who were already active before the report started.';

export function getAdoptionTrendMetrics(data: AdoptionTrendPoint[]): AdoptionTrendMetrics {
  const activeDays = data.filter(d => d.totalActiveUsers > 0).length;
  const userDays = data.reduce((sum, d) => sum + d.totalActiveUsers, 0);

  return {
    activeDays,
    avgDailyActive: activeDays > 0 ? userDays / activeDays : 0,
    peakUsers: data.reduce((max, d) => Math.max(max, d.totalActiveUsers), 0),
    cumulativeTotal: data.at(-1)?.cumulativeUsers ?? 0,
  };
}

export function createAdoptionTrendSummaryStats(
  metrics: AdoptionTrendMetrics,
  { totalUsersLabel, avgDailyActiveLabel = 'Avg Users per Active Day' }: AdoptionTrendSummaryConfig
): SummaryStatItem[] {
  return [
    { value: metrics.cumulativeTotal, label: totalUsersLabel, colorClass: 'text-done' },
    { value: metrics.avgDailyActive.toFixed(1), label: avgDailyActiveLabel, colorClass: 'text-success' },
    { value: metrics.peakUsers, label: 'Peak Daily Users', colorClass: 'text-done' },
  ];
}

export function padAdoptionTrendData(
  data: AdoptionTrendPoint[],
  reportStartDay: string,
  reportEndDay: string
): AdoptionTrendPoint[] {
  return padReportRangeWithCarryForward(
    data,
    reportStartDay,
    reportEndDay,
    entry => entry.date,
    0,
    (entry) => entry.cumulativeUsers,
    (date, lastCumulative) => ({
      date,
      newUsers: 0,
      returningUsers: 0,
      totalActiveUsers: 0,
      cumulativeUsers: lastCumulative,
    })
  );
}

export function createAdoptionTrendChartConfig({
  data,
  yAxisLabel,
  newUsersBarColor = { background: chartColors.blue.alpha60, border: chartColors.blue.solid },
}: AdoptionTrendChartConfig) {
  const { peakUsers } = getAdoptionTrendMetrics(data);

  const chartData = {
    labels: data.map(d => formatShortDate(d.date)),
    datasets: [
      createBarDataset(newUsersBarColor.background, 'First seen in this report', data.map(d => d.newUsers), {
        borderColor: newUsersBarColor.border,
      }),
      createBarDataset(chartColors.green.alpha60, 'Seen earlier in this report', data.map(d => d.returningUsers), {
        borderColor: chartColors.green.solid,
      }),
    ],
  };

  const options = createStackedBarChartOptions({
    xAxisLabel: 'Date',
    yAxisLabel,
    // Keeps small counts on whole-number ticks; larger ranges use automatic rounded steps.
    yStepSize: peakUsers <= 10 ? 1 : undefined,
    xMaxRotation: 45,
    xAutoSkip: true,
    tooltipAfterBodyCallback: (context: TooltipItem<'bar'>[]) => {
      const day = data[context[0].dataIndex];
      return ['', `Total active: ${day.totalActiveUsers}`, `Users seen so far: ${day.cumulativeUsers}`];
    },
  });

  return { chartData, options };
}

export function createDaysActiveChartConfig({ daysActive, recentStartDay }: RepeatUsage) {
  const recentStart = recentStartDay ? formatShortDate(recentStartDay) : '';
  const peakUsers = Math.max(0, ...daysActive.map(bucket => bucket.earlierUsers + bucket.recentUsers));

  return {
    chartData: {
      labels: daysActive.map(bucket => bucket.label),
      datasets: [
        createBarDataset(
          chartColors.purple.solid,
          `First seen before ${recentStart}`,
          daysActive.map(bucket => bucket.earlierUsers)
        ),
        createBarDataset(
          chartColors.purple.alpha,
          `First seen ${recentStart} or later`,
          daysActive.map(bucket => bucket.recentUsers),
          { borderColor: chartColors.purple.solid }
        ),
      ],
    },
    options: createStackedBarChartOptions({
      xAxisLabel: 'Days active in this report',
      yAxisLabel: 'Users',
      yStepSize: peakUsers <= 10 ? 1 : undefined,
      tooltipAfterBodyCallback: (context: TooltipItem<'bar'>[]) => {
        const bucket = daysActive[context[0].dataIndex];
        return ['', `Total: ${bucket.earlierUsers + bucket.recentUsers}`];
      },
    }),
  };
}

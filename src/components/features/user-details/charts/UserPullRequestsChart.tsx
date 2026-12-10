'use client';

import { useMemo } from 'react';
import { useTheme } from '@primer/react';
import { Bar } from 'react-chartjs-2';
import type { UserDayData } from '../../../../types/metrics';
import { getPullRequestCount as count } from '../../../../domain/pullRequests';
import ChartContainer from '../../../ui/ChartContainer';
import { chartColors } from '../../../charts/utils/chartColors';
import { yAxisFormatters } from '../../../charts/utils/chartOptions';
import { createDailyBarChartConfig, padDailyReportRangeData } from '../../../charts/utils/dailyBarChart';
import { registerChartJS } from '../../../charts/utils/chartSetup';

registerChartJS();

interface DailyPullRequests {
  date: string;
  created: number;
  createdByCopilot: number;
  merged: number;
  reviewed: number;
  reviewedByCopilot: number;
  mergedReviewedByCopilot: number;
}

interface UserPullRequestsChartProps {
  days: Pick<UserDayData, 'day' | 'pull_requests'>[];
  reportStartDay: string;
  reportEndDay: string;
}

function emptyDay(date: string): DailyPullRequests {
  return { date, created: 0, createdByCopilot: 0, merged: 0, reviewed: 0, reviewedByCopilot: 0, mergedReviewedByCopilot: 0 };
}

export default function UserPullRequestsChart({ days, reportStartDay, reportEndDay }: UserPullRequestsChartProps) {
  const { colorScheme } = useTheme();

  const reported = useMemo(() => days.flatMap(({ day, pull_requests: totals }) => (
    totals ? [{
      date: day,
      created: count(totals, 'total_created'),
      createdByCopilot: count(totals, 'total_created_by_copilot'),
      merged: count(totals, 'total_merged'),
      reviewed: count(totals, 'total_reviewed'),
      reviewedByCopilot: count(totals, 'total_reviewed_by_copilot'),
      mergedReviewedByCopilot: count(totals, 'total_merged_reviewed_by_copilot'),
    }] : []
  )), [days]);

  const totals = useMemo(() => reported.reduce((sum, entry) => ({
    ...sum,
    created: sum.created + entry.created,
    createdByCopilot: sum.createdByCopilot + entry.createdByCopilot,
    merged: sum.merged + entry.merged,
    reviewed: sum.reviewed + entry.reviewed,
    reviewedByCopilot: sum.reviewedByCopilot + entry.reviewedByCopilot,
    mergedReviewedByCopilot: sum.mergedReviewedByCopilot + entry.mergedReviewedByCopilot,
  }), emptyDay('')), [reported]);

  const { chartData, options } = useMemo(() => {
    const displayData = padDailyReportRangeData(reported, reportStartDay, reportEndDay, entry => entry.date, emptyDay);
    return createDailyBarChartConfig({
      data: displayData,
      getDate: entry => entry.date,
      series: [
        { color: chartColors.blue.solid, label: 'Created', getValue: entry => entry.created },
        { color: chartColors.purple.solid, label: 'Merged', getValue: entry => entry.merged },
        { color: chartColors.teal.solid, label: 'Merged with Copilot review', getValue: entry => entry.mergedReviewedByCopilot },
        { color: chartColors.green.solid, label: 'Reviewed', getValue: entry => entry.reviewed },
        { color: chartColors.orange.solid, label: 'Copilot reviews', getValue: entry => entry.reviewedByCopilot },
      ],
      options: {
        xAxisLabel: 'Date',
        yAxisLabel: 'Pull requests',
        showLegend: true,
        yTicksCallback: yAxisFormatters.integer,
      },
    });
  }, [reported, reportStartDay, reportEndDay, colorScheme]);

  return (
    <ChartContainer
      title="Pull Requests"
      description="Pull requests this user created, merged, and reviewed each day, and how Copilot was involved."
      isEmpty={reported.length === 0}
      emptyState="No pull request data reported"
      stats={[{ label: 'Reported days', value: reported.length }]}
      summaryStats={[
        { value: totals.created.toLocaleString(), label: 'Created', sublabel: `${totals.createdByCopilot.toLocaleString()} by Copilot` },
        { value: totals.merged.toLocaleString(), label: 'Merged', sublabel: `${totals.mergedReviewedByCopilot.toLocaleString()} with Copilot review` },
        { value: totals.reviewed.toLocaleString(), label: 'Reviewed' },
        { value: totals.reviewedByCopilot.toLocaleString(), label: 'Copilot Reviews' },
      ]}
    >
      <Bar data={chartData} options={options} />
    </ChartContainer>
  );
}

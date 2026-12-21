'use client';

import { useMemo } from 'react';
import type { TooltipItem } from 'chart.js';
import { useTheme } from '@primer/react';
import { Bar } from 'react-chartjs-2';
import type { DailyPullRequestCounts } from '../../../../types/metrics';
import { chartColors } from '../../../charts/utils/chartColors';
import { createStackedBarChartOptions } from '../../../charts/utils/chartOptions';
import { registerChartJS } from '../../../charts/utils/chartSetup';
import { createBarDataset } from '../../../charts/utils/chartStyles';
import { bucketMergeCoverageByWeek, formatCoverage } from './pullRequestCoverageWeeks';

registerChartJS();

interface UserPullRequestCoverageChartProps {
  data: DailyPullRequestCounts[];
  reportStartDay: string;
  reportEndDay: string;
}

export default function UserPullRequestCoverageChart({ data, reportStartDay, reportEndDay }: UserPullRequestCoverageChartProps) {
  const { colorScheme } = useTheme();

  const { chartData, options } = useMemo(() => {
    const weeks = bucketMergeCoverageByWeek(data, reportStartDay, reportEndDay);
    const max = Math.max(1, ...weeks.map(week => week.merged ?? 0));
    const datasetOptions = { borderWidth: 0, maxBarThickness: 56 };
    return {
      chartData: {
        labels: weeks.map(week => week.label),
        datasets: [
          createBarDataset(
            chartColors.purple.solid,
            'With Copilot review',
            weeks.map(week => week.mergedReviewedByCopilot),
            datasetOptions,
          ),
          createBarDataset(
            chartColors.gray.alpha60,
            'Without Copilot review',
            weeks.map(week => (week.merged === null ? null : week.merged - (week.mergedReviewedByCopilot ?? 0))),
            datasetOptions,
          ),
        ],
      },
      options: createStackedBarChartOptions({
        yAxisLabel: 'Merged PRs',
        yStepSize: Math.max(1, Math.ceil(max / 5)),
        tooltipFooterCallback: (items: TooltipItem<'bar'>[]) => {
          const week = items.length > 0 ? weeks[items[0].dataIndex] : undefined;
          if (!week || week.merged === null) return '';
          const coverage = formatCoverage(week.mergedReviewedByCopilot ?? 0, week.merged);
          return `${coverage} covered, ${week.reportedDays} reported ${week.reportedDays === 1 ? 'day' : 'days'}`;
        },
      }),
    };
  }, [data, reportStartDay, reportEndDay, colorScheme]);

  return (
    <Bar
      data={chartData}
      options={options}
      role="img"
      aria-label="Weekly merged pull requests with and without Copilot review"
    />
  );
}

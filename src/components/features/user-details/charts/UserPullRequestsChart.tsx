'use client';

import { useMemo } from 'react';
import { useTheme } from '@primer/react';
import { Bar } from 'react-chartjs-2';
import type { DailyPullRequestCounts, PullRequestCounts } from '../../../../types/metrics';
import ChartContainer from '../../../ui/ChartContainer';
import { chartColors } from '../../../charts/utils/chartColors';
import { yAxisFormatters } from '../../../charts/utils/chartOptions';
import { createDailyReportRangeChartConfig } from '../../../charts/utils/dailyBarChart';
import { createBarDataset } from '../../../charts/utils/chartStyles';
import { registerChartJS } from '../../../charts/utils/chartSetup';

registerChartJS();

interface UserPullRequestsChartProps {
  data: DailyPullRequestCounts[];
  reportStartDay: string;
  reportEndDay: string;
}

export default function UserPullRequestsChart({ data, reportStartDay, reportEndDay }: UserPullRequestsChartProps) {
  const { colorScheme } = useTheme();

  const { chartData, options } = useMemo(() => {
    let startDay = reportStartDay;
    let endDay = reportEndDay;
    for (const { date } of data) {
      if (!startDay || date < startDay) startDay = date;
      if (!endDay || date > endDay) endDay = date;
    }

    // Unreported days stay null so they render as gaps, not confirmed zero activity.
    const value = (key: keyof PullRequestCounts) => (entry: DailyPullRequestCounts | undefined) => entry?.[key] ?? null;
    return createDailyReportRangeChartConfig({
      data,
      reportStartDay: startDay,
      reportEndDay: endDay,
      type: 'bar',
      series: [
        { color: chartColors.blue.solid, label: 'Created', getValue: value('created') },
        { color: chartColors.purple.solid, label: 'Merged', getValue: value('merged') },
        { color: chartColors.teal.solid, label: 'Merged with Copilot review', getValue: value('mergedReviewedByCopilot') },
        { color: chartColors.green.solid, label: 'Reviewed', getValue: value('reviewed') },
        { color: chartColors.orange.solid, label: 'Copilot reviews', getValue: value('reviewedByCopilot') },
      ],
      createDataset: (series, values) => createBarDataset(series.color, series.label, values),
      options: {
        xAxisLabel: 'Date',
        yAxisLabel: 'Pull requests',
        showLegend: true,
        yTicksCallback: yAxisFormatters.integer,
      },
    });
  }, [data, reportStartDay, reportEndDay, colorScheme]);

  return (
    <ChartContainer
      title="Daily Pull Requests"
      description="Pull request activity by day. Days without reported data are left blank."
    >
      <Bar data={chartData} options={options} role="img" aria-label="Daily pull requests" />
    </ChartContainer>
  );
}

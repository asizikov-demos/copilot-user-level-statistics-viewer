'use client';

import { useTheme } from '@primer/react';
import { Bar } from 'react-chartjs-2';
import { useMemo } from 'react';
import { registerChartJS } from '../../../charts/utils/chartSetup';
import {
  createAdoptionTrendChartConfig,
  createAdoptionTrendSummaryStats,
  FIRST_SEEN_NOTE,
  getAdoptionTrendMetrics,
  padAdoptionTrendData,
} from '../../../charts/utils/adoptionTrendChart';
import type { DailyAdoptionTrend } from '../../../../domain/calculators/metricCalculators';
import ChartContainer from '../../../ui/ChartContainer';

registerChartJS();

interface AdoptionTrendChartProps {
  data: DailyAdoptionTrend[];
  reportStartDay: string;
  reportEndDay: string;
}

export default function AdoptionTrendChart({ data, reportStartDay, reportEndDay }: AdoptionTrendChartProps) {
  useTheme();
  const metrics = getAdoptionTrendMetrics(data);
  const paddedData = useMemo(
    () => padAdoptionTrendData(data, reportStartDay, reportEndDay),
    [data, reportStartDay, reportEndDay]
  );
  const { chartData, options } = createAdoptionTrendChartConfig({
    data: paddedData,
    yAxisLabel: 'Daily Active Users',
  });

  return (
    <ChartContainer
      title="User Adoption Trend"
      description={`Daily users across all surfaces, split by whether they appeared on an earlier day in this report. ${FIRST_SEEN_NOTE}`}
      isEmpty={data.length === 0}
      emptyState="No adoption data available"
      summaryStats={createAdoptionTrendSummaryStats(metrics, { totalUsersLabel: 'Total Users' })}
    >
      <div className="h-full">
        <Bar data={chartData} options={options} />
      </div>
    </ChartContainer>
  );
}

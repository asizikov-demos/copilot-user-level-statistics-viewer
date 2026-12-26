'use client';

import { useTheme } from '@primer/react';
import { Bar } from 'react-chartjs-2';
import { registerChartJS } from './utils/chartSetup';
import { chartColors } from './utils/chartColors';
import {
  createAdoptionTrendChartConfig,
  createAdoptionTrendSummaryStats,
  FIRST_SEEN_NOTE,
  getAdoptionTrendMetrics,
} from './utils/adoptionTrendChart';
import type { FusionAdoptionTrendEntry } from '../../types/metrics';
import ChartContainer from '../ui/ChartContainer';
import InsightsCard from '../ui/InsightsCard';

registerChartJS();

interface FusionAdoptionTrendChartProps {
  data: FusionAdoptionTrendEntry[];
}

export default function FusionAdoptionTrendChart({ data }: FusionAdoptionTrendChartProps) {
  useTheme();
  const metrics = getAdoptionTrendMetrics(data);
  const { chartData, options } = createAdoptionTrendChartConfig({
    data,
    yAxisLabel: 'Daily Active Fusion Users',
    newUsersBarColor: { background: chartColors.violet.alpha60, border: chartColors.violet.solid },
  });

  return (
    <ChartContainer
      title="Fusion Adoption Trend"
      description={`Users with at least one reported Fusion Standard, High, or Max request per day. Each user counts once per day across all tiers. ${FIRST_SEEN_NOTE}`}
      isEmpty={data.length === 0 || metrics.cumulativeTotal === 0}
      emptyState="No Fusion requests reported"
      summaryStats={createAdoptionTrendSummaryStats(metrics, {
        totalUsersLabel: 'Total Fusion Users',
        avgDailyActiveLabel: 'Avg Users per Fusion-Active Day',
      })}
      footer={metrics.cumulativeTotal > 0 ? (
        <InsightsCard title="Fusion Adoption" variant="blue">
          Fusion reached {metrics.cumulativeTotal.toLocaleString()} unique users in this reporting window, with a peak of {metrics.peakUsers.toLocaleString()} active users on a single day.
        </InsightsCard>
      ) : undefined}
    >
      <div className="h-full">
        <Bar data={chartData} options={options} />
      </div>
    </ChartContainer>
  );
}

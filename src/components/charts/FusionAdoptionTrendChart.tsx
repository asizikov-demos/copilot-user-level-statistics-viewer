'use client';

import { useTheme } from '@primer/react';
import { Chart } from 'react-chartjs-2';
import { registerChartJS } from './utils/chartSetup';
import { chartColors } from './utils/chartColors';
import {
  createAdoptionTrendChartConfig,
  createAdoptionTrendSummaryStats,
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
  const metrics = getAdoptionTrendMetrics(data, { useActiveDaysForAverages: true });
  const { chartData, options } = createAdoptionTrendChartConfig({
    data,
    yAxisLabel: 'Daily Active Fusion Users',
    y1AxisLabel: 'Cumulative Fusion Users',
    yStepSize: 1,
    datasetLabels: {
      newUsers: 'New Fusion Users',
      returningUsers: 'Returning Fusion Users',
      cumulativeUsers: 'Cumulative Fusion Users',
    },
    newUsersBarColor: { background: chartColors.violet.alpha60, border: chartColors.violet.solid },
  });

  const insightVariant = metrics.avgRetention >= 50 ? 'green' : metrics.cumulativeTotal > 0 ? 'blue' : 'orange';

  return (
    <ChartContainer
      title="Fusion Adoption Trend"
      description="New and returning users with at least one reported Fusion Standard, High, or Max request per day. Each user counts once per day across all tiers."
      isEmpty={data.length === 0 || metrics.cumulativeTotal === 0}
      emptyState="No Fusion requests reported"
      summaryStats={createAdoptionTrendSummaryStats(metrics, {
        totalUsersLabel: 'Total Fusion Users',
        avgDailyActiveLabel: 'Avg Users per Fusion-Active Day',
        retentionLabel: 'Returning Share of User-Days',
      })}
      footer={metrics.cumulativeTotal > 0 ? (
        <InsightsCard title="Fusion Adoption" variant={insightVariant}>
          Fusion reached {metrics.cumulativeTotal.toLocaleString()} unique users in this reporting window, with a peak of {metrics.peakUsers.toLocaleString()} active users on a single day.
          {metrics.avgRetention > 0 && ` Returning users accounted for ${metrics.avgRetention}% of Fusion user-days.`}
        </InsightsCard>
      ) : undefined}
    >
      <div className="h-full">
        <Chart type="bar" data={chartData} options={options} />
      </div>
    </ChartContainer>
  );
}

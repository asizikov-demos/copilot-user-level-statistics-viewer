'use client';

import { Heading, useTheme } from '@primer/react';
import { Bar } from 'react-chartjs-2';
import { useId, useMemo } from 'react';
import { registerChartJS } from './utils/chartSetup';
import {
  createAdoptionTrendChartConfig,
  createDaysActiveChartConfig,
  FIRST_SEEN_NOTE,
  getAdoptionTrendMetrics,
  padAdoptionTrendData,
} from './utils/adoptionTrendChart';
import { computeCliInsights } from './utils/cliAdoptionInsights';
import type { DailyCliAdoptionTrend } from '../../domain/calculators/metricCalculators';
import type { RepeatUsage } from '../../domain/calculators/repeatUsageCalculator';
import ChartContainer from '../ui/ChartContainer';
import InsightsCard from '../ui/InsightsCard';
import type { MetricsStats } from '../../types/metrics';

registerChartJS();

interface CLIAdoptionTrendChartProps {
  data: DailyCliAdoptionTrend[];
  repeatUsage: RepeatUsage;
  stats: MetricsStats;
  client?: 'CLI' | 'Copilot App';
  clientUsers?: number;
}

function formatShare(count: number, total: number): string {
  return `${total > 0 ? Math.round((count / total) * 1000) / 10 : 0}%`;
}

export default function CLIAdoptionTrendChart({
  data,
  repeatUsage,
  stats,
  client = 'CLI',
  clientUsers = stats.cliUsers,
}: CLIAdoptionTrendChartProps) {
  useTheme();
  const daysActiveId = useId();
  const metrics = getAdoptionTrendMetrics(data);
  const insights = computeCliInsights(stats, data, repeatUsage, { client, clientUsers });
  const paddedData = useMemo(
    () => padAdoptionTrendData(data, stats.reportStartDay, stats.reportEndDay),
    [data, stats.reportStartDay, stats.reportEndDay]
  );
  const daily = createAdoptionTrendChartConfig({ data: paddedData, yAxisLabel: 'Daily Active Users' });
  const daysActive = createDaysActiveChartConfig(repeatUsage);
  const [earlier, recent] = daysActive.chartData.datasets;

  return (
    <ChartContainer
      title={`${client} Adoption Trend`}
      description={`Daily ${client} users, split by whether they appeared on an earlier day in this report. ${FIRST_SEEN_NOTE}`}
      isEmpty={data.length === 0}
      emptyState={`No ${client} adoption data available`}
      chartHeight="h-auto"
      summaryStats={[
        { value: metrics.cumulativeTotal, label: `Total ${client} Users`, colorClass: 'text-done' },
        {
          value: formatShare(clientUsers, stats.uniqueUsers),
          label: 'Share of Copilot Users',
          sublabel: `${clientUsers.toLocaleString()} of ${stats.uniqueUsers.toLocaleString()} users`,
          colorClass: 'text-done',
        },
        {
          value: metrics.avgDailyActive.toFixed(1),
          label: 'Avg Users per Active Day',
          sublabel: `${metrics.activeDays} of ${paddedData.length} days had activity`,
          colorClass: 'text-success',
        },
        {
          value: formatShare(repeatUsage.repeatUsers, repeatUsage.totalUsers),
          label: 'Active on 2+ Days',
          sublabel: `${repeatUsage.repeatUsers.toLocaleString()} of ${repeatUsage.totalUsers.toLocaleString()} users`,
          colorClass: 'text-success',
        },
      ]}
      footer={
        insights.length > 0 ? (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {insights.map((insight, i) => (
              <InsightsCard key={i} title={insight.title} variant={insight.variant}>
                {insight.message}
              </InsightsCard>
            ))}
          </div>
        ) : undefined
      }
    >
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="min-w-0 lg:col-span-2">
          <Heading as="h4" variant="small" className="mb-2">Users per day</Heading>
          <div className="h-80 print:h-56">
            <Bar data={daily.chartData} options={daily.options} />
          </div>
        </div>
        <div className="min-w-0">
          <Heading as="h4" variant="small" className="mb-2" id={daysActiveId}>Days of use per person</Heading>
          <p id={`${daysActiveId}-description`} hidden>
            Earlier users: {earlier.label}. Recent users: {recent.label}.{' '}
            {repeatUsage.daysActive.map(({ label, earlierUsers, recentUsers }) =>
              `${label}: ${earlierUsers.toLocaleString()} earlier, ${recentUsers.toLocaleString()} recent.`
            ).join(' ')}
          </p>
          <div className="h-80 print:h-56">
            <Bar data={daysActive.chartData} options={daysActive.options}
              aria-labelledby={daysActiveId} aria-describedby={`${daysActiveId}-description`} />
          </div>
        </div>
      </div>
    </ChartContainer>
  );
}

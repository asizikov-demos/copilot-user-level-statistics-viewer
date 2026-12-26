'use client';

import { useTheme } from '@primer/react';
import { Bar } from 'react-chartjs-2';
import { registerChartJS } from './utils/chartSetup';
import { createBaseChartOptions, yAxisFormatters } from './utils/chartOptions';
import { createBarDataset } from './utils/chartStyles';
import { chartColors } from './utils/chartColors';
import { formatShortDate } from '../../utils/formatters';
import type { DailyCliSessionData } from '../../domain/calculators/metricCalculators';
import ChartContainer from '../ui/ChartContainer';

registerChartJS();

interface CLIUsersChartProps {
  data: DailyCliSessionData[];
  client?: 'CLI' | 'Copilot App';
}

export default function CLIUsersChart({ data, client = 'CLI' }: CLIUsersChartProps) {
  useTheme();
  const labels: string[] = [];
  const values: number[] = [];
  let sum = 0;
  let max = 0;
  let activeDays = 0;

  for (const d of data) {
    labels.push(formatShortDate(d.date));
    values.push(d.uniqueUsers);
    sum += d.uniqueUsers;
    if (d.uniqueUsers > max) max = d.uniqueUsers;
    if (d.uniqueUsers > 0) activeDays++;
  }

  const avg = activeDays > 0 ? sum / activeDays : 0;

  const chartData = {
    labels,
    datasets: [
      createBarDataset(chartColors.indigo.solid, `${client} Users`, values),
    ],
  };

  const options = createBaseChartOptions({
    xAxisLabel: 'Date',
    yAxisLabel: 'Users',
    yStepSize: 1,
    yTicksCallback: yAxisFormatters.integer,
    xMaxRotation: 45,
    xAutoSkip: true,
  });

  return (
    <ChartContainer
      title={`Daily ${client} Users`}
      description={`Number of unique ${client} users per day.`}
      isEmpty={data.length === 0}
      emptyState={`No ${client} user data available`}
      summaryStats={[
        { value: avg.toLocaleString(undefined, { minimumFractionDigits: 1, maximumFractionDigits: 1 }), label: 'Avg Users per Active Day' },
        { value: max.toLocaleString(), label: 'Peak Daily Users' },
      ]}
    >
      <div className="h-full">
        <Bar data={chartData} options={options} />
      </div>
    </ChartContainer>
  );
}

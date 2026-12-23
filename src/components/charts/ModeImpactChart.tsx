'use client';

import { useTheme } from '@primer/react';
import { TooltipItem } from 'chart.js';
import { Bar } from 'react-chartjs-2';
import type { ReactNode } from 'react';
import { registerChartJS } from './utils/chartSetup';
import { createStackedBarChartOptions, yAxisFormatters } from './utils/chartOptions';
import { formatDeletedLines, formatShortDate } from '../../utils/formatters';
import { calculateTotal, calculateAverage } from '../../utils/seriesStats';
import type { ModeImpactData } from '../../domain/calculators/metricCalculators';
import ChartContainer from '../ui/ChartContainer';
import { chartColors } from './utils/chartColors';
import { withAlpha } from './utils/chartTheme';

registerChartJS();

interface ModeImpactChartProps {
  data: ModeImpactData[];
  title: string;
  description: string;
  addedColor?: string;
  addedBorderColor?: string;
  deletedColor?: string;
  deletedBorderColor?: string;
  emptyStateMessage?: string;
  footer?: ReactNode;
}

export default function ModeImpactChart({
  data,
  title,
  description,
  addedColor = withAlpha(chartColors.green.solid, 0.85),
  addedBorderColor = chartColors.green.solid,
  deletedColor = withAlpha(chartColors.red.solid, 0.85),
  deletedBorderColor = chartColors.red.solid,
  emptyStateMessage = 'No impact data available for this mode',
  footer,
}: ModeImpactChartProps) {
  useTheme();
  const totalAdded = calculateTotal(data, d => d.locAdded);
  const totalDeleted = calculateTotal(data, d => d.locDeleted);
  const netChange = totalAdded - totalDeleted;
  const uniqueUsers = data[0]?.totalUniqueUsers ?? 0;
  const averageDailyUsers = Math.round(calculateAverage(data, d => d.userCount, 0));

  const chartData = {
    labels: data.map(entry => formatShortDate(entry.date)),
    datasets: [
      {
        label: 'Lines Deleted',
        data: data.map(entry => entry.locDeleted),
        backgroundColor: deletedColor,
        borderColor: deletedBorderColor,
        borderWidth: 1,
        stack: 'impact',
      },
      {
        label: 'Lines Added',
        data: data.map(entry => entry.locAdded),
        backgroundColor: addedColor,
        borderColor: addedBorderColor,
        borderWidth: 1,
        stack: 'impact',
      },
    ],
  };

  const options = createStackedBarChartOptions({
    xAxisLabel: 'Date',
    yAxisLabel: 'Lines of Code',
    yTicksCallback: yAxisFormatters.localeNumber,
    tooltipLabelCallback: (context: TooltipItem<'bar'>) => {
      const dataset = context.dataset.label;
      const value = context.parsed.y;

      if (value === null) return '';

      if (dataset === 'Lines Added') {
        return `Lines Added: +${value.toLocaleString()}`;
      }
      if (dataset === 'Lines Deleted') {
        return `Lines Deleted: ${formatDeletedLines(value)}`;
      }
      return '';
    },
    tooltipAfterBodyCallback: (tooltipItems: TooltipItem<'bar'>[]) => {
      if (tooltipItems.length === 0) return [];
      const index = tooltipItems[0].dataIndex;
      const entry = data[index];
      const net = entry.netChange;
      const netPrefix = net >= 0 ? '+' : '';
      return [
        `Net Change: ${netPrefix}${net.toLocaleString()} lines`,
        `Active Users: ${entry.userCount}`,
      ];
    },
  });

  return (
    <ChartContainer
      title={`${title} (${uniqueUsers} Unique Users)`}
      description={description}
      isEmpty={data.length === 0}
      emptyState={emptyStateMessage}
      stats={[
        { label: '+ Total Added', value: totalAdded.toLocaleString(), color: 'text-success' },
        { label: '- Total Deleted', value: totalDeleted.toLocaleString(), color: 'text-danger' },
        { label: 'Net Change', value: `${netChange >= 0 ? '+' : ''}${netChange.toLocaleString()}`, color: netChange >= 0 ? 'text-success' : 'text-danger' },
      ]}
      footer={
        <div className="space-y-4">
          <div className="text-xs text-muted print:text-[10px] print:text-muted">
            Average daily users: {averageDailyUsers}
          </div>
          {footer}
        </div>
      }
    >
      <Bar data={chartData} options={options} />
    </ChartContainer>
  );
}

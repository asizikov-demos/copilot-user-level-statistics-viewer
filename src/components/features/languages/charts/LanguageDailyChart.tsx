'use client';

import { useTheme } from '@primer/react';
import { useMemo } from 'react';
import { TooltipItem } from 'chart.js';
import { Bar } from 'react-chartjs-2';
import { registerChartJS } from '../../../charts/utils/chartSetup';
import { createStackedBarChartOptions, hasNonZeroBarValue } from '../../../charts/utils/chartOptions';
import { createBarDataset } from '../../../charts/utils/chartStyles';
import { createStackedTotalFooter } from '../../../charts/utils/tooltipFooters';
import { getSequentialColor } from '../../../charts/utils/chartColors';
import { formatShortDate } from '../../../../utils/formatters';
import { takeTopBySelector } from '../../../../utils/sorting';
import type { DailyLanguageChartData } from '../../../../types/metrics';
import ChartContainer from '../../../ui/ChartContainer';

registerChartJS();

interface LanguageDailyChartProps {
  chartData: DailyLanguageChartData;
  variant: 'generations' | 'loc';
}

export default function LanguageDailyChart({ chartData, variant }: LanguageDailyChartProps) {
  const { colorScheme } = useTheme();
  const isGenerations = variant === 'generations';

  const { labels, datasets, total } = useMemo(() => {
    const sortedLanguages = takeTopBySelector(
      chartData.languages,
      lang => chartData.totals[lang] || 0,
      10,
    );

    const datasets = sortedLanguages.map((language, index) => {
      const color = getSequentialColor(index);
      return createBarDataset(color, language, chartData.dates.map(d => chartData.data[d]?.[language] || 0), { stack: 'languages' });
    });

    const total = sortedLanguages.reduce((sum, lang) => sum + (chartData.totals[lang] || 0), 0);

    return {
      labels: chartData.dates.map(d => formatShortDate(d)),
      datasets,
      total,
    };
  }, [chartData, colorScheme]);

  const barData = { labels, datasets };

  const options = createStackedBarChartOptions({
    xAxisLabel: 'Date',
    yAxisLabel: isGenerations ? 'Generations' : 'Lines of Code',
    tooltipFilter: hasNonZeroBarValue,
    tooltipLabelCallback: (context: TooltipItem<'bar'>) => {
      const value = context.parsed.y || 0;
      const unit = isGenerations ? 'generations' : 'LOC';
      return `${context.dataset.label}: ${value.toLocaleString()} ${unit}`;
    },
    tooltipFooterCallback: createStackedTotalFooter(),
  });

  const title = isGenerations
    ? 'Daily Code Generations by Language'
    : 'Daily LOC Impact by Language';

  const description = isGenerations
    ? 'Number of code generations per day, broken down by programming language (top 10)'
    : 'Lines of code impacted (added + deleted) per day, by programming language (top 10)';

  const emptyMessage = isGenerations
    ? 'No generation data available'
    : 'No LOC impact data available';

  return (
    <ChartContainer
      title={title}
      description={description}
      isEmpty={chartData.dates.length === 0 || datasets.length === 0}
      emptyState={emptyMessage}
      summaryStats={[
        { value: datasets.length, label: 'Languages', colorClass: 'text-accent' },
        {
          value: total.toLocaleString(),
          label: isGenerations ? 'Total Generations' : 'Total LOC',
          colorClass: 'text-success',
        },
      ]}
      chartHeight="h-80"
    >
      <Bar data={barData} options={options} />
    </ChartContainer>
  );
}

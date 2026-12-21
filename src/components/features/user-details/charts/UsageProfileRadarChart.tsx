'use client';

import { useTheme } from '@primer/react';
import { Radar } from 'react-chartjs-2';
import type { TooltipItem } from 'chart.js';
import { registerChartJS } from '../../../charts/utils/chartSetup';
import { createRadarChartOptions } from '../../../charts/utils/chartOptions';
import { createRadarDataset } from '../../../charts/utils/chartStyles';
import { chartColors } from '../../../charts/utils/chartColors';
import ChartContainer from '../../../ui/ChartContainer';
import { USAGE_PROFILE_RADAR_METADATA } from '../../../../domain/featureCategories';
import type { UserPresentationSummary } from '../../../../domain/calculators/userPresentationCalculator';

registerChartJS();

interface UsageProfileRadarChartProps {
  clientRequests: UserPresentationSummary['clientRequests'];
  hasReportedClientTraffic: boolean;
  agentModeInteractions: number;
  completionInteractions: number;
}

export default function UsageProfileRadarChart({
  clientRequests,
  hasReportedClientTraffic,
  agentModeInteractions,
  completionInteractions,
}: UsageProfileRadarChartProps) {
  useTheme();
  const requestsByClient = new Map(clientRequests.map(({ key, value }) => [key, value]));
  const interactions = {
    chat_panel_agent_mode: agentModeInteractions,
    code_completion: completionInteractions,
  };

  const radarItems = USAGE_PROFILE_RADAR_METADATA.map((item) => ({
    ...item,
    value: !('clients' in item)
      ? interactions[item.key]
      : hasReportedClientTraffic
        ? item.clients.reduce((sum, client) => sum + (requestsByClient.get(client) ?? 0), 0)
        : null,
  }));

  const chartData = {
    labels: radarItems.map((item) => item.label),
    datasets: [
      createRadarDataset(
        chartColors.indigo.solid,
        'Feature usage',
        radarItems.map((item) => item.value)
      ),
    ],
  };

  const options = createRadarChartOptions({
    tooltipLabelCallback: (context: TooltipItem<'radar'>) => {
      const unit = radarItems[context.dataIndex].unit;
      return `${context.label}: ${context.parsed.r.toLocaleString()} ${unit}`;
    },
  });

  return (
    <ChartContainer
      title="Usage Profile"
      isEmpty={!radarItems.some(({ value }) => value !== null && value > 0)}
      emptyState={hasReportedClientTraffic
        ? 'No model requests for these features or Agent Mode and completion interactions'
        : 'No Agent Mode or completion interactions; model requests not reported'}
      className="h-full flex flex-col"
      chartHeight="flex-1 min-h-0"
      footer={
        <div className="flex flex-wrap justify-center gap-x-5 gap-y-1 text-sm text-muted">
          {radarItems.map((item) => (
            <span key={item.key}>{item.label}: <strong>{item.value?.toLocaleString() ?? 'Not reported'}</strong></span>
          ))}
        </div>
      }
    >
      <Radar data={chartData} options={options} />
    </ChartContainer>
  );
}

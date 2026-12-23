// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { UserDayData } from '../../../../../types/metrics';
import { makeUserDay } from '../../../../../__tests__/factories/metrics';
import { makeIdeTotal } from '../../../../../__tests__/factories/metricTotals';
import { ideColors } from '../../../../charts/utils/chartColors';
import type { CompositionChartProps } from '../../../../charts/CompositionChart';
import DayClientDistributionChart from '../DayClientDistributionChart';

const { compositionChart } = vi.hoisted(() => ({ compositionChart: vi.fn<(props: CompositionChartProps) => void>() }));
vi.mock('../../../../charts/CompositionChart', () => ({
  default: (props: CompositionChartProps) => {
    compositionChart(props);
    return <div>Client composition</div>;
  },
}));

const ideTotals = (ide: string, interactions: number, assumedInteractions = 0) =>
  makeIdeTotal(ide, interactions, { assumed_user_initiated_interaction_count: assumedInteractions });

const dayWith = (totalsByIde: ReturnType<typeof ideTotals>[]): UserDayData => makeUserDay({ totals_by_ide: totalsByIde });

afterEach(cleanup);

describe('DayClientDistributionChart', () => {
  beforeEach(() => compositionChart.mockClear());

  it('draws a doughnut of recorded and assumed interactions per client, including Copilot CLI', () => {
    render(
      <DayClientDistributionChart
        dayMetrics={dayWith([ideTotals('jetbrains', 4), ideTotals('vscode', 2, 8), ideTotals('intellij', 0)])}
        cliInteractionCount={6}
      />,
    );

    expect(compositionChart).toHaveBeenCalledTimes(1);
    expect(compositionChart.mock.lastCall![0]).toMatchObject({
      variant: 'doughnut',
      unit: 'interactions',
      label: 'Interactions by client',
      legendPlacement: 'right',
      entries: [
        { label: 'VS Code', value: 10, color: ideColors.vscode },
        { label: 'JetBrains', value: 4, color: ideColors.jetbrains },
        { label: 'Copilot CLI', value: 6, color: ideColors.copilot_cli },
      ],
    });
  });

  it('shows the empty state when no client has interactions', () => {
    render(
      <DayClientDistributionChart dayMetrics={dayWith([ideTotals('vscode', 0)])} cliInteractionCount={0} />,
    );

    expect(screen.getByRole('heading', { name: 'No client activity recorded' })).toBeTruthy();
    expect(compositionChart).not.toHaveBeenCalled();
  });

  it('uses day-local model requests without adding interactions or CLI prompts', () => {
    const traffic = (client: string, request_count: number) => ({
      client, request_count, session_count: 0,
      token_usage: { prompt_tokens_sum: 0, output_tokens_sum: 0, avg_tokens_per_request: 0 },
      totals_by_model: [],
    });
    const day = {
      ...dayWith([ideTotals('vscode', 99)]),
      totals_by_client: [traffic('opencode', 100), traffic('opencode', 76), traffic('copilot_cli', 0)],
    };
    render(
      <DayClientDistributionChart dayMetrics={day} cliInteractionCount={50} measure="requests" />,
    );
    expect(compositionChart.mock.lastCall?.[0]).toMatchObject({
      unit: 'requests',
      label: 'Requests by client',
      entries: [
        { label: 'OpenCode', value: 176 },
        { label: 'Copilot CLI', value: 0 },
      ],
    });
  });
});

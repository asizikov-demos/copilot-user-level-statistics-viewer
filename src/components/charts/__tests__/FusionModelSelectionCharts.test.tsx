import { renderToStaticMarkup } from 'react-dom/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { ChartData } from 'chart.js';
import { makeAggregatedMetrics } from '../../../__tests__/factories/aggregatedMetrics';
import FusionModelSelectionCharts from '../FusionModelSelectionCharts';

const { doughnut } = vi.hoisted(() => ({
  doughnut: vi.fn<(props: { data: ChartData<'doughnut'> }) => void>(),
}));
vi.mock('react-chartjs-2', () => ({
  Doughnut: (props: { data: ChartData<'doughnut'> }) => {
    doughnut(props);
    return <div />;
  },
}));

describe('FusionModelSelectionCharts', () => {
  beforeEach(() => doughnut.mockClear());

  it('renders a model breakdown per tier with one color per model across tiers', () => {
    const data = makeAggregatedMetrics().models.selectionModeRequests;
    data.reportedRecords = 1;
    data.fusionTiers = [
      { tier: 'fusion_standard', models: [{ model: 'gpt-6-luna', requestCount: 6 }, { model: 'gpt-6.2-sol', requestCount: 2 }] },
      { tier: 'fusion_high', models: [{ model: 'gpt-6.2-sol', requestCount: 3 }, { model: 'unknown', requestCount: 1 }] },
      { tier: 'fusion_max', models: [] },
    ];

    const markup = renderToStaticMarkup(<FusionModelSelectionCharts data={data} />);

    expect(doughnut).toHaveBeenCalledTimes(2);
    const [standard, high] = doughnut.mock.calls.map(([{ data }]) => data);
    expect(standard.labels).toEqual(['gpt-6-luna', 'gpt-6.2-sol']);
    expect(high.labels).toEqual(['gpt-6.2-sol', 'unknown']);
    const standardColors = standard.datasets[0].backgroundColor as string[];
    const highColors = high.datasets[0].backgroundColor as string[];
    expect(highColors[0]).toBe(standardColors[1]);
    expect(new Set([standardColors[0], standardColors[1], highColors[1]]).size).toBe(3);
    expect(markup).toContain('aria-label="Fusion Standard model selection"');
    expect(markup).toContain('No Fusion Max requests reported');
    expect(markup).toContain('12 requests were routed by Fusion');
  });

  it('shows unreported traffic separately from tiers without requests', () => {
    const data = makeAggregatedMetrics().models.selectionModeRequests;
    const markup = renderToStaticMarkup(<FusionModelSelectionCharts data={data} />);
    expect(markup).toContain('Client model traffic not reported');
    expect(doughnut).not.toHaveBeenCalled();
  });
});

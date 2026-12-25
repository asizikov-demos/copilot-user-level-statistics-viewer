// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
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
  afterEach(() => {
    cleanup();
    doughnut.mockClear();
  });

  it('renders a model breakdown per tier with one color per model across tiers', () => {
    const data = makeAggregatedMetrics().models.selectionModeRequests;
    data.reportedRecords = 1;
    data.fusionTiers = [
      { tier: 'fusion_standard', models: [{ model: 'gpt-6-luna', requestCount: 6 }, { model: 'gpt-6.2-sol', requestCount: 2 }] },
      { tier: 'fusion_high', models: [{ model: 'gpt-6.2-sol', requestCount: 3 }, { model: 'unknown', requestCount: 1 }] },
      { tier: 'fusion_max', models: [] },
    ];

    render(<FusionModelSelectionCharts data={data} />);

    expect(doughnut).toHaveBeenCalledTimes(2);
    const [standard, high] = doughnut.mock.calls.map(([{ data }]) => data);
    expect(standard.labels).toEqual(['gpt-6-luna', 'gpt-6.2-sol']);
    expect(high.labels).toEqual(['gpt-6.2-sol', 'unknown']);
    const standardColors = standard.datasets[0].backgroundColor as string[];
    const highColors = high.datasets[0].backgroundColor as string[];
    expect(highColors[0]).toBe(standardColors[1]);
    expect(new Set([standardColors[0], standardColors[1], highColors[1]]).size).toBe(3);
    expect(screen.getByRole('list', { name: 'Fusion Standard model selection' })).toBeTruthy();
    expect(screen.getByText(/No Fusion Max requests reported/)).toBeTruthy();
    expect(screen.queryByText(/Models chosen by Fusion routing|requests were routed by Fusion/)).toBeNull();
  });

  it('shows unreported traffic separately from tiers without requests', () => {
    const data = makeAggregatedMetrics().models.selectionModeRequests;
    render(<FusionModelSelectionCharts data={data} />);
    expect(screen.getAllByRole('heading', { name: 'Client model traffic not reported' })).not.toHaveLength(0);
    expect(doughnut).not.toHaveBeenCalled();
  });
});

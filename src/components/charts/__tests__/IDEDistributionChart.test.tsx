// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react';
import type { ChartData } from 'chart.js';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { IDEStatsData } from '../../../types/metrics';
import IDEDistributionChart from '../IDEDistributionChart';
import { ideColors } from '../utils/chartColors';
import { makeIdeStats } from '../../../__tests__/factories/aggregatedMetrics';

const { doughnut } = vi.hoisted(() => ({ doughnut: vi.fn<(props: { data: ChartData<'doughnut'> }) => void>() }));
vi.mock('react-chartjs-2', () => ({
  Doughnut: (props: { data: ChartData<'doughnut'> }) => {
    doughnut(props);
    return <canvas />;
  },
}));

const clientStats = (ide: string, uniqueUsers: number): IDEStatsData => makeIdeStats(ide, { uniqueUsers });

describe('IDEDistributionChart', () => {
  afterEach(() => {
    cleanup();
    doughnut.mockClear();
  });

  it('draws a doughnut that ranks Copilot CLI with the IDE clients by unique users', () => {
    render(<IDEDistributionChart ideStats={[clientStats('jetbrains', 3), clientStats('vscode', 10)]} cliUsers={7} />);

    const { labels, datasets } = doughnut.mock.lastCall![0].data;
    expect(labels).toEqual(['VS Code', 'Copilot CLI', 'JetBrains']);
    expect(datasets[0].data).toEqual([10, 7, 3]);
    expect(datasets[0].backgroundColor).toEqual([ideColors.vscode, ideColors.copilot_cli, ideColors.jetbrains]);
    expect(screen.getByRole('list', { name: 'Users by client' })).toBeTruthy();
  });

  it('omits the center total because users of several clients count in each segment', () => {
    render(<IDEDistributionChart ideStats={[clientStats('vscode', 10)]} cliUsers={7} />);

    expect(screen.getByRole('list', { name: 'Users by client' })).toBeTruthy();
    expect(screen.queryByText(/Total:/)).toBeNull();
  });

  it('shows the empty state without IDE or CLI users', () => {
    render(<IDEDistributionChart ideStats={[clientStats('vscode', 0)]} cliUsers={0} />);

    expect(screen.getByText('No IDE or CLI usage data available')).toBeTruthy();
    expect(doughnut).not.toHaveBeenCalled();
  });
});

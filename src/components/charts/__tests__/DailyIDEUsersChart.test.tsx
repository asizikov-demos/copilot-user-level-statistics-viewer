// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import DailyIDEUsersChart from '../DailyIDEUsersChart';
import type { DailyIdeUsersData } from '../../../domain/calculators/dailyIdeUsersCalculator';
import { chooseOption, expectSelected, listOptions, querySelect } from '../../../__tests__/helpers/simpleSelect';

const { bar } = vi.hoisted(() => ({ bar: vi.fn() }));
vi.mock('react-chartjs-2', () => ({
  Bar: (props: Record<string, unknown>) => {
    bar(props);
    return <div>Daily IDE users chart</div>;
  },
}));

const data: DailyIdeUsersData = [
  {
    ide: 'vscode',
    totalUniqueUsers: 3,
    daily: [
      { date: '2024-01-15', uniqueUsers: 2 },
      { date: '2024-01-17', uniqueUsers: 3 },
    ],
  },
  {
    ide: 'copilot_cli',
    totalUniqueUsers: 2,
    daily: [{ date: '2024-01-16', uniqueUsers: 2 }],
  },
];

describe('DailyIDEUsersChart', () => {
  const chartProps = {
    reportStartDay: '2024-01-15',
    reportEndDay: '2024-01-17',
  };
  let view: ReturnType<typeof render> | undefined;

  afterEach(() => {
    cleanup();
    view = undefined;
    bar.mockClear();
  });

  function renderChart(chartData: DailyIdeUsersData = data) {
    view = render(<DailyIDEUsersChart data={chartData} {...chartProps} />);
  }

  it('lists clients from most to least popular and selects the most popular by default', () => {
    renderChart();

    expect(listOptions('Client')).toEqual(['VS Code', 'Copilot CLI']);
    expectSelected('Client', 'VS Code');
    expect(bar).toHaveBeenLastCalledWith(expect.objectContaining({
      role: 'img',
      'aria-label': 'Daily IDE Users for VS Code: Jan 15, 2 users; Jan 16, 0 users; Jan 17, 3 users.',
    }));
  });

  it('updates the chart and the legend when another client is selected', () => {
    renderChart();

    chooseOption('Client', 'Copilot CLI');

    expectSelected('Client', 'Copilot CLI');
    expect(bar).toHaveBeenLastCalledWith(expect.objectContaining({
      role: 'img',
      'aria-label': 'Daily IDE Users for Copilot CLI: Jan 15, 0 users; Jan 16, 2 users; Jan 17, 0 users.',
    }));
    // The legend label has no role or name of its own; it is the only "Copilot CLI" text outside the select.
    expect(screen.getAllByText('Copilot CLI').filter(node => !node.closest('button'))).toHaveLength(1);
    expect(screen.queryByText('VS Code')).toBeNull();
  });

  it('falls back to the most popular client when the selection disappears', () => {
    renderChart();

    chooseOption('Client', 'Copilot CLI');
    view!.rerender(<DailyIDEUsersChart data={[data[0]]} {...chartProps} />);

    expectSelected('Client', 'VS Code');
  });

  it('renders the empty state without any client data', () => {
    renderChart([]);

    expect(querySelect('Client')).toBeNull();
    expect(screen.getAllByText('No client usage data available')).toHaveLength(1);
  });
});

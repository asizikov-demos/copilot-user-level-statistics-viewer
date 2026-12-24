// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import CompositionChart from '../CompositionChart';
import type { CompositionEntry } from '../utils/compositionChart';

const { doughnut } = vi.hoisted(() => ({ doughnut: vi.fn() }));
vi.mock('react-chartjs-2', () => ({
  Doughnut: (props: Record<string, unknown>) => {
    doughnut(props);
    return <canvas aria-hidden={props['aria-hidden'] as boolean | undefined} data-testid="composition-canvas" />;
  },
}));

interface DoughnutProps {
  data: { labels: string[]; datasets: Array<{ data: number[]; borderColor: string }> };
  options: { cutout: string | number };
}

const lastDoughnutProps = () => doughnut.mock.calls.at(-1)?.[0] as DoughnutProps & Record<string, unknown>;

const entry = (label: string, value: number): CompositionEntry => ({ label, value, color: `rgb(${value}, 0, 0)` });

const rowTexts = (list: HTMLElement) =>
  within(list)
    .getAllByRole('listitem')
    .map(item => item.textContent);

afterEach(() => {
  cleanup();
  doughnut.mockClear();
  vi.restoreAllMocks();
});

describe('CompositionChart', () => {
  it('draws a pie with a ranked legend of values and shares', () => {
    render(
      <CompositionChart
        variant="pie"
        entries={[entry('JetBrains', 25), entry('Unused', 0), entry('VS Code', 75)]}
        unit="interactions"
        label="Client interactions breakdown"
        surface="muted"
      />,
    );

    const legend = screen.getByRole('list', { name: 'Client interactions breakdown' });
    expect(rowTexts(legend)).toEqual(['VS Code75 interactions75.0%', 'JetBrains25 interactions25.0%']);
    expect(screen.queryByRole('button')).toBeNull();
    expect(screen.queryByText('Total:')).toBeNull();

    const props = lastDoughnutProps();
    expect(props['aria-hidden']).toBe('true');
    expect(props.options.cutout).toBe(0);
    expect(props.data.labels).toEqual(['VS Code', 'JetBrains']);
    expect(props.data.datasets[0].borderColor).toBe('rgb(246, 248, 250)');
  });

  it('draws a doughnut with the total in the center', () => {
    render(
      <CompositionChart
        variant="doughnut"
        entries={[entry('VS Code', 1200), entry('Copilot CLI', 34)]}
        unit="interactions"
        label="Clients breakdown"
        legendPlacement="right"
      />,
    );

    const total = screen.getByText('Total:').parentElement;
    expect(total?.textContent).toBe(`Total: ${(1234).toLocaleString()}interactions`);
    expect(lastDoughnutProps().options.cutout).toBe('62%');
    expect(lastDoughnutProps().data.datasets[0].borderColor).toBe('rgb(255, 255, 255)');
  });

  it('omits the doughnut total when entries overlap', () => {
    render(
      <CompositionChart
        variant="doughnut"
        entries={[entry('VS Code', 10), entry('Copilot CLI', 7)]}
        unit="users"
        label="Users by client"
        showTotal={false}
      />,
    );

    expect(screen.queryByText('Total:')).toBeNull();
    expect(rowTexts(screen.getByRole('list', { name: 'Users by client' }))).toEqual([
      'VS Code10 users58.8%',
      'Copilot CLI7 users41.2%',
    ]);
  });

  it('groups the long tail into an expandable "Other" row', () => {
    render(
      <CompositionChart
        variant="pie"
        entries={[
          entry('Go', 4),
          entry('TypeScript', 40),
          entry('Python', 30),
          entry('Rust', 2),
          entry('Java', 14),
          entry('C#', 10),
        ]}
        unit="generations"
        label="Languages breakdown"
      />,
    );

    const toggle = screen.getByRole('button', { name: /Other \(2\)/ });
    const otherList = document.getElementById(toggle.getAttribute('aria-controls') ?? '');
    expect(toggle.getAttribute('aria-expanded')).toBe('false');
    expect(toggle.textContent).toBe('Other (2)6 generations6.0%');
    expect(otherList?.hidden).toBe(true);
    expect(lastDoughnutProps().data.labels).toEqual(['TypeScript', 'Python', 'Java', 'C#', 'Other']);

    fireEvent.click(toggle);

    expect(toggle.getAttribute('aria-expanded')).toBe('true');
    expect(otherList?.hidden).toBe(false);
    expect(rowTexts(otherList as HTMLElement)).toEqual(['Go4 generations4.0%', 'Rust2 generations2.0%']);
  });

  it('middle-truncates long labels while preserving their full name on focus and hover', async () => {
    const label = 'github-copilot-connector-east-prod';
    const tailLabel = 'github-copilot-connector-west-prod';
    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (this: HTMLElement) {
      return new DOMRect(0, 0, this.classList.contains('w-max') ? (this.textContent?.length ?? 0) * 8 : 144, 20);
    });
    render(
      <CompositionChart
        variant="doughnut"
        entries={[entry(label, 50), entry('One', 20), entry('Two', 15), entry('Three', 10),
          entry(tailLabel, 4), entry('Five', 1)]}
        unit="connections"
        label="MCP servers"
      />,
    );

    const trigger = screen.getByRole('button', { name: label });
    expect(trigger.textContent).toBe('github-…-east-prod');
    const tooltip = screen.getByText(label, { exact: true });
    expect(tooltip.matches(':popover-open')).toBe(false);
    act(() => trigger.focus());
    expect(tooltip.matches(':popover-open')).toBe(true);

    fireEvent.click(screen.getByRole('button', { name: /Other \(2\)/ }));
    const tailTrigger = screen.getByRole('button', { name: tailLabel });
    expect(tailTrigger.textContent).toBe('github-…-west-prod');
    fireEvent.mouseOver(tailTrigger);
    await waitFor(() => expect(screen.getByText(tailLabel, { exact: true }).matches(':popover-open')).toBe(true));
  });

  it('renders nothing without positive values', () => {
    const { container } = render(
      <CompositionChart variant="pie" entries={[entry('Unused', 0)]} unit="interactions" label="Empty breakdown" />,
    );

    expect(container.firstChild).toBeNull();
    expect(doughnut).not.toHaveBeenCalled();
  });

  it('keeps client colors, icons, and values without offering pattern controls', () => {
    render(
      <CompositionChart variant="doughnut" entries={[
        { label: 'VS Code', value: 80, color: '#006EDB', clientKey: 'vscode' },
        { label: 'Azure DevOps', value: 20, color: '#003B70', clientKey: 'azure_devops' },
      ]} unit="users" label="Clients" />,
    );
    expect(screen.queryByRole('checkbox', { name: 'Show client patterns' })).toBeNull();
    const legend = screen.getByRole('list', { name: 'Clients' });
    expect(rowTexts(legend)).toEqual([
      'VS Code80 users80.0%',
      'Azure DevOps20 users20.0%',
    ]);
    // Client icons are decorative, so the only observable trace is an aria-hidden SVG in each row.
    for (const row of within(legend).getAllByRole('listitem')) {
      expect(row.querySelector('svg[aria-hidden="true"]')).toBeTruthy();
    }
    expect(lastDoughnutProps().data.datasets[0]).toMatchObject({ backgroundColor: ['#006EDB', '#003B70'] });
  });
});

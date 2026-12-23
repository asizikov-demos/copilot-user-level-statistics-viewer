// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import ChartContainer from '../ChartContainer';

afterEach(cleanup);

describe('ChartContainer', () => {
  it('omits empty header actions so they cannot wrap into a blank line', () => {
    const { container } = render(
      <ChartContainer title="Skills" description="Reported invocations" stats={[]}>
        <canvas role="img" aria-label="Skills chart" />
      </ChartContainer>
    );
    // The header is role="presentation" and the aside slot has no role, so count the header's children.
    expect(container.querySelector('header')?.childElementCount).toBe(1);
    expect(screen.getByText('Reported invocations')).toBeTruthy();
  });

  it('renders the title, description, stats, summary stats and chart slot', () => {
    const { container } = render(
      <ChartContainer
        title="Engagement"
        description="Daily activity"
        stats={[{ label: 'Peak', value: 12, color: 'stat-color' }, { label: 'Ratio', value: Number.NaN }]}
        summaryStats={[{ value: 5, label: 'Users', sublabel: 'active', colorClass: 'summary-color' }]}
        chartHeight="h-64"
        footer="Footnote"
      >
        <canvas role="img" aria-label="Engagement chart" />
      </ChartContainer>
    );

    expect(container.querySelector('header')?.getAttribute('role')).toBe('presentation');
    expect(screen.getByRole('heading', { level: 3, name: 'Engagement' })).toBeTruthy();
    expect(screen.getByText('Daily activity')).toBeTruthy();
    expect(screen.getByText('Peak:')).toBeTruthy();
    // Caller-supplied color classes are the behaviour under test: they are the only way stat values get colored.
    expect(screen.getByText('12').classList.contains('stat-color')).toBe(true);
    expect(screen.getByText('Ratio:')).toBeTruthy();
    expect(screen.getByText('N/A')).toBeTruthy();
    expect(screen.getByText('5').classList.contains('summary-color')).toBe(true);
    expect(screen.getByText('Users')).toBeTruthy();
    expect(screen.getByText('active')).toBeTruthy();
    const chartSlot = screen.getByRole('img', { name: 'Engagement chart' }).parentElement;
    // The Tailwind height class and print-only autoHeight class are the sizing contract; nothing else exposes them.
    expect(chartSlot?.classList.contains('h-64')).toBe(true);
    expect(chartSlot?.className).not.toContain('autoHeight');
    expect(screen.getByText('Footnote')).toBeTruthy();
  });

  it('marks self-sizing chart slots so print keeps their natural height', () => {
    render(
      <ChartContainer title="Summary" chartHeight="h-auto">
        <ul />
      </ChartContainer>
    );

    const chartSlot = screen.getByRole('list').parentElement;
    // Print-only sizing is applied solely through the autoHeight class.
    expect(chartSlot?.className).toContain('autoHeight');
    expect(chartSlot?.classList.contains('h-auto')).toBe(true);
  });

  it('renders the empty state instead of the chart', () => {
    const { container } = render(
      <ChartContainer title="Engagement" isEmpty emptyState="Nothing yet">
        <canvas role="img" aria-label="Engagement chart" />
      </ChartContainer>
    );

    expect(container.querySelector('header')?.getAttribute('role')).toBe('presentation');
    expect(screen.getByRole('heading', { level: 3, name: 'Engagement' })).toBeTruthy();
    expect(screen.getByRole('heading', { level: 4, name: 'Nothing yet' })).toBeTruthy();
    expect(screen.queryByRole('img', { name: 'Engagement chart' })).toBeNull();
  });
});

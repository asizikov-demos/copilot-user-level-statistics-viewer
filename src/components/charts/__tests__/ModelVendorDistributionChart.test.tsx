// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react';
import type { ChartData } from 'chart.js';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { ModelVendorUsageEntry } from '../../../types/metrics';
import ModelVendorDistributionChart from '../ModelVendorDistributionChart';

const { bar } = vi.hoisted(() => ({ bar: vi.fn<(props: { data: ChartData<'bar'> }) => void>() }));
vi.mock('react-chartjs-2', () => ({
  Bar: (props: { data: ChartData<'bar'> }) => {
    bar(props);
    return <div>Vendor distribution chart</div>;
  },
}));

const entries: ModelVendorUsageEntry[] = [
  { vendor: 'OpenAI', total: 8, dailyData: { '2026-01-15': 5, '2026-01-16': 3 }, users: 2 },
  { vendor: 'Unattributed', total: 2, dailyData: { '2026-01-16': 2 }, users: 1 },
];
const dates = ['2026-01-15', '2026-01-16'];

describe('ModelVendorDistributionChart', () => {
  afterEach(() => {
    cleanup();
    bar.mockClear();
  });

  it('renders the attribution summary excluding unattributed usage', () => {
    render(<ModelVendorDistributionChart entries={entries} dates={dates} totalInteractions={10} />);

    expect(screen.getByRole('heading', { name: 'Model Vendor Distribution' })).toBeTruthy();
    expect(screen.getByText('Vendors Used')).toBeTruthy();
    expect(screen.getByText('80%')).toBeTruthy();
    expect(screen.getByText('Usage Attributed')).toBeTruthy();
  });

  it('renders one series per vendor with zero for days without vendor usage', () => {
    render(<ModelVendorDistributionChart entries={entries} dates={dates} totalInteractions={10} />);

    expect(bar.mock.lastCall![0].data.datasets.map(({ label, data }) => ({ label, data }))).toEqual([
      { label: 'OpenAI', data: [5, 3] },
      { label: 'Unattributed', data: [0, 2] },
    ]);
  });

  it('renders the empty state without vendor data', () => {
    render(<ModelVendorDistributionChart entries={[]} dates={dates} totalInteractions={0} />);

    expect(screen.getByText('No model vendor usage data available')).toBeTruthy();
    expect(bar).not.toHaveBeenCalled();
  });
});

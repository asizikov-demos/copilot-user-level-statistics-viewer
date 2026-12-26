// @vitest-environment jsdom

import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { aggregateMetrics } from '../../../../domain/metricsAggregator';
import { makeMetric } from '../../../../__tests__/factories/metrics';
import { makeCliTotals, makeModelFeatureTotal } from '../../../../__tests__/factories/metricTotals';
import { selectCopilotAppAdoptionReadModel } from '../../../../read-models/copilotAppAdoption';
import CopilotAppAdoptionView from '../CopilotAppAdoptionView';

vi.mock('react-chartjs-2', () => ({
  Bar: ({ 'aria-labelledby': labelledBy, 'aria-describedby': describedBy }: {
    'aria-labelledby'?: string;
    'aria-describedby'?: string;
  }) => <canvas role="img" aria-label={labelledBy ? undefined : 'Mock bar chart'}
    aria-labelledby={labelledBy} aria-describedby={describedBy} />,
  Chart: () => <div role="img" aria-label="Mock mixed chart" />,
}));

afterEach(cleanup);

describe('CopilotAppAdoptionView', () => {
  it('renders all App charts and matching section anchors without CLI labels', () => {
    const metrics = aggregateMetrics([
      makeMetric({
        used_copilot_app: true,
        totals_by_copilot_app: makeCliTotals({ session_count: 2, request_count: 3 }),
        totals_by_model_feature: [makeModelFeatureTotal('gpt-4.1', 'copilot_app', 3)],
      }),
    ]).aggregated;
    const { container } = render(
      <CopilotAppAdoptionView model={selectCopilotAppAdoptionReadModel(metrics)} />
    );

    for (const title of [
      'Copilot App Adoption',
      'Copilot App Adoption Trend',
      'Daily Copilot App Users',
      'Daily Copilot App Sessions',
      'Daily Copilot App Token Usage',
      'Copilot App Models Daily Usage',
    ]) {
      expect(screen.getByRole('heading', { name: title })).toBeTruthy();
    }
    for (const id of ['app-adoption-trend', 'app-daily-users', 'app-daily-sessions', 'app-daily-tokens', 'app-models-usage']) {
      // Section ids are in-page navigation targets; no role exposes them.
      expect(container.querySelector(`[id="${id}"]`)).not.toBeNull();
    }
    expect(container.textContent).not.toContain('CLI');
    expect(screen.getAllByRole('img')).toHaveLength(6);
  });

  it('shows repeat use from the worker instead of a returning-share retention rate', () => {
    const app = (user_id: number, day: string) => makeMetric({ user_id, day, used_copilot_app: true });
    const metrics = aggregateMetrics([
      app(1, '2024-01-02'), app(1, '2024-01-03'), app(2, '2024-01-02'), app(3, '2024-01-31'),
      makeMetric({ user_id: 4, day: '2024-01-04' }),
    ]).aggregated;
    render(<CopilotAppAdoptionView model={selectCopilotAppAdoptionReadModel(metrics)} />);

    expect(screen.getByText('Active on 2+ Days').parentElement?.textContent).toContain('1 of 3 users');
    const averages = screen.getAllByText('Avg Users per Active Day').map(label => label.parentElement?.textContent);
    expect(averages).toHaveLength(2);
    // Four user-days over three active days; the day without App use must not lower either average.
    for (const average of averages) expect(average).toContain('1.3');
    expect(averages[0]).toContain('3 of 31 days had activity');
    expect(screen.getByText(/1 of the 2 people first seen before Jan 25/)).toBeTruthy();
    expect(screen.getByRole('img', {
      name: 'Days of use per person',
      description: /first seen before Jan 25.*Jan 25 or later.*1 day: 1 earlier, 1 recent.*2–4 days: 1 earlier, 0 recent.*5–9 days: 0 earlier, 0 recent.*10\+ days: 0 earlier, 0 recent/i,
    })).toBeTruthy();
    expect(screen.queryByText(/retention/i)).toBeNull();
  });
});

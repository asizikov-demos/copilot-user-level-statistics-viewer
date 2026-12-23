// @vitest-environment jsdom

import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { aggregateMetrics } from '../../../../domain/metricsAggregator';
import { makeMetric } from '../../../../__tests__/factories/metrics';
import { makeCliTotals, makeModelFeatureTotal } from '../../../../__tests__/factories/metricTotals';
import { selectCopilotAppAdoptionReadModel } from '../../../../read-models/copilotAppAdoption';
import CopilotAppAdoptionView from '../CopilotAppAdoptionView';

vi.mock('react-chartjs-2', () => ({
  Bar: () => <div role="img" aria-label="Mock bar chart" />,
  Chart: () => <div role="img" aria-label="Mock mixed chart" />,
}));

afterEach(cleanup);

describe('CopilotAppAdoptionView', () => {
  it('renders all five App charts and matching section anchors without CLI labels', () => {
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
    expect(screen.getAllByRole('img', { name: /^Mock (bar|mixed) chart$/ })).toHaveLength(5);
  });
});

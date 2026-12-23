// @vitest-environment jsdom

import { cleanup, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { aggregateMetrics } from '../../../../domain/metricsAggregator';
import { makeMetric } from '../../../../__tests__/factories/metrics';
import { selectExecutiveSummaryReadModel } from '../../../../read-models/overview';
import ExecutiveSummaryView from '../ExecutiveSummaryView';

afterEach(cleanup);

const model = selectExecutiveSummaryReadModel(aggregateMetrics([
  makeMetric({
    day: '2026-09-01',
    ai_credits_used: 1.25,
    loc_added_sum: -20,
    loc_deleted_sum: 10,
    used_cli: true,
  }),
  makeMetric({ day: '2026-09-03', ai_credits_used: 0.25 }),
]).aggregated);

function brief() {
  return screen.getByRole('article', { name: 'Leadership Brief' });
}

function definitionOf(term: string): string {
  const dt = within(brief()).getByText(term, { selector: 'dt' });
  return dt.nextElementSibling?.textContent ?? '';
}

describe('ExecutiveSummaryView', () => {
  it.each([
    { enterpriseName: 'Acme', enterpriseId: 'enterprise-123', expected: 'Acme' },
    { enterpriseName: null, enterpriseId: 'enterprise-123', expected: 'enterprise-123' },
    { enterpriseName: null, enterpriseId: null, expected: 'N/A' },
  ])('renders enterprise identity: $expected', ({ enterpriseName, enterpriseId, expected }) => {
    render(<ExecutiveSummaryView model={{ ...model, enterpriseId }} enterpriseName={enterpriseName} />);
    expect(within(brief()).getByText(`Enterprise: ${expected}`)).toBeTruthy();
    expect(within(brief()).queryByText(`ID: ${enterpriseId}`) !== null).toBe(enterpriseName !== null && enterpriseId !== null);
  });

  it('formats observed dates, fractional credits, signed LOC, and concentration', () => {
    const { container, unmount } = render(<ExecutiveSummaryView model={model} enterpriseName="Acme" />);

    expect(brief().textContent).toContain('Sep 1, 2026');
    expect(brief().textContent).toContain('Sep 3, 2026');
    expect(definitionOf('AI credits')).toMatch(/^1\.5/);
    expect(within(brief()).getByText('0.75 per recorded user-day')).toBeTruthy();
    expect(definitionOf('Added')).toBe('-20');
    expect(definitionOf('Net change')).toBe('-30');
    expect(brief().textContent).not.toContain('+-');
    const concentration = within(screen.getByRole('region', { name: 'What deserves a closer look' }));
    expect(concentration.getByText(/^100(\.0)?%$/)).toBeTruthy();
    expect(concentration.getByText(/rounded up to a whole user/)).toBeTruthy();
    expect(container.querySelector('canvas')).toBeNull();
    unmount();

    render(
      <ExecutiveSummaryView
        model={{ ...model, summary: { ...model.summary, totalAiCreditsUsed: 0.001, creditsPerUserDay: 0.001 } }}
        enterpriseName={null}
      />
    );
    expect(within(brief()).getByText('0.001 per recorded user-day')).toBeTruthy();
  });

  it.each([false, true])('explains unavailable concentration (negative credits: %s)', hasNegativeUserCredits => {
    render(
      <ExecutiveSummaryView
        model={{ ...model, summary: { ...model.summary, topDecile: null, hasNegativeUserCredits } }}
        enterpriseName={null}
      />
    );

    const concentration = within(screen.getByRole('region', { name: 'What deserves a closer look' }));
    expect(concentration.getByText('Concentration unavailable')).toBeTruthy();
    expect(brief().textContent).not.toContain('highest-consuming 10%');
    expect(concentration.queryByText(/Negative per-user credit totals/) !== null).toBe(hasNegativeUserCredits);
  });

  it('renders an empty report with upload limitations and no manufactured values', () => {
    const empty = selectExecutiveSummaryReadModel(aggregateMetrics([]).aggregated);
    render(
      <ExecutiveSummaryView model={empty} enterpriseName={null} dataWarning="One file failed to load." />
    );

    expect(within(brief()).getByText('No activity records are available for this summary.')).toBeTruthy();
    expect(within(brief()).getByText('No observed activity window')).toBeTruthy();
    expect(screen.queryByRole('heading', { name: 'Suggested discussion' })).toBeNull();
    expect(brief().textContent).not.toMatch(/NaN|Infinity|Invalid Date/);
    expect(within(brief()).getByText('Upload limitation:')).toBeTruthy();
    expect(within(brief()).getByText(/One file failed to load\./)).toBeTruthy();
    expect(screen.queryByRole('button', { name: /Dismiss/ })).toBeNull();
    expect(document.body.textContent).not.toContain('Dismiss');
  });
});

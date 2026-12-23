// @vitest-environment jsdom

import { cleanup, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { makeAggregatedMetrics, makeUserSummary } from '../../../../__tests__/factories/aggregatedMetrics';
import { selectAiCreditsReadModel } from '../../../../read-models/aiCredits';
import AiCreditsView from '../AiCreditsView';
import { computeAiCreditsSummary } from '../../../../domain/calculators/aiCreditsCalculator';

vi.mock('../../../charts/AiCreditsChart', () => ({
  default: () => <div role="img" aria-label="AI credits chart" />,
}));

afterEach(cleanup);

const emptyMessage = 'No AI credit consumption was recorded during the reporting period.';
const sectionIds = [
  'ai-credits-daily-consumption',
  'ai-credits-top-users',
  'ai-credits-usage-distribution',
];

function renderView(model = selectAiCreditsReadModel(makeAggregatedMetrics(), vi.fn())) {
  const { container } = render(<AiCreditsView model={model} />);
  return sectionIds.map(id => {
    // Section ids are in-page navigation targets; no role exposes them.
    const section = container.querySelector<HTMLElement>(`[id="${id}"]`);
    expect(section).not.toBeNull();
    // The scroll margin keeps anchored sections clear of the sticky header; only the class expresses it.
    expect(section?.classList.contains('scroll-mt-28')).toBe(true);
    return section!;
  });
}

describe('AiCreditsView empty states', () => {
  it('uses shared empty-state headings in all three sections without consumption', () => {
    const sections = renderView();

    sections.forEach((section, index) => {
      expect(within(section).getByRole('heading', { level: index === 0 ? 3 : 4, name: emptyMessage })).toBeTruthy();
      expect(within(section).queryByRole('table')).toBeNull();
      expect(within(section).queryByRole('img', { name: 'AI credits chart' })).toBeNull();
    });
    const topUsers = screen.getByRole('region', { name: 'Top 5 Users by AI Credits Consumption' });
    expect(topUsers).toBe(sections[1]);
    expect(within(topUsers).getByText(/share of total credits consumed\./)).toBeTruthy();
    const distribution = screen.getByRole('region', { name: 'Usage Distribution' });
    expect(distribution).toBe(sections[2]);
    expect(within(distribution).getByText(/Averages are calculated per user/)).toBeTruthy();
    // TableCard footers have no landmark role inside a section, so query the semantic element.
    expect(sections[1].querySelector('footer')).toBeNull();
    expect(sections[2].querySelector('footer')).toBeNull();
  });

  it('keeps the empty states for zero-credit daily entries, users, and empty buckets', () => {
    const model = selectAiCreditsReadModel(makeAggregatedMetrics(), vi.fn());
    model.dailyAiCreditsData = [{ date: '2026-10-01', aiCreditsUsed: 0, users: 0 }];
    model.creditsSummary = computeAiCreditsSummary([makeUserSummary({ total_ai_credits_used: 0 })], model.dailyAiCreditsData);

    renderView(model).forEach(section => {
      expect(within(section).getByRole('heading', { name: emptyMessage })).toBeTruthy();
    });
  });

  it('replaces each empty state with its populated chart or table', () => {
    const model = selectAiCreditsReadModel(makeAggregatedMetrics(), vi.fn());
    model.dailyAiCreditsData = [{ date: '2026-10-01', aiCreditsUsed: 5, users: 1 }];
    model.creditsSummary = computeAiCreditsSummary([makeUserSummary({ total_ai_credits_used: 5 })], model.dailyAiCreditsData);
    model.totalAiCreditsUsed = 5;
    model.usageDistributionData = model.usageDistributionData.map(bucket => ({
      ...bucket,
      userCount: 1,
    }));

    const sections = renderView(model);

    sections.forEach(section => expect(section.textContent).not.toContain(emptyMessage));
    expect(within(sections[0]).getByRole('img', { name: 'AI credits chart' })).toBeTruthy();
    expect(within(sections[1]).getByRole('table')).toBeTruthy();
    expect(within(sections[2]).getByRole('table')).toBeTruthy();
  });
});

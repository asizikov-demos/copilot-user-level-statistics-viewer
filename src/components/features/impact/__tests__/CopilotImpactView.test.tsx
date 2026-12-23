// @vitest-environment jsdom
import { cleanup, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { makeAggregatedMetrics } from '../../../../__tests__/factories/aggregatedMetrics';
import { selectCopilotImpactReadModel } from '../../../../read-models/impact';
import { COPILOT_IMPACT_SECTIONS } from '../../../layout/contextSections';
import CopilotImpactView from '../CopilotImpactView';

vi.mock('../../../charts/ModeImpactChart', () => ({
  default: ({ title }: { title: string }) => <h2>{title}</h2>,
}));

afterEach(cleanup);

// Section ids are in-page navigation targets; no role exposes them.
function anchor(container: HTMLElement, id: string): HTMLElement {
  const element = container.querySelector<HTMLElement>(`[id="${id}"]`);
  expect(element).not.toBeNull();
  return element!;
}

describe('CopilotImpactView', () => {
  it('renders the remaining impact charts with matching navigation targets and no Edit Mode chart', () => {
    const { container } = render(
      <CopilotImpactView model={selectCopilotImpactReadModel(makeAggregatedMetrics())} />,
    );

    expect(screen.queryByRole('heading', { name: 'Copilot Edit Mode Impact' })).toBeNull();
    expect(screen.queryByText('Edit Mode Deprecation')).toBeNull();
    expect(COPILOT_IMPACT_SECTIONS.map(section => section.id)).not.toContain('impact-edit');
    expect(screen.getAllByRole('heading', { level: 2 }).map(heading => heading.textContent)).toEqual([
      'Copilot Impact Analysis',
      'Combined Copilot Impact',
      'Copilot Agent Mode Impact',
      'Copilot App Impact',
      'Copilot CLI Impact',
      'Code Completion Impact',
      'Copilot Ask Mode Impact',
      'Copilot Inline Mode Impact',
    ]);
    const [pullRequestSection, ...modeSections] = COPILOT_IMPACT_SECTIONS;
    expect(within(anchor(container, pullRequestSection.id)).getByText(/Pull request data not reported/)).toBeTruthy();
    for (const section of modeSections) {
      expect(within(anchor(container, section.id)).getByRole('heading', { level: 2 })).toBeTruthy();
    }
  });

  it('summarizes reported pull requests above the impact charts', () => {
    const metrics = makeAggregatedMetrics();
    metrics.impact.pullRequestSummary = {
      reportedRecords: 3, reportedUsers: 3, reportedDays: ['2026-12-03'],
      created: 64, createdByCopilot: 0, merged: 50, mergedCreatedByCopilot: 0,
      reviewed: 57, reviewedByCopilot: 95, mergedReviewedByCopilot: 48, usersWithCopilotReviews: 42,
    };
    const { container } = render(<CopilotImpactView model={selectCopilotImpactReadModel(metrics)} />);

    const section = anchor(container, 'impact-pull-requests');
    expect(section.compareDocumentPosition(anchor(container, 'impact-combined')))
      .toBe(Node.DOCUMENT_POSITION_FOLLOWING);
    expect(within(section).getByRole('heading', { name: 'Pull Requests' })).toBeTruthy();
    for (const text of ['64', 'PRs Created', 'PRs Merged', 'of 50 merged PRs', '48', '95', 'for 42 users', '3 users · 1 day']) {
      expect(section.textContent).toContain(text);
    }
  });
});

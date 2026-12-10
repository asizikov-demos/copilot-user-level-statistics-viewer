// @vitest-environment jsdom
import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { makeAggregatedMetrics } from '../../../../__tests__/factories/aggregatedMetrics';
import { selectCopilotImpactReadModel } from '../../../../read-models/impact';
import { COPILOT_IMPACT_SECTIONS } from '../../../layout/contextSections';
import CopilotImpactView from '../CopilotImpactView';

vi.mock('../../../charts/ModeImpactChart', () => ({
  default: ({ title }: { title: string }) => <h2>{title}</h2>,
}));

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
    expect(container.querySelector(`#${pullRequestSection.id}`)?.textContent).toContain('Pull request data not reported');
    for (const section of modeSections) {
      expect(container.querySelector(`#${section.id} h2`)).not.toBeNull();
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

    const section = container.querySelector('#impact-pull-requests');
    expect(section?.compareDocumentPosition(container.querySelector('#impact-combined')!))
      .toBe(Node.DOCUMENT_POSITION_FOLLOWING);
    expect(screen.getByRole('heading', { name: 'Pull Requests' })).toBeTruthy();
    for (const text of ['64', 'PRs Created', 'PRs Merged', 'of 50 merged PRs', '48', '95', 'for 42 users', '3 users · 1 day']) {
      expect(section?.textContent).toContain(text);
    }
  });
});

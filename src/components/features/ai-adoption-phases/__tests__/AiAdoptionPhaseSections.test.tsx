// @vitest-environment jsdom

import { cleanup, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { PhaseAssignmentSection } from '../sections/PhaseAssignmentSection';
import { PhaseComparisonSection } from '../sections/PhaseComparisonSection';
import { PhaseDepthHeader } from '../sections/PhaseDepthHeader';
import type { AiAdoptionPhaseData } from '../../../../domain/calculators';

afterEach(cleanup);

function phaseEntry(phaseNumber: number, userCount: number, version = 'v1'): AiAdoptionPhaseData {
  return {
    phase: { phase_number: phaseNumber, phase: `Phase ${phaseNumber}`, version },
    userCount,
    avgUserInitiatedInteractions: 0,
    totalLocAdded: 0,
    totalLocDeleted: 0,
    avgLocAdded: 0,
    avgLocDeleted: 0,
    avgAiCreditsUsed: 0,
    avgDaysActive: 0,
    topModels: [],
    topClients: [],
    topLanguages: [],
  };
}

// Section ids are in-page navigation targets; no role exposes them.
function anchor(container: HTMLElement, id: string): HTMLElement {
  const element = container.querySelector<HTMLElement>(`[id="${id}"]`);
  expect(element).not.toBeNull();
  return element!;
}

function depthRegion() {
  return screen.getByRole('region', { name: 'Adoption depth' });
}

function ribbonName(): string {
  return screen.getByRole('img', { name: /^Users by AI adoption phase\./ }).getAttribute('aria-label') ?? '';
}

function phaseTerms(): string[] {
  return screen.queryAllByRole('term').map(term => term.textContent ?? '');
}

describe('AI adoption phase sections', () => {
  it('renders comparison empty state behind the comparison anchor', () => {
    const { container } = render(
      <PhaseComparisonSection sectionId="phase-comparison" aiAdoptionPhaseData={[]} />
    );

    expect(within(anchor(container, 'phase-comparison')).getByText(/No AI adoption phase data is available/)).toBeTruthy();
  });

  it('renders phase assignment definitions and the learn-more link', () => {
    const { container } = render(
      <PhaseAssignmentSection sectionId="phase-assignment" versions={['v1']} />
    );

    const section = within(anchor(container, 'phase-assignment'));
    expect(section.getByRole('heading', { level: 3, name: 'How phases are assigned' })).toBeTruthy();
    expect(section.getByText(/Chat-first users/)).toBeTruthy();
    expect(section.getByText(/qualifying feature usage on at least two days in the 28-day period/)).toBeTruthy();
    expect(section.getByText(/This does not mean they used only chat\./)).toBeTruthy();
    expect(section.getByText(/Phase 3/)).toBeTruthy();
    expect(section.getByRole('link', { name: 'Learn more about v1' }).getAttribute('href')).toContain(
      'github.blog/changelog/2026-05-29-copilot-usage-metrics-api-adds-cohorts-for-ai-adoption'
    );
  });

  it('renders the adoption depth header with the lede, ribbon, and phase details', () => {
    render(
      <PhaseDepthHeader
        versions={['v1']}
        aiAdoptionPhaseData={[phaseEntry(0, 96), phaseEntry(1, 702), phaseEntry(2, 318), phaseEntry(3, 132)]}
      />
    );

    expect(screen.queryByRole('heading', { level: 2 })).toBeNull();
    const region = depthRegion();
    expect(within(region).getByText('1,248')).toBeTruthy();
    expect(region.textContent).toContain('1,248 people used Copilot.');
    expect(within(region).getByText('450')).toBeTruthy();
    expect(region.textContent).toContain('450 reached GitHub agent surfaces.');
    expect(within(screen.getByRole('img', { name: /^Users by AI adoption phase\./ })).getByText('56%')).toBeTruthy();
    expect(phaseTerms()).toContain('Chat-first users · 96');
    expect(ribbonName()).toContain('Chat-first users: 96 (8%)');
    expect(phaseTerms()).toContain('Phase 3 · 132');
    expect(within(region).getByText('Two or more agent surfaces, or Copilot app')).toBeTruthy();
    expect(region.textContent).not.toContain('Completions ·');
    expect(region.textContent).not.toContain('Not reported');
  });

  it('accounts for users without a reported phase', () => {
    render(
      <PhaseDepthHeader versions={['v1']} aiAdoptionPhaseData={[phaseEntry(1, 60), phaseEntry(-1, 40)]} />
    );

    const region = depthRegion();
    expect(within(region).getByText('100')).toBeTruthy();
    expect(region.textContent).toContain('100 people used Copilot.');
    expect(phaseTerms()).toContain('Not reported · 40');
    expect(within(screen.getByRole('img', { name: /^Users by AI adoption phase\./ })).getByText('40%')).toBeTruthy();
    expect(region.textContent).not.toContain('reached GitHub agent surfaces');
  });

  it('renders an empty adoption depth header without a ribbon', () => {
    render(<PhaseDepthHeader versions={[]} aiAdoptionPhaseData={[]} />);

    expect(screen.getByRole('heading', { name: /No AI adoption phase data is available/ })).toBeTruthy();
    expect(screen.queryByRole('img')).toBeNull();
  });

  it('uses v2 definitions without the v1 multi-agent rule', () => {
    const { container } = render(<PhaseAssignmentSection sectionId="assignment" versions={['v2']} />);
    expect(screen.getByText('Phase 2 — Agent use')).toBeTruthy();
    expect(screen.getByText('Phase 3 — Agent first')).toBeTruthy();
    expect(screen.getByText(/VS Code Agents window/)).toBeTruthy();
    expect(container.textContent).not.toContain('Multi-agent');
  });

  it('keeps mixed cohorts distinct in the ribbon and comparison table', () => {
    const data = [phaseEntry(2, 30), phaseEntry(2, 70, 'v2')];
    render(
      <>
        <PhaseDepthHeader versions={['v1', 'v2']} aiAdoptionPhaseData={data} />
        <PhaseComparisonSection sectionId="comparison" aiAdoptionPhaseData={data} showVersion />
      </>
    );
    expect(screen.getByRole('heading', { name: /multiple phase definitions/ })).toBeTruthy();
    expect(ribbonName()).toContain('v1 Phase 2: 30 (30%)');
    expect(ribbonName()).toContain('v2 Phase 2: 70 (70%)');
    const table = within(screen.getByRole('table'));
    expect(table.queryByRole('columnheader', { name: 'Avg Interactions' })).toBeNull();
    expect(table.getByText('Phase 2 — Agent first')).toBeTruthy();
    expect(table.getByText('Phase 2 — Agent use')).toBeTruthy();
  });

  it('does not interpret future versions as unreported or infer agent reach', () => {
    const future = phaseEntry(2, 10, 'v3');
    future.phase.phase = 'Experimental';
    render(<PhaseDepthHeader versions={['v3']} aiAdoptionPhaseData={[future]} />);
    expect(ribbonName()).toContain('v3 Experimental: 10 (100%)');
    expect(depthRegion().textContent).not.toContain('Not reported');
    expect(depthRegion().textContent).not.toContain('reached GitHub agent surfaces');
  });
});

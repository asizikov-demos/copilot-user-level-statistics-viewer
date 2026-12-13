import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { PhaseAssignmentSection } from '../sections/PhaseAssignmentSection';
import { PhaseComparisonSection } from '../sections/PhaseComparisonSection';
import { PhaseDepthHeader } from '../sections/PhaseDepthHeader';
import type { AiAdoptionPhaseData } from '../../../../domain/calculators';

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

describe('AI adoption phase sections', () => {
  it('renders comparison empty state behind the comparison anchor', () => {
    const markup = renderToStaticMarkup(
      <PhaseComparisonSection sectionId="phase-comparison" aiAdoptionPhaseData={[]} />
    );

    expect(markup).toContain('id="phase-comparison"');
    expect(markup).toContain('No AI adoption phase data is available');
  });

  it('renders phase assignment definitions and the learn-more link', () => {
    const markup = renderToStaticMarkup(
      <PhaseAssignmentSection sectionId="phase-assignment" versions={['v1']} />
    );

    expect(markup).toContain('id="phase-assignment"');
    expect(markup).toContain('How phases are assigned');
    expect(markup).toContain('Chat-first users');
    expect(markup).toContain('qualifying feature usage on at least two days in the 28-day period');
    expect(markup).toContain('This does not mean they used only chat.');
    expect(markup).toContain('Phase 3');
    expect(markup).toContain('github.blog/changelog/2026-05-29-copilot-usage-metrics-api-adds-cohorts-for-ai-adoption');
  });

  it('renders the adoption depth header with the lede, ribbon, and phase details', () => {
    const markup = renderToStaticMarkup(
      <PhaseDepthHeader
        versions={['v1']}
        aiAdoptionPhaseData={[phaseEntry(0, 96), phaseEntry(1, 702), phaseEntry(2, 318), phaseEntry(3, 132)]}
      />
    );

    expect(markup).not.toContain('<h2');
    expect(markup).toContain('1,248</span> people used Copilot.');
    expect(markup).toContain('450</span> reached GitHub agent surfaces.');
    expect(markup).toContain('>56%<');
    expect(markup).toContain('Chat-first users · <span class="tabular-nums">96</span>');
    expect(markup).toContain('Chat-first users: 96 (8%)');
    expect(markup).toContain('Phase 3 · <span class="tabular-nums">132</span>');
    expect(markup).toContain('Two or more agent surfaces, or Copilot app');
    expect(markup).not.toContain('Completions ·');
    expect(markup).not.toContain('Not reported');
  });

  it('accounts for users without a reported phase', () => {
    const markup = renderToStaticMarkup(
      <PhaseDepthHeader versions={['v1']} aiAdoptionPhaseData={[phaseEntry(1, 60), phaseEntry(-1, 40)]} />
    );

    expect(markup).toContain('100</span> people used Copilot.');
    expect(markup).toContain('Not reported · <span class="tabular-nums">40</span>');
    expect(markup).toContain('>40%<');
    expect(markup).not.toContain('reached GitHub agent surfaces');
  });

  it('renders an empty adoption depth header without a ribbon', () => {
    const markup = renderToStaticMarkup(<PhaseDepthHeader versions={[]} aiAdoptionPhaseData={[]} />);

    expect(markup).toContain('No AI adoption phase data is available');
    expect(markup).not.toContain('role="img"');
  });

  it('uses v2 definitions without the v1 multi-agent rule', () => {
    const markup = renderToStaticMarkup(<PhaseAssignmentSection sectionId="assignment" versions={['v2']} />);
    expect(markup).toContain('Phase 2 — Agent use');
    expect(markup).toContain('Phase 3 — Agent first');
    expect(markup).toContain('VS Code Agents window');
    expect(markup).not.toContain('Multi-agent');
  });

  it('keeps mixed cohorts distinct in the ribbon and comparison table', () => {
    const data = [phaseEntry(2, 30), phaseEntry(2, 70, 'v2')];
    const markup = renderToStaticMarkup(
      <>
        <PhaseDepthHeader versions={['v1', 'v2']} aiAdoptionPhaseData={data} />
        <PhaseComparisonSection sectionId="comparison" aiAdoptionPhaseData={data} showVersion />
      </>
    );
    expect(markup).toContain('multiple phase definitions');
    expect(markup).toContain('v1 Phase 2: 30 (30%)');
    expect(markup).toContain('v2 Phase 2: 70 (70%)');
    expect(markup).toContain('Phase 2 — Agent first');
    expect(markup).toContain('Phase 2 — Agent use');
  });

  it('does not interpret future versions as unreported or infer agent reach', () => {
    const future = phaseEntry(2, 10, 'v3');
    future.phase.phase = 'Experimental';
    const markup = renderToStaticMarkup(<PhaseDepthHeader versions={['v3']} aiAdoptionPhaseData={[future]} />);
    expect(markup).toContain('v3 Experimental: 10 (100%)');
    expect(markup).not.toContain('Not reported');
    expect(markup).not.toContain('reached GitHub agent surfaces');
  });
});

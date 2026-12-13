import type { AIAdoptionPhase } from '../types/metrics';

export function phaseVersion(version: unknown): string {
  const value = typeof version === 'number' ? String(version) : version;
  if (value === '1' || value === '2') return `v${value}`;
  return typeof value === 'string' && value ? value : 'unknown';
}

export function phaseKey(phase: Pick<AIAdoptionPhase, 'version' | 'phase_number'>): string {
  return `${phaseVersion(phase.version)}:${phase.phase_number}`;
}

const commonPhases = [
  {
    phaseNumber: 0,
    name: 'Chat-first users',
    summary: 'Below engagement criteria',
    description: 'Active users who did not meet any phase’s engagement criteria: qualifying feature usage on at least two days in the 28-day period. This does not mean they used only chat.',
  },
  {
    phaseNumber: 1,
    name: 'Code first',
    summary: 'Completions or agent edits',
    description: 'User engaged with inline code completions or agent edits written directly to files.',
  },
];

const v1 = [
  ...commonPhases,
  {
    phaseNumber: 2,
    name: 'Agent first',
    summary: 'One GitHub agent surface',
    description: 'User engaged with exactly one of Copilot cloud agent, Copilot code review, or Copilot CLI.',
  },
  {
    phaseNumber: 3,
    name: 'Multi-agent',
    summary: 'Two or more agent surfaces, or Copilot app',
    description: 'User engaged with two or more Phase 2 surfaces, or with the Copilot app.',
  },
];

const v2 = [
  ...commonPhases,
  {
    phaseNumber: 2,
    name: 'Agent use',
    summary: 'Cloud agent, code review, or CLI',
    description: 'User engaged with Copilot cloud agent, Copilot code review, or Copilot CLI. Using multiple Phase 2 tools does not qualify a user for Phase 3.',
  },
  {
    phaseNumber: 3,
    name: 'Agent first',
    summary: 'Copilot app or VS Code Agents window',
    description: 'User engaged with the Copilot app or the VS Code Agents window.',
  },
];

export function phaseDefinitions(version: string) {
  switch (phaseVersion(version)) {
    case 'v1': return v1;
    case 'v2': return v2;
    default: return [];
  }
}

export function phaseDefinition(phase: AIAdoptionPhase) {
  return phaseDefinitions(phase.version).find(item => item.phaseNumber === phase.phase_number);
}

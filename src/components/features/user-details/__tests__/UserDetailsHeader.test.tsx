// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import UserDetailsHeader from '../sections/UserDetailsHeader';
import type { UserDetailsHeaderReadModel } from '../../../../read-models/userDetails';

const summary: UserDetailsHeaderReadModel = {
  daysActive: 1,
  reportDays: 28,
  activeDaysPercent: 4,
  interactions: 1,
  interactionRank: { rank: 1, totalUsers: 1 },
  topPercent: 100,
  locAdded: 0,
  locDeleted: 0,
  netLoc: 0,
  aiCreditsUsed: 0,
  primaryClient: null,
  surfacesUsed: 1,
  daysSinceLastActive: 0,
};

afterEach(cleanup);

describe('UserDetailsHeader adoption phase', () => {
  it('explains the phase-zero display label without implying chat-only use', () => {
    render(
      <UserDetailsHeader
        userLogin="octocat"
        userId={1}
        aiAdoptionPhase={{ phase_number: 0, phase: 'No Cohort', version: 'v1' }}
        summary={summary}
        onBackToUsers={() => {}}
        onCopyUserLogin={() => {}}
      />
    );

    expect(screen.getByTitle('AI adoption phase 0').textContent).toBe('P0 · Chat-first users');
    const note = screen.getByText(/qualifying feature usage on at least two days in the 28-day period/);
    expect(note.textContent).toContain('This does not mean they used only chat.');
  });
});

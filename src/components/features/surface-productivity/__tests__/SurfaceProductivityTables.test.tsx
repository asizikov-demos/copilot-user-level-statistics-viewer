// @vitest-environment jsdom

import { cleanup, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import type {
  SurfaceCohortSummary,
  SurfaceProductivitySummary,
} from '../../../../types/surfaceProductivity';
import CohortContextTable from '../CohortContextTable';
import SurfaceComparisonTable from '../SurfaceComparisonTable';

const summaries: SurfaceProductivitySummary[] = [
  {
    surface: 'ide',
    uniqueUsers: 12,
    reachPercentage: 80,
    activeUserDays: 48,
    activeDaysPerUser: 4,
    locAdded: 1200,
    locDeleted: 200,
    netLocImpact: 1000,
    netLocPerActiveDay: 20.8,
  },
  {
    surface: 'cli',
    uniqueUsers: 5,
    reachPercentage: 33.3,
    activeUserDays: 10,
    activeDaysPerUser: 2,
    locAdded: 250,
    locDeleted: 50,
    netLocImpact: 200,
    netLocPerActiveDay: 20,
  },
  {
    surface: 'copilotApp',
    uniqueUsers: 2,
    reachPercentage: 13.3,
    activeUserDays: 3,
    activeDaysPerUser: 1.5,
    locAdded: 90,
    locDeleted: 10,
    netLocImpact: 80,
    netLocPerActiveDay: 26.7,
  },
];

afterEach(cleanup);

// LOC direction is conveyed only by color; data-tone is the sole non-class signal for it.
function tonesOf(text: string): (string | null)[] {
  return [...new Set(within(screen.getByRole('table')).getAllByText(text).map(el => el.getAttribute('data-tone')))];
}

const cohorts: SurfaceCohortSummary[] = [
  {
    cohort: 'ideOnly',
    users: 8,
    medianActiveDays: 3,
    medianNetLocImpact: 120,
  },
  {
    cohort: 'cliOnly',
    users: 1,
    medianActiveDays: 2,
    medianNetLocImpact: 40,
  },
  {
    cohort: 'copilotAppOnly',
    users: 0,
    medianActiveDays: 0,
    medianNetLocImpact: 0,
  },
  {
    cohort: 'multiSurface',
    users: 6,
    medianActiveDays: 5,
    medianNetLocImpact: 340,
  },
];

describe('surface productivity tables', () => {
  it('renders every surface with signed LOC totals and per-user averages', () => {
    render(<SurfaceComparisonTable summaries={summaries} />);

    for (const surface of ['IDE', 'CLI', 'Copilot App']) {
      expect(screen.getByRole('rowheader', { name: new RegExp(`^${surface}`) })).toBeTruthy();
    }
    const ideRow = screen.getByRole('rowheader', { name: /^IDE/ }).closest('tr')!;
    expect(within(ideRow).getByText('(80%)')).toBeTruthy();
    expect(tonesOf('+1,200')).toEqual(['positive']);
    expect(tonesOf('-200')).toEqual(['negative']);
    expect(tonesOf('+100')).toEqual(['positive']);
    expect(tonesOf('-16.7')).toEqual(['negative']);
    expect(tonesOf('+25')).toEqual(['positive']);
    expect(tonesOf('-4.2')).toEqual(['negative']);
  });

  it('keeps multi-surface users visible without attributing their outcome to one surface', () => {
    render(<CohortContextTable cohorts={cohorts} />);

    expect(screen.getByRole('rowheader', { name: 'Multiple surfaces' })).toBeTruthy();
    expect(screen.getByText(/do not attribute/)).toBeTruthy();
    expect(screen.getByRole('rowheader', { name: 'Copilot App only' })).toBeTruthy();
  });
});

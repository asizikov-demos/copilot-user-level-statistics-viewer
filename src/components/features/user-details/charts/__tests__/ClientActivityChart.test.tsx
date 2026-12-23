// @vitest-environment jsdom
import { cleanup, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { makeUserDay } from '../../../../../__tests__/factories/metrics';
import { makeFeatureTotal, makeIdeTotal } from '../../../../../__tests__/factories/metricTotals';
import ClientActivityChart from './helpers/PreparedClientActivityChart';

afterEach(cleanup);

describe('ClientActivityChart', () => {
  it.each([false, true])('sorts clients by displayed interactions with CLI present: %s', (includeCli) => {
    const ideAggregates = [
      makeIdeTotal('copilot_app'),
      makeIdeTotal('intellij', 20),
      makeIdeTotal('vscode', 10, { assumed_user_initiated_interaction_count: 40 }),
    ];
    const originalAggregates = structuredClone(ideAggregates);
    const day = makeUserDay({
      used_copilot_app: true,
      totals_by_ide: ideAggregates,
      totals_by_feature: includeCli ? [makeFeatureTotal('copilot_cli', 30)] : [],
    });
    render(
      <ClientActivityChart
        ideAggregates={ideAggregates}
        days={[day]}
        reportStartDay={day.day}
        reportEndDay={day.day}
      />,
    );
    const table = within(screen.getByRole('table'));
    const names = table.getAllByRole('row').slice(1).map(row => within(row).getAllByRole('cell')[0].textContent);

    expect(table.getByRole('columnheader', { name: 'Client' })).toBeTruthy();
    expect(table.queryByRole('columnheader', { name: 'IDE' })).toBeNull();
    expect(names).toEqual(includeCli
      ? ['VS Code', 'Copilot CLI', 'JetBrains', 'Copilot App']
      : ['VS Code', 'JetBrains', 'Copilot App']);
    expect(ideAggregates).toEqual(originalAggregates);
  });

  it.each([
    [0, '+12 / 0'],
    [3, '+12 / -3'],
  ])('shows %s deleted lines as "%s"', (deleted, expected) => {
    const activity = makeIdeTotal('vscode', 1, { loc_added_sum: 12, loc_deleted_sum: deleted });
    const day = makeUserDay({ totals_by_ide: [activity] });
    render(
      <ClientActivityChart
        ideAggregates={[activity]}
        days={[day]}
        reportStartDay={day.day}
        reportEndDay={day.day}
      />,
    );

    expect(screen.getByRole('cell', { name: expected })).toBeTruthy();
  });
});

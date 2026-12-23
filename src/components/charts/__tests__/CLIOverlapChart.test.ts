import { describe, expect, it } from 'vitest';
import { makeIdeStats } from '../../../__tests__/factories/aggregatedMetrics';
import { getCliOverlapIdeRows } from '../CLIOverlapChart';

describe('CLIOverlapChart', () => {
  it('omits the synthetic Copilot App client while retaining normal IDE rows', () => {
    const rows = getCliOverlapIdeRows([
      makeIdeStats('copilot_app', { uniqueUsers: 8, cliOverlapUsers: 0 }),
      makeIdeStats('vscode', { uniqueUsers: 10, cliOverlapUsers: 5 }),
      makeIdeStats('jetbrains', { uniqueUsers: 4, cliOverlapUsers: 1 }),
      makeIdeStats('unused', { uniqueUsers: 0, cliOverlapUsers: 0 }),
    ]);

    expect(rows.map(row => row.ide)).toEqual(['vscode', 'jetbrains']);
  });
});

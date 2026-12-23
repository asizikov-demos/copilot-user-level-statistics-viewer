import { describe, it, expect } from 'vitest';
import { computeSingleUserDetailedMetrics } from '../userDetailCalculator';
import {
  accumulateUserDays,
  cliTotals,
  cliVersion,
  userDetails,
} from './helpers/userDetailFixtures';
import { makeFeatureTotal } from '../../../__tests__/factories/metricTotals';

describe('userDetailCalculator CLI and Copilot App data', () => {
  it('keeps prompt-based summary and feature-first daily CLI interactions separate', () => {
    const details = userDetails([
      {
        day: '2024-01-10',
        totals_by_cli: cliTotals({ prompt_count: 7 }),
        totals_by_feature: [makeFeatureTotal('copilot_cli', 0, {
          user_initiated_interaction_count: 3, loc_added_sum: 20,
        })],
      },
      { day: '2024-01-12', totals_by_cli: cliTotals({ prompt_count: 2 }) },
    ]);
    const summary = details.presentationSummary;

    expect(summary.totalCliPrompts).toBe(9);
    expect(summary.clientInteractions).toContainEqual({ key: 'copilot_cli', value: 9 });
    expect(summary.clientActivity.rows).toMatchObject([{
      ide: 'copilot_cli',
      activity: { user_initiated_interaction_count: 3, loc_added_sum: 20 },
    }]);
    const series = summary.clientActivity.interactions.find(row => row.client === 'copilot_cli')!;
    const index = summary.clientActivity.dates.indexOf('2024-01-10');
    expect(series.values.slice(index, index + 3)).toEqual([3, 0, 2]);
    expect(summary.clientActivity.dates).toHaveLength(31);
  });

  it('copies pull request totals onto the day entry only when reported', () => {
    const pullRequests = { total_created: 2, total_reviewed_by_copilot: 3 };
    const details = userDetails([{ day: '2024-01-10', pull_requests: pullRequests }, { day: '2024-01-11' }]);
    expect(details.days[0].pull_requests).toEqual(pullRequests);
    expect(details.days[0].pull_requests).not.toBe(pullRequests);
    expect('pull_requests' in details.days[1]).toBe(false);
  });

  it('stores Copilot App totals on the day entry', () => {
    const totals = {
      session_count: 1,
      request_count: 90,
      prompt_count: 0,
      token_usage: { avg_tokens_per_request: 138654.93, output_tokens_sum: 49838, prompt_tokens_sum: 12429106 },
    };
    expect(userDetails([{ totals_by_copilot_app: totals }]).days[0].totals_by_copilot_app).toEqual(totals);
  });

  it('preserves null Copilot App totals on the day entry', () => {
    expect(userDetails([{ totals_by_copilot_app: null }]).days[0].totals_by_copilot_app).toBeNull();
  });

  it('preserves and copies the observed Copilot app version on the day entry', () => {
    const version = { app_version: '1.2.3', sampled_at: '2026-12-20T23:10:00Z' };
    const totals = {
      session_count: 1,
      request_count: 2,
      prompt_count: 3,
      token_usage: { output_tokens_sum: 4, prompt_tokens_sum: 5, avg_tokens_per_request: 4.5 },
      last_known_app_version: version,
    };
    const day = userDetails([{ totals_by_copilot_app: totals }]).days[0];

    expect(day.totals_by_copilot_app?.last_known_app_version).toEqual(version);
    expect(day.totals_by_copilot_app?.last_known_app_version).not.toBe(version);
    expect(day.totals_by_copilot_app?.token_usage).toEqual(totals.token_usage);
  });

  it.each([
    {
      name: 'populated',
      totals: cliTotals({
        session_count: 5,
        request_count: 20,
        prompt_count: 15,
        token_usage: { output_tokens_sum: 1000, prompt_tokens_sum: 500, avg_tokens_per_request: 75 },
      }),
    },
    {
      name: 'zero-valued',
      totals: cliTotals({
        session_count: 0,
        request_count: 0,
        prompt_count: 0,
        token_usage: { output_tokens_sum: 0, prompt_tokens_sum: 0, avg_tokens_per_request: 0 },
      }),
    },
  ])('stores $name CLI totals on the day entry', ({ totals }) => {
    expect(userDetails([{ totals_by_cli: totals }]).days[0].totals_by_cli).toEqual(totals);
  });

  it('leaves CLI totals undefined when the metric has none', () => {
    expect(userDetails([{}]).days[0].totals_by_cli).toBeUndefined();
  });

  describe('CLI version history', () => {
    it.each([
      { name: 'no CLI totals', metric: {} },
      { name: 'CLI totals without a version', metric: { totals_by_cli: cliTotals() } },
    ])('is empty with $name', ({ metric }) => {
      expect(userDetails([metric]).cliVersions).toEqual([]);
    });

    it('records the last known CLI version', () => {
      const details = userDetails([{
        totals_by_cli: cliTotals({ last_known_cli_version: cliVersion('1.2.3', '2024-01-15T10:00:00Z') }),
      }]);
      expect(details.cliVersions).toEqual([{ cli_version: '1.2.3', sampled_at: '2024-01-15T10:00:00Z' }]);
    });

    it('deduplicates a repeated version, keeping the latest sample', () => {
      const details = userDetails([
        { day: '2024-01-10', totals_by_cli: cliTotals({ last_known_cli_version: cliVersion('1.0.0', '2024-01-10T08:00:00Z') }) },
        { day: '2024-01-15', totals_by_cli: cliTotals({ last_known_cli_version: cliVersion('1.0.0', '2024-01-15T12:00:00Z') }) },
      ]);
      expect(details.cliVersions).toEqual([{ cli_version: '1.0.0', sampled_at: '2024-01-15T12:00:00Z' }]);
    });

    it('keeps distinct versions sorted by most recent sample first', () => {
      const details = userDetails([
        { day: '2024-01-10', totals_by_cli: cliTotals({ last_known_cli_version: cliVersion('1.0.0', '2024-01-10T08:00:00Z') }) },
        { day: '2024-01-20', totals_by_cli: cliTotals({ last_known_cli_version: cliVersion('2.0.0', '2024-01-20T14:00:00Z') }) },
      ]);
      expect(details.cliVersions.map(v => v.cli_version)).toEqual(['2.0.0', '1.0.0']);
    });
  });

  describe('dailyCliImpact', () => {
    it('reports LOC from the copilot_cli feature', () => {
      const details = userDetails([{
        totals_by_cli: cliTotals(),
        totals_by_feature: [makeFeatureTotal('copilot_cli', 0, { loc_added_sum: 100, loc_deleted_sum: 20 })],
      }]);
      expect(details.dailyCliImpact[0]).toMatchObject({ locAdded: 100, locDeleted: 20 });
    });

    it('reports no CLI LOC when only non-CLI features are present', () => {
      const details = userDetails([{
        totals_by_feature: [makeFeatureTotal('code_completion', 0, { loc_added_sum: 200, loc_deleted_sum: 50 })],
      }]);
      expect(details.dailyCliImpact.filter(d => d.locAdded > 0 || d.locDeleted > 0)).toEqual([]);
    });
  });

  it('rebuilds detached daily and period customizations in input order on each profile request', () => {
    const skill = { skill: 'build', user_initiated_interaction_count: 2 };
    const acc = accumulateUserDays([
      { day: '2024-01-12', totals_by_skill: [skill, { skill: 'build', interaction_count: 3 }] },
      {
        day: '2024-01-10',
        totals_by_skill: [{ skill: 'build', interaction_count: 0, user_initiated_interaction_count: -1 }],
        totals_by_mcp: [{ mcp: 'docs' }],
        totals_by_custom_agent: [],
        distinct_slash_cmd_use_count: 0,
      },
    ]);
    skill.user_initiated_interaction_count = 100;
    const first = computeSingleUserDetailedMetrics(acc, 1)!;
    first.days[0].cliCustomizations![0].items.length = 0;
    const details = computeSingleUserDetailedMetrics(acc, 1)!;
    expect(details.days.map(day => day.day)).toEqual(['2024-01-12', '2024-01-10']);
    expect(details.days[0].cliCustomizations?.[0].items).toMatchObject([{ name: 'build', interactionCount: 5 }]);
    expect(details.days[1].cliCustomizations).toMatchObject([
      { category: 'skill', observedInteractions: 0 },
      { category: 'custom_agent', observedInteractions: 0 },
      { category: 'mcp', observedInteractions: null, items: [{ name: 'docs', interactionCount: null }] },
      { category: 'slash_cmd', distinctItems: 0, observedInteractions: null },
    ]);
    expect(details.cliCustomizations[0]).toMatchObject({
      observedInteractions: 5, legacyEntryCount: 1, items: [{ name: 'build', daysInvoked: 1 }],
    });
  });

  it('still rejects invalid customization counts during upload, before requesting a profile', () => {
    expect(() => accumulateUserDays([{ distinct_mcp_use_count: -1 }])).toThrow('Invalid CLI customization count');
    expect(() => accumulateUserDays([{ totals_by_skill: [{ skill: 'build', interaction_count: -1 }] }]))
      .toThrow('Invalid CLI customization count');
  });

  it('keeps malformed customization tie-sort failures at upload time', () => {
    const malformed = JSON.parse('[{"skill":"build","interaction_count":1},{"interaction_count":1}]');
    expect(() => accumulateUserDays([{ totals_by_skill: malformed }])).toThrow();
    expect(userDetails([{ totals_by_skill: [malformed[1]] }]).cliCustomizations[0].observedInteractions).toBe(1);
  });

  it('preserves reported empty iterable customization fields', () => {
    const details = userDetails([JSON.parse('{"totals_by_skill":""}')]);
    expect(details.cliCustomizations[0]).toMatchObject({ entriesReportedRecords: 1, observedInteractions: 0 });
  });

  it('retains customization summaries independently of CLI flags, sessions, and other users', () => {
    const acc = accumulateUserDays([
      {
        used_cli: false,
        totals_by_skill: [{ skill: 'other', user_initiated_interaction_count: 5 }],
        distinct_skill_use_count: 3,
      },
      {
        user_id: 2,
        totals_by_skill: [{ skill: 'other', interaction_count: 100 }],
        distinct_skill_use_count: 4,
      },
    ]);

    const details = computeSingleUserDetailedMetrics(acc, 1)!;
    expect(details.cliCustomizations[0]).toMatchObject({
      observedInteractions: 5,
      averageDistinctItems: 3,
      legacyEntryCount: 1,
    });
    expect(details.days[0].totals_by_cli).toBeUndefined();
    expect(details.days[0]).not.toHaveProperty('totals_by_skill');
    expect(details.days[0].cliCustomizations?.[0]).toEqual({
      category: 'skill',
      observedInteractions: 5,
      distinctItems: 3,
      legacyEntryCount: 1,
      items: [{ name: 'other', interactionCount: 5, daysInvoked: 1, averagePerDay: 5 }],
    });
    expect(details.totalModelRequests).toBe(0);
    expect(computeSingleUserDetailedMetrics(acc, 2)!.cliCustomizations[0].observedInteractions).toBe(100);
  });
});

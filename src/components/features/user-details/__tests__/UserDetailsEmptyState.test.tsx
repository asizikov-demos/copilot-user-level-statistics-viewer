// @vitest-environment jsdom
import { cleanup, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { NavigationProvider } from '../../../../state/NavigationContext';
import { makeUserSummary } from '../../../../__tests__/factories/aggregatedMetrics';
import { makeMetric, makeUserDay } from '../../../../__tests__/factories/metrics';
import { aggregateMetrics } from '../../../../domain/metricsAggregator';
import { computeSingleUserDetailedMetrics } from '../../../../domain/calculators/userDetailCalculator';
import type { UserDetailedMetrics } from '../../../../types/aggregatedMetrics';
import type { CopilotMetrics, UserSummary } from '../../../../types/metrics';
import UserDetailsView from '../UserDetailsView';
import { makeUserDetails, makeUserDetailsViewModel } from './helpers/userDetailsFixtures';

vi.mock('react-chartjs-2', () => ({
  Chart: () => null,
  Bar: () => null,
  Line: () => null,
  Pie: () => null,
  Doughnut: () => null,
  Radar: () => null,
}));

const EMPTY_STATE_HEADING = 'No detailed activity data';

afterEach(cleanup);

const metrics = {
  user_initiated_interaction_count: 1,
  assumed_user_initiated_interaction_count: 0,
  code_generation_activity_count: 1,
  code_acceptance_activity_count: 1,
  loc_added_sum: 1,
  loc_deleted_sum: 0,
  loc_suggested_to_add_sum: 1,
  loc_suggested_to_delete_sum: 0,
};

function renderView(details: Partial<UserDetailedMetrics> = {}, summary: Partial<UserSummary> = {}) {
  const model = makeUserDetailsViewModel({
    userDetails: makeUserDetails(details),
    userSummary: makeUserSummary(summary),
  });
  return render(<NavigationProvider><UserDetailsView model={model} /></NavigationProvider>);
}

function hasEmptyState() {
  return screen.queryByRole('heading', { name: EMPTY_STATE_HEADING }) !== null;
}

function legendRows(name: string) {
  return within(screen.getByRole('list', { name })).getAllByRole('listitem').map(row => row.textContent);
}

describe('user profile pull request statistics', () => {
  function renderPullRequests(metrics: Partial<CopilotMetrics>[]) {
    const { userDetailAccumulator } = aggregateMetrics(metrics.map(makeMetric));
    const details = computeSingleUserDetailedMetrics(userDetailAccumulator, 1)!;
    const { container } = renderView(details);
    const section = within(container.querySelector<HTMLElement>('#user-details-pull-requests')!);
    const heading = section.getByRole('heading', { name: 'Copilot Review Coverage' });
    const card = heading.closest<HTMLElement>('[data-component="ChartContainer"]')!;
    return { section, card: within(card) };
  }

  it('leads with Copilot review coverage of merged PRs and lists the other totals for the selected user', () => {
    const { section, card } = renderPullRequests([
      { day: '2024-01-15', pull_requests: {
        total_created: 12, total_created_by_copilot: 3, total_merged: 9, total_merged_created_by_copilot: 2,
        total_merged_reviewed_by_copilot: 4, total_reviewed: 2, total_reviewed_by_copilot: 14,
      } },
      { day: '2024-01-16', pull_requests: { total_created: 2 } },
      { day: '2024-01-16', pull_requests: {
        total_created: 3, total_created_by_copilot: 1, total_merged: 4, total_merged_created_by_copilot: 1,
        total_merged_reviewed_by_copilot: 2, total_reviewed: 1, total_reviewed_by_copilot: 7,
      } },
      { day: '2024-01-17' },
      { day: '2024-01-18', user_id: 2, pull_requests: { total_created: 100 } },
    ]);

    expect(section.getAllByRole('heading').map(heading => heading.textContent)).toEqual(['Copilot Review Coverage']);
    expect(card.getByText('Reported days:').parentElement?.textContent).toBe('Reported days: 2');
    expect(card.getByText('46%')).toBeTruthy();
    expect(card.getByText('6 of 13 merged PRs had a Copilot review')).toBeTruthy();
    expect(card.getByText('Created').parentElement?.textContent).toBe('Created17 4 by Copilot');
    expect(card.getByText('Merged PRs created by Copilot').parentElement?.textContent).toBe('Merged PRs created by Copilot3 of 13 merged');
    expect(card.getByText('Reviewed by user').parentElement?.textContent).toBe('Reviewed by user3 pull requests');
    expect(card.getByText('Copilot reviews').parentElement?.textContent).toBe('Copilot reviews21 counted separately');
  });

  it('shows zero counts when pull requests are reported with no activity', () => {
    const { card } = renderPullRequests([{ pull_requests: { total_created: 0 } }]);

    expect(card.getByText('N/A')).toBeTruthy();
    expect(card.getByText('No merged PRs reported')).toBeTruthy();
    expect(card.getByText('Created').parentElement?.textContent).toBe('Created0 0 by Copilot');
  });

  it('shows an empty state instead of zero counts when pull requests are not reported', () => {
    const { card } = renderPullRequests([{}, { day: '2024-01-16', pull_requests: null }]);

    expect(card.getByRole('heading', { name: 'No pull request data reported' })).toBeTruthy();
    expect(card.queryByText('Created')).toBeNull();
  });
});

describe('user profile empty state', () => {
  describe('Copilot App version observations', () => {
    function appTotals(
      version: { app_version: string; sampled_at: string } | null | undefined,
    ) {
      return {
        session_count: 0,
        request_count: 0,
        prompt_count: 0,
        token_usage: { output_tokens_sum: 0, prompt_tokens_sum: 0, avg_tokens_per_request: 0 },
        ...(version === undefined ? {} : { last_known_app_version: version }),
      };
    }

    function detailsForAppVersion(
      version: { app_version: string; sampled_at: string } | null | undefined,
    ) {
      const { userDetailAccumulator } = aggregateMetrics([makeMetric({
        totals_by_copilot_app: appTotals(version),
      })]);
      return computeSingleUserDetailedMetrics(userDetailAccumulator, 1)!;
    }

    it('shows the reported version and sample date in Activity by Client', () => {
      renderView(detailsForAppVersion({
        app_version: '1.2.3',
        sampled_at: '2024-01-15T10:30:00.123Z',
      }));

      expect(screen.getByRole('heading', { name: 'Activity by Client' })).toBeTruthy();
      const observations = screen.getByRole('heading', { name: 'Client Version Observations' });
      const section = within(observations.parentElement!.parentElement!);
      expect(section.getByText('Copilot App')).toBeTruthy();
      expect(section.getByText('1.2.3')).toBeTruthy();
      expect(section.getByText('2024-01-15T10:30:00.123Z')).toBeTruthy();
      expect(section.getByText(/reported observations/)).toBeTruthy();
      expect(section.getByText(/not indicate whether a version is current or supported/)).toBeTruthy();
    });

    it('keeps repeated versions as separate reported samples instead of choosing a cross-report latest', () => {
      const { userDetailAccumulator } = aggregateMetrics([
        makeMetric({
          day: '2024-01-15',
          totals_by_copilot_app: appTotals({
            app_version: '1.2.3',
            sampled_at: '2024-01-15T10:30:00Z',
          }),
        }),
        makeMetric({
          day: '2024-01-16',
          totals_by_copilot_app: appTotals({
            app_version: '1.2.3',
            sampled_at: '2024-01-16T10:30:00Z',
          }),
        }),
      ]);
      renderView(computeSingleUserDetailedMetrics(userDetailAccumulator, 1)!);

      expect(screen.getByText('2024-01-15T10:30:00Z')).toBeTruthy();
      expect(screen.getByText('2024-01-16T10:30:00Z')).toBeTruthy();
    });

    it.each([
      ['absent', undefined],
      ['null', null],
      ['empty', { app_version: '', sampled_at: '2024-01-15T10:30:00Z' }],
    ] as const)('does not render a version observation when it is %s', (_state, version) => {
      renderView(detailsForAppVersion(version));

      expect(screen.queryByRole('heading', { name: 'Client Version Observations' })).toBeNull();
    });
  });

  it('keeps ordinary plugin-version reporting without showing historical upgrade inference', () => {
    const { userDetailAccumulator } = aggregateMetrics([makeMetric({
      totals_by_ide: [{
        ...metrics,
        ide: 'vscode',
        last_known_ide_version: { ide_version: '1.138.0', sampled_at: '2026-10-07T00:00:00Z' },
        last_known_plugin_version: { plugin: 'copilot', plugin_version: '0.37.0', sampled_at: '2026-10-07T00:00:00Z' },
      }],
    })]);
    const details = computeSingleUserDetailedMetrics(userDetailAccumulator, 1)!;
    renderView(details);
    expect(screen.queryByText(/Historical client version guidance/)).toBeNull();
    expect(screen.getByText('0.37.0')).toBeTruthy();
  });

  it('shows when all detail aggregates are empty', () => {
    renderView();
    expect(hasEmptyState()).toBe(true);
  });

  it('renders feature activity with the shared table-card header and explanation', () => {
    renderView({ featureAggregates: [{ feature: 'chat_panel_agent_mode', ...metrics }] });

    expect(screen.getByRole('heading', { name: 'Activity by Feature' })).toBeTruthy();
    expect(screen.getByText('Interactions, code generation, acceptances, and suggested or actual LOC changes grouped by feature.')).toBeTruthy();
  });

  describe('user profile client distribution', () => {
    function clientTraffic(requestCount = 176): UserDetailedMetrics['clientTraffic'] {
      return {
        summary: {
          recordCount: 2, reportedRecords: 2, activeUsers: 1,
          clients: [
            { client: 'copilot_cli', requestCount: 0 },
            { client: 'opencode', requestCount },
            { client: 'vscode', requestCount: requestCount > 0 ? 24 : 0 },
          ].map(client => ({
            ...client, promptTokens: 20, outputTokens: 10,
            avgTokensPerRequest: null, activeUsers: 1, reportedSessionCount: 0, models: [],
          })),
        },
        daily: [],
      };
    }

    it.each([false, true])('uses client requests when interactions are missing or zero-only: %s', (hasZeroRows) => {
      renderView({
        clientTraffic: clientTraffic(),
        ideAggregates: hasZeroRows ? [{ ide: 'copilot_cli', ...metrics, user_initiated_interaction_count: 0 }] : [],
      });
      expect(screen.getByRole('heading', { name: 'Clients' })).toBeTruthy();
      expect(screen.queryByRole('list', { name: 'Interactions by client' })).toBeNull();
      expect(legendRows('Requests by client')).toEqual(['OpenCode176 requests88.0%', 'VS Code24 requests12.0%']);
    });

    it.each(['legacy', 'assumed', 'cli'])('prefers positive %s interactions and never adds requests', source => {
      renderView({
        clientTraffic: clientTraffic(),
        ideAggregates: source === 'cli' ? [] : [{
          ide: 'vscode', ...metrics,
          user_initiated_interaction_count: source === 'legacy' ? 7 : 0,
          assumed_user_initiated_interaction_count: source === 'assumed' ? 7 : 0,
        }],
        days: source === 'cli' ? [makeUserDay({
          totals_by_cli: {
            prompt_count: 7, session_count: 0, request_count: 10,
            token_usage: { prompt_tokens_sum: 20, output_tokens_sum: 10, avg_tokens_per_request: 3 },
          },
        })] : [],
      });
      expect(screen.getByRole('heading', { name: 'Clients' })).toBeTruthy();
      expect(screen.queryByRole('list', { name: 'Requests by client' })).toBeNull();
      const rows = legendRows('Interactions by client');
      expect(rows.some(row => row?.includes('7 interactions'))).toBe(true);
      expect(rows.join('')).not.toContain('OpenCode');
    });

    it('keeps the existing empty state when neither source has positive values', () => {
      renderView({ clientTraffic: clientTraffic(0) });
      expect(screen.getByRole('heading', { name: 'Clients' })).toBeTruthy();
      expect(screen.queryByRole('list', { name: 'Requests by client' })).toBeNull();
      expect(screen.getAllByRole('heading', { name: 'No data available' })).toHaveLength(3);
    });
  });

  describe('user profile model distribution', () => {
    function modelTraffic(requestCount = 10): UserDetailedMetrics['clientTraffic'] {
      const counts = { requestCount, promptTokens: 20, outputTokens: 10, avgTokensPerRequest: 3, activeUsers: 1 };
      return {
        summary: {
          recordCount: 2, reportedRecords: 2, activeUsers: 1,
          clients: ['opencode', 'copilot_cli'].map(client => ({
            ...counts, client, reportedSessionCount: 0,
            models: [
              { ...counts, model: 'gpt-4o', modelSelectionMode: 'user_selected' },
              { ...counts, model: 'gpt-4o', modelSelectionMode: 'auto' },
              { ...counts, requestCount: 0, model: 'claude-3.7-sonnet', modelSelectionMode: 'user_selected' },
              { ...counts, requestCount: requestCount > 0 ? 2 : 0, model: 'unknown', modelSelectionMode: 'user_selected' },
            ],
          })),
        },
        daily: [],
      };
    }

    it.each([false, true])('falls back to requests across clients and selection modes with zero interaction rows: %s', (hasZeroRows) => {
      renderView({
        clientTraffic: modelTraffic(),
        modelFeatureAggregates: hasZeroRows
          ? [{ model: 'claude-3.7-sonnet', feature: 'chat_panel_agent_mode', ...metrics, user_initiated_interaction_count: 0 }]
          : [],
      });
      expect(screen.getByRole('heading', { name: 'Models' })).toBeTruthy();
      expect(legendRows('Requests by model')).toEqual(['GPT-4o40 requests90.9%', 'Unknown Model4 requests9.1%']);
      expect(screen.getByRole('heading', { name: 'Activity by Model and Feature' })).toBeTruthy();
      expect(screen.getByRole('button', { name: 'Model activity data source: Server-side model requests' })).toBeTruthy();
    });

    it.each([false, true])('prefers positive model interactions over requests with assumed interactions: %s', (assumed) => {
      renderView({
        clientTraffic: modelTraffic(),
        modelFeatureAggregates: [{
          model: 'claude-3.7-sonnet', feature: 'chat_panel_agent_mode', ...metrics,
          user_initiated_interaction_count: assumed ? 0 : 7,
          assumed_user_initiated_interaction_count: assumed ? 7 : 0,
        }],
      });
      expect(screen.getByRole('heading', { name: 'Models' })).toBeTruthy();
      expect(screen.queryByRole('list', { name: 'Requests by model' })).toBeNull();
      const legend = within(screen.getByRole('list', { name: 'Interactions by model' }));
      expect(legend.getAllByRole('listitem').map(row => row.textContent)).toEqual(['Claude 3.7 Sonnet7 interactions100.0%']);
      expect(legend.queryByText('GPT-4o')).toBeNull();
    });

    it.each(['constructor', '__proto__', 'toString'])('preserves requests for model identifier %s', model => {
      const traffic = modelTraffic();
      for (const client of traffic.summary.clients) {
        client.models = client.models.slice(0, 2).map(row => ({ ...row, model }));
      }

      renderView({ clientTraffic: traffic });

      const rows = legendRows('Requests by model');
      expect(rows).toHaveLength(1);
      expect(rows[0]).toMatch(/40 requests100\.0%$/);
    });

    it('keeps the existing model empty state when neither source has positive values', () => {
      renderView({ clientTraffic: modelTraffic(0) });
      expect(screen.getByRole('heading', { name: 'Models' })).toBeTruthy();
      expect(screen.queryByRole('list', { name: 'Requests by model' })).toBeNull();
      expect(screen.getAllByRole('heading', { name: 'No data available' })).toHaveLength(3);
    });

    it.each([
      ['gpt-4o', 'GPT-4o'],
      ['claude-3.7-sonnet', 'Claude 3.7 Sonnet'],
      ['some-new-model', 'Some new model'],
      ['unknown', 'Unknown Model'],
    ])('uses %s as %s in the summary donut legend', (model, displayName) => {
      renderView({
        modelFeatureAggregates: [{ model, feature: 'chat_panel_agent_mode', ...metrics }],
      });

      const legend = within(screen.getByRole('list', { name: 'Interactions by model' }));
      expect(legend.getByText(displayName)).toBeTruthy();
      if (model !== displayName) expect(legend.queryByText(model)).toBeNull();
      expect(legend.getByText('100.0%')).toBeTruthy();
    });
  });

  it.each([
    ['ide', { ideAggregates: [{ ide: 'vscode', ...metrics }] }],
    ['feature', { featureAggregates: [{ feature: 'chat_panel_agent_mode', ...metrics }] }],
    ['language', { languageFeatureAggregates: [{ language: 'typescript', feature: 'code_completion', ...metrics }] }],
    ['model', { modelFeatureAggregates: [{ model: 'gpt-5', feature: 'chat_panel_agent_mode', ...metrics }] }],
  ] as Array<[string, Partial<UserDetailedMetrics>]>)('hides when only %s aggregates are populated', (_name, details) => {
    renderView(details);
    expect(hasEmptyState()).toBe(false);
  });

  it('hides for CLI-only data, including reported-zero totals', () => {
    const cliDay = makeUserDay({
      totals_by_cli: {
        session_count: 0,
        request_count: 0,
        prompt_count: 0,
        token_usage: { output_tokens_sum: 0, prompt_tokens_sum: 0, avg_tokens_per_request: 0 },
      },
    });
    renderView({ days: [cliDay] });
    expect(hasEmptyState()).toBe(false);
    cleanup();
    renderView({ featureAggregates: [{ feature: 'copilot_cli', ...metrics }] });
    expect(hasEmptyState()).toBe(false);
  });

  it('still shows when only Cloud Agents usage is present', () => {
    renderView({}, { used_copilot_coding_agent: true });
    expect(hasEmptyState()).toBe(true);
  });
});

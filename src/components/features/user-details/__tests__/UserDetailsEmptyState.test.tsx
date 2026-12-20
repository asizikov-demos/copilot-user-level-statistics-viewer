// @vitest-environment jsdom
import { renderToStaticMarkup } from 'react-dom/server';
import { within } from '@testing-library/dom';
import { describe, expect, it, vi } from 'vitest';
import { NavigationProvider } from '../../../../state/NavigationContext';
import { makeUserSummary } from '../../../../__tests__/factories/aggregatedMetrics';
import { makeMetric } from '../../../../__tests__/factories/metrics';
import { aggregateMetrics } from '../../../../domain/metricsAggregator';
import { computeSingleUserDetailedMetrics } from '../../../../domain/calculators/userDetailCalculator';
import type { UserDetailedMetrics } from '../../../../types/aggregatedMetrics';
import type { CopilotMetrics, UserSummary } from '../../../../types/metrics';
import UserDetailsView from '../UserDetailsView';
import { makeUserDay, makeUserDetails, makeUserDetailsViewModel } from './helpers/userDetailsFixtures';

vi.mock('react-chartjs-2', () => ({
  Chart: () => null,
  Bar: () => null,
  Line: () => null,
  Pie: () => null,
  Doughnut: () => null,
  Radar: () => null,
}));

const EMPTY_STATE_TEST_ID = 'user-details-empty-state';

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

function render(details: Partial<UserDetailedMetrics> = {}, summary: Partial<UserSummary> = {}) {
  const model = makeUserDetailsViewModel({
    userDetails: makeUserDetails(details),
    userSummary: makeUserSummary(summary),
  });
  return renderToStaticMarkup(
    <NavigationProvider><UserDetailsView model={model} /></NavigationProvider>,
  );
}

describe('user profile pull request statistics', () => {
  function renderPullRequests(metrics: Partial<CopilotMetrics>[]) {
    const { userDetailAccumulator } = aggregateMetrics(metrics.map(makeMetric));
    const details = computeSingleUserDetailedMetrics(userDetailAccumulator, 1)!;
    const container = document.createElement('div');
    container.innerHTML = render(details);
    const section = within(container.querySelector<HTMLElement>('#user-details-pull-requests')!);
    const heading = section.getByRole('heading', { name: 'Pull Request Statistics' });
    const card = heading.closest<HTMLElement>('[data-component="ChartContainer"]')!;
    return { section, card: within(card) };
  }

  it('shows report totals and distinct reporting days for the selected user above the daily chart', () => {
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

    expect(section.getAllByRole('heading').map(heading => heading.textContent)).toEqual([
      'Pull Request Statistics', 'Daily Pull Requests',
    ]);
    expect(card.getByText('Reported days:').parentElement?.textContent).toBe('Reported days: 2');
    expect(card.getByText('Created').parentElement?.textContent).toBe('17Created4 by Copilot');
    expect(card.getByText('Merged').parentElement?.textContent).toBe('13Merged3 created by Copilot');
    expect(card.getByText('Merged with Copilot review').parentElement?.textContent).toBe('6Merged with Copilot review');
    expect(card.getByText('Reviewed by user').parentElement?.textContent).toBe('3Reviewed by user');
    expect(card.getByText('Copilot reviews').parentElement?.textContent).toBe('21Copilot reviews');
  });

  it('shows zero counts when pull requests are reported with no activity', () => {
    const { section, card } = renderPullRequests([{ pull_requests: { total_created: 0 } }]);

    expect(card.getByText('Created').parentElement?.textContent).toBe('0Created0 by Copilot');
    expect(section.getByRole('heading', { name: 'Daily Pull Requests' })).toBeTruthy();
  });

  it('shows an empty state instead of zero counts when pull requests are not reported', () => {
    const { section, card } = renderPullRequests([{}, { day: '2024-01-16', pull_requests: null }]);

    expect(card.getByRole('heading', { name: 'No pull request data reported' })).toBeTruthy();
    expect(card.queryByText('Created')).toBeNull();
    expect(section.queryByRole('heading', { name: 'Daily Pull Requests' })).toBeNull();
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
      const markup = render(detailsForAppVersion({
        app_version: '1.2.3',
        sampled_at: '2024-01-15T10:30:00.123Z',
      }));

      expect(markup).toContain('Activity by Client');
      expect(markup).toContain('Client Version Observations');
      expect(markup).toContain('Copilot App');
      expect(markup).toContain('1.2.3');
      expect(markup).toContain('2024-01-15T10:30:00.123Z');
      expect(markup).toContain('reported observations');
      expect(markup).toContain('not indicate whether a version is current or supported');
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
      const markup = render(computeSingleUserDetailedMetrics(userDetailAccumulator, 1)!);

      expect(markup).toContain('2024-01-15T10:30:00Z');
      expect(markup).toContain('2024-01-16T10:30:00Z');
    });

    it.each([
      ['absent', undefined],
      ['null', null],
      ['empty', { app_version: '', sampled_at: '2024-01-15T10:30:00Z' }],
    ] as const)('does not render a version observation when it is %s', (_state, version) => {
      const markup = render(detailsForAppVersion(version));

      expect(markup).not.toContain('Client Version Observations');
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
    const markup = render(details);
    expect(markup).not.toContain('Historical client version guidance');
    expect(markup).toContain('0.37.0');
  });

  it('shows when all detail aggregates are empty', () => {
    expect(render()).toContain(EMPTY_STATE_TEST_ID);
  });

  it('renders feature activity with the shared table-card header and explanation', () => {
    const markup = render({ featureAggregates: [{ feature: 'chat_panel_agent_mode', ...metrics }] });

    expect(markup).toContain('Activity by Feature');
    expect(markup).toContain('Interactions, code generation, acceptances, and suggested or actual LOC changes grouped by feature.');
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
      const markup = render({
        clientTraffic: clientTraffic(),
        ideAggregates: hasZeroRows ? [{ ide: 'copilot_cli', ...metrics, user_initiated_interaction_count: 0 }] : [],
      });
      expect(markup).toContain('Clients');
      expect(markup).toContain('aria-label="Requests by client"');
      expect(markup).toContain('176<span class="sr-only"> requests</span>');
      expect(markup).toContain('24<span class="sr-only"> requests</span>');
      expect(markup).toContain('88.0%');
      expect(markup).not.toContain('aria-label="Interactions by client"');
      const legend = new DOMParser().parseFromString(markup, 'text/html').querySelector('[aria-label="Requests by client"]');
      const rows = [...legend!.querySelectorAll('li')].map(row => row.textContent);
      expect(rows).toEqual(['OpenCode176 requests88.0%', 'VS Code24 requests12.0%']);
    });

    it.each(['legacy', 'assumed', 'cli'])('prefers positive %s interactions and never adds requests', source => {
      const markup = render({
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
      expect(markup).toContain('Clients');
      expect(markup).toContain('aria-label="Interactions by client"');
      expect(markup).toContain('7<span class="sr-only"> interactions</span>');
      expect(markup).not.toContain('aria-label="Requests by client"');
      const legend = new DOMParser().parseFromString(markup, 'text/html').querySelector('[aria-label="Interactions by client"]');
      expect(legend?.textContent).not.toContain('OpenCode');
    });

    it('keeps the existing empty state when neither source has positive values', () => {
      const markup = render({ clientTraffic: clientTraffic(0) });
      expect(markup).toContain('Clients');
      expect(markup).not.toContain('aria-label="Requests by client"');
      expect(markup.match(/No data available/g)).toHaveLength(3);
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
      const markup = render({
        clientTraffic: modelTraffic(),
        modelFeatureAggregates: hasZeroRows
          ? [{ model: 'claude-3.7-sonnet', feature: 'chat_panel_agent_mode', ...metrics, user_initiated_interaction_count: 0 }]
          : [],
      });
      expect(markup).toContain('Models');
      expect(markup).toContain('aria-label="Requests by model"');
      expect(markup).toContain('40<span class="sr-only"> requests</span>');
      expect(markup).toContain('4<span class="sr-only"> requests</span>');
      expect(markup).toContain('<span class="wrap-break-word">GPT-4o</span>');
      expect(markup).toContain('<span class="wrap-break-word">Unknown Model</span>');
      expect(markup).not.toContain('<span class="wrap-break-word">Claude 3.7 Sonnet</span>');
      expect(markup).toContain('Activity by Model and Feature');
      expect(markup).toContain('Model activity data source: Server-side model requests');
      expect(markup.indexOf('<span class="wrap-break-word">GPT-4o</span>'))
        .toBeLessThan(markup.indexOf('<span class="wrap-break-word">Unknown Model</span>'));
    });

    it.each([false, true])('prefers positive model interactions over requests with assumed interactions: %s', (assumed) => {
      const markup = render({
        clientTraffic: modelTraffic(),
        modelFeatureAggregates: [{
          model: 'claude-3.7-sonnet', feature: 'chat_panel_agent_mode', ...metrics,
          user_initiated_interaction_count: assumed ? 0 : 7,
          assumed_user_initiated_interaction_count: assumed ? 7 : 0,
        }],
      });
      expect(markup).toContain('Models');
      expect(markup).toContain('aria-label="Interactions by model"');
      expect(markup).toContain('7<span class="sr-only"> interactions</span>');
      expect(markup).not.toContain('aria-label="Requests by model"');
      expect(markup).not.toContain('<span class="wrap-break-word">GPT-4o</span>');
    });

    it.each(['constructor', '__proto__', 'toString'])('preserves requests for model identifier %s', model => {
      const traffic = modelTraffic();
      for (const client of traffic.summary.clients) {
        client.models = client.models.slice(0, 2).map(row => ({ ...row, model }));
      }

      const markup = render({ clientTraffic: traffic });

      expect(markup).toContain('aria-label="Requests by model"');
      expect(markup).toContain('40<span class="sr-only"> requests</span>');
      expect(markup).toContain('<span class="text-right tabular-nums text-muted">100.0%</span>');
    });

    it('keeps the existing model empty state when neither source has positive values', () => {
      const markup = render({ clientTraffic: modelTraffic(0) });
      expect(markup).toContain('Models');
      expect(markup).not.toContain('aria-label="Requests by model"');
      expect(markup.match(/No data available/g)).toHaveLength(3);
    });

    it.each([
      ['gpt-4o', 'GPT-4o'],
      ['claude-3.7-sonnet', 'Claude 3.7 Sonnet'],
      ['some-new-model', 'Some new model'],
      ['unknown', 'Unknown Model'],
    ])('uses %s as %s in the summary donut legend', (model, displayName) => {
      const markup = render({
        modelFeatureAggregates: [{ model, feature: 'chat_panel_agent_mode', ...metrics }],
      });

      expect(markup).toContain('aria-label="Interactions by model"');
      expect(markup).toContain(`<span class="wrap-break-word">${displayName}</span>`);
      expect(markup).not.toContain(`<span class="wrap-break-word">${model}</span>`);
      expect(markup).toContain('<span class="text-right tabular-nums text-muted">100.0%</span>');
    });
  });

  it.each([
    ['ide', { ideAggregates: [{ ide: 'vscode', ...metrics }] }],
    ['feature', { featureAggregates: [{ feature: 'chat_panel_agent_mode', ...metrics }] }],
    ['language', { languageFeatureAggregates: [{ language: 'typescript', feature: 'code_completion', ...metrics }] }],
    ['model', { modelFeatureAggregates: [{ model: 'gpt-5', feature: 'chat_panel_agent_mode', ...metrics }] }],
  ] as Array<[string, Partial<UserDetailedMetrics>]>)('hides when only %s aggregates are populated', (_name, details) => {
    expect(render(details)).not.toContain(EMPTY_STATE_TEST_ID);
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
    expect(render({ days: [cliDay] })).not.toContain(EMPTY_STATE_TEST_ID);
    expect(render({ featureAggregates: [{ feature: 'copilot_cli', ...metrics }] })).not.toContain(EMPTY_STATE_TEST_ID);
  });

  it('still shows when only Cloud Agents usage is present', () => {
    expect(render({}, { used_copilot_coding_agent: true })).toContain(EMPTY_STATE_TEST_ID);
  });
});

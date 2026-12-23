// @vitest-environment jsdom
import { cleanup, render, screen, within } from '@testing-library/react';
import type { ChartProps } from 'react-chartjs-2';
import type { TooltipItem, TooltipModel } from 'chart.js';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { makeUserSummary } from '../../../../__tests__/factories/aggregatedMetrics';
import { makeFeatureTotal } from '../../../../__tests__/factories/metricTotals';
import { withAssumedUserInitiatedInteractionCount } from '../../../../domain/assumedInteractions';
import { NavigationProvider } from '../../../../state/NavigationContext';
import UserDetailsView from '../UserDetailsView';
import { makeUserDetails, makeUserDetailsViewModel } from './helpers/userDetailsFixtures';

const radar = vi.hoisted(() => vi.fn<(props: ChartProps<'radar'>) => null>(() => null));

vi.mock('react-chartjs-2', () => ({
  Bar: () => null,
  Line: () => null,
  Pie: () => null,
  Doughnut: () => null,
  Radar: radar,
}));

afterEach(() => {
  cleanup();
  radar.mockClear();
});

function renderView(model: ReturnType<typeof makeUserDetailsViewModel>) {
  render(<NavigationProvider><UserDetailsView model={model} /></NavigationProvider>);
}

function radarFootnote(label: string) {
  const card = screen.getByRole('heading', { name: 'Usage Profile' }).closest<HTMLElement>('[data-component="ChartContainer"]')!;
  const item = within(card).getByText(`${label}:`);
  return { text: item.textContent, emphasized: within(item).getByRole('strong').textContent };
}

function featureAggregate(feature: string, interactions: number) {
  return withAssumedUserInitiatedInteractionCount(makeFeatureTotal(feature, interactions));
}

describe('user details features used', () => {
  it('uses client model requests on four axes and interactions for Agent Mode and Completions', () => {
    const model = makeUserDetailsViewModel({
      userSummary: makeUserSummary({ cloud_agent_days: 3 }),
      userDetails: makeUserDetails({
        featureAggregates: [
          featureAggregate('chat_panel_agent_mode', 90),
          featureAggregate('copilot_app', 25),
          featureAggregate('code_completion', 14),
        ],
        clientTraffic: {
          summary: {
            recordCount: 1, reportedRecords: 1, activeUsers: 1,
            clients: [
              { client: 'github_app', requestCount: 10 },
              { client: 'copilot_app', requestCount: 2 },
              { client: 'code_review', requestCount: 5 },
              { client: 'copilot_cli', requestCount: 23 },
              { client: 'cloud_agent', requestCount: 11 },
              { client: 'github_web', requestCount: 7 },
              { client: 'vscode', requestCount: 100 },
            ].map(client => ({
              ...client, promptTokens: 0, outputTokens: 0, avgTokensPerRequest: 0,
              activeUsers: 1, reportedSessionCount: 99, models: [],
            })),
          },
          daily: [],
        },
      }),
    });
    renderView(model);
    const props = radar.mock.lastCall?.[0];
    expect(props?.data.labels).toEqual([
      'GitHub Web', 'Code Review', 'Cloud Agent', 'App & CLI', 'Agent Mode', 'Completions',
    ]);
    expect(props?.data.datasets[0].data).toEqual([7, 5, 11, 35, 90, 14]);
    expect(radarFootnote('Cloud Agent')).toEqual({ text: 'Cloud Agent: 11', emphasized: '11' });
    expect(radarFootnote('App & CLI')).toEqual({ text: 'App & CLI: 35', emphasized: '35' });
    const tooltip = props?.options?.plugins?.tooltip?.callbacks?.label;
    const context = { label: 'Cloud Agent', dataIndex: 2, parsed: { r: 11 } } as TooltipItem<'radar'>;
    expect(tooltip?.call({} as TooltipModel<'radar'>, context)).toBe('Cloud Agent: 11 model requests');
    expect(tooltip?.call({} as TooltipModel<'radar'>, {
      ...context, label: 'Completions', dataIndex: 5, parsed: { r: 14 },
    })).toBe('Completions: 14 interactions');
  });

  it.each([
    { reportedRecords: 0, requestValue: null, display: 'Not reported' },
    { reportedRecords: 1, requestValue: 0, display: '0' },
  ])('distinguishes unreported requests from reported zero with completions: %j', ({ reportedRecords, requestValue, display }) => {
    const model = makeUserDetailsViewModel({
      userSummary: makeUserSummary({ cloud_agent_days: 2 }),
      userDetails: makeUserDetails({
        featureAggregates: [featureAggregate('code_completion', 14)],
        clientTraffic: { summary: { recordCount: 1, reportedRecords, activeUsers: 0, clients: [] }, daily: [] },
      }),
    });
    renderView(model);
    expect(radar.mock.lastCall?.[0].data.datasets[0].data).toEqual([
      requestValue, requestValue, requestValue, requestValue, 0, 14,
    ]);
    expect(radarFootnote('Cloud Agent')).toEqual({ text: `Cloud Agent: ${display}`, emphasized: display });
  });

  it.each([
    { reportedRecords: 0, message: 'No Agent Mode or completion interactions; model requests not reported' },
    { reportedRecords: 1, message: 'No model requests for these features or Agent Mode and completion interactions' },
  ])('does not backfill requests with legacy App interactions or Cloud Agent days: %j', ({ reportedRecords, message }) => {
    const model = makeUserDetailsViewModel({
      userSummary: makeUserSummary({ cloud_agent_days: 2 }),
      userDetails: makeUserDetails({
        featureAggregates: [featureAggregate('copilot_app', 25)],
        clientTraffic: { summary: { recordCount: 1, reportedRecords, activeUsers: 0, clients: [] }, daily: [] },
      }),
    });
    renderView(model);
    expect(radar).not.toHaveBeenCalled();
    expect(screen.getByRole('heading', { name: message })).toBeTruthy();
  });

  it.each([
    { usedCli: true, usedCopilotApp: true, expected: ['CLI', 'Copilot App'] },
    { usedCli: false, usedCopilotApp: true, expected: ['Copilot App'] },
    { usedCli: true, usedCopilotApp: false, expected: ['CLI'] },
  ])('reflects aggregated CLI and Copilot App usage: %j', ({ usedCli, usedCopilotApp, expected }) => {
    const model = makeUserDetailsViewModel({
      userSummary: makeUserSummary({
        used_cli: usedCli,
        used_copilot_app: usedCopilotApp,
        used_chat: false,
        used_agent: false,
        used_copilot_coding_agent: false,
        used_copilot_code_review_active: false,
        used_copilot_code_review_passive: false,
        used_auto_mode: false,
        used_local_byok: false,
      }),
    });
    renderView(model);
    const summary = within(screen.getByRole('region', { name: 'User usage summary' }));
    expect(summary.getByText('Features used:')).toBeTruthy();
    for (const label of expected) expect(summary.getByText(label)).toBeTruthy();
    if (!usedCopilotApp) expect(summary.queryByText('Copilot App')).toBeNull();
    if (!usedCli) expect(summary.queryByText('CLI')).toBeNull();
    expect(summary.queryByText(/Completion Only/)).toBeNull();
  });

  it('shows a Custom Model Provider pill before Local BYOK', () => {
    const model = makeUserDetailsViewModel({
      userSummary: makeUserSummary({ used_custom_model_provider: true, used_local_byok: true }),
    });
    renderView(model);
    const customProvider = screen.getByText('Custom Model Provider');
    const localByok = screen.getByText('Local BYOK');
    expect(customProvider.compareDocumentPosition(localByok) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });
});

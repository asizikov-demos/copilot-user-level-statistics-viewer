// @vitest-environment jsdom
import type { ComponentProps } from 'react';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { chooseOption, expectSelected } from '../../../../__tests__/helpers/simpleSelect';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { CompositionChartProps } from '../../../charts/CompositionChart';
import type { UserDetailsViewModel } from '../../../../read-models/userDetails';
import type { CliCustomizationSummary } from '../../../../types/cliCustomizations';
import { NavigationProvider } from '../../../../state/NavigationContext';
import UserDetailsCustomizationsSection from '../sections/UserDetailsCustomizationsSection';
import UserDetailsView from '../UserDetailsView';
import type DayDetailsModal from '../day-details/DayDetailsModal';
import {
  makeAgentActivity,
  makeCustomizationDaySummary,
  makeCustomizationItem,
  makeCustomizationSummary,
  makeUserDetails,
  makeUserDetailsViewModel,
} from './helpers/userDetailsFixtures';
import { makeUserDay } from '../../../../__tests__/factories/metrics';

const { compositionChart, dayDetailsModal } = vi.hoisted(() => ({
  compositionChart: vi.fn<(props: CompositionChartProps) => void>(),
  dayDetailsModal: vi.fn<(props: ComponentProps<typeof DayDetailsModal>) => void>(),
}));

vi.mock('../../../charts/CompositionChart', () => ({
  default: (props: CompositionChartProps) => {
    compositionChart(props);
    return <div>{props.label}</div>;
  },
}));
vi.mock('../day-details/DayDetailsModal', async (importOriginal) => {
  const { default: Modal } = await importOriginal<typeof import('../day-details/DayDetailsModal')>();
  return {
    default: (props: ComponentProps<typeof DayDetailsModal>) => {
      dayDetailsModal(props);
      return <Modal {...props} />;
    },
  };
});
vi.mock('react-chartjs-2', () => {
  const Stub = () => null;
  return { Bar: Stub, Line: Stub, Radar: Stub, Chart: Stub, Doughnut: Stub, Pie: Stub };
});

beforeEach(() => {
  compositionChart.mockClear();
  dayDetailsModal.mockClear();
});

function renderPeriod(summaries: CliCustomizationSummary[]) {
  return <UserDetailsCustomizationsSection sectionId="customizations" summaries={summaries} />;
}

function cellText(row: HTMLElement): (string | null)[] {
  return within(row).getAllByRole('cell').map(cell => cell.textContent);
}

function itemRows(region: HTMLElement) {
  return within(region).getAllByRole('row').slice(1);
}

function renderProfile(model: UserDetailsViewModel) {
  return (
    <NavigationProvider>
      <UserDetailsView model={model} />
    </NavigationProvider>
  );
}

describe('UserDetailsCustomizationsSection', () => {
  it('surfaces reported client sessions in the profile independently of legacy client activity', () => {
    const model = makeUserDetailsViewModel();
    model.userDetails.clientTraffic.summary = {
      recordCount: 2, reportedRecords: 1, activeUsers: 1,
      clients: [{
        client: 'opencode', reportedSessionCount: 0, requestCount: 20,
        activeUsers: 1, promptTokens: 20, outputTokens: 10, avgTokensPerRequest: 1.5, models: [],
      }],
    };
    const { container, rerender } = render(renderProfile(model));
    expect(container.querySelector('#user-details-client-activity')).not.toBeNull();
    expect(container.querySelector('#user-details-client-sessions')).toBeNull();
    expectSelected('Client activity measure', 'Model requests');
    expect(screen.getAllByText('OpenCode').length).toBeGreaterThan(0);
    expect(screen.queryByTestId('user-details-empty-state')).toBeNull();
    const { userDetails } = model;
    rerender(renderProfile({
      ...model,
      userDetails: {
        ...userDetails,
        clientTraffic: {
          ...userDetails.clientTraffic,
          summary: { ...userDetails.clientTraffic.summary, reportedRecords: 0 },
        },
      },
    }));
    expect(container.querySelector('#user-details-client-activity')).toBeNull();
  });

  describe('visibility', () => {
    it.each([
      { case: 'no summaries', summaries: [] },
      {
        case: 'only unreported distinct counts',
        summaries: [
          makeCustomizationSummary('skill', null, [makeCustomizationItem('other', 20)]),
          makeCustomizationSummary('mcp', null),
        ],
      },
    ])('hides the section with $case', ({ summaries }) => {
      const { container } = render(renderPeriod(summaries));
      expect(container.firstChild).toBeNull();
    });

    it('renders collapsed category disclosures with labeled interaction counts', () => {
      const { container } = render(renderPeriod([
        { ...makeCustomizationSummary('skill', 7, [makeCustomizationItem('review', 1)]), observedInteractions: 11 },
        { ...makeCustomizationSummary('custom_agent', 7, [makeCustomizationItem('reviewer', 1)]), observedInteractions: 7 },
        { ...makeCustomizationSummary('mcp', 14, [makeCustomizationItem('server', 1)]), observedInteractions: 6 },
        { ...makeCustomizationSummary('slash_cmd', 3, [makeCustomizationItem('custom', 1)]), observedInteractions: 3 },
      ]));

      expect(screen.getByRole('heading', { level: 2, name: 'Customizations' })).toBeTruthy();
      expect(screen.getByText('Reported invocations, agent starts, and MCP connection attempts by item.')).toBeTruthy();
      expect(screen.getByRole('heading', { level: 3, name: 'Reported items' })).toBeTruthy();
      expect(screen.getAllByRole('button', { expanded: false })).toHaveLength(4);
      expect(screen.queryByRole('table')).toBeNull();
      expect(screen.queryByText('1 item')).toBeNull();
      for (const name of [
        /^Skills\s*11 reported invocations$/,
        /^Custom agents\s*7 reported starts$/,
        /^MCP servers\s*6 reported connection attempts$/,
        /^Slash commands\s*3 reported invocations$/,
      ]) {
        expect(screen.getByRole('button', { name, expanded: false })).toBeTruthy();
      }
      for (const icon of ['octicon-book', 'octicon-copilot', 'octicon-mcp', 'octicon-command-palette']) {
        expect(container.querySelector(`svg.${icon}`)).not.toBeNull();
      }
    });

    it('renders invocation doughnuts for all four customization categories', () => {
      const summaries = [
        ['skill', 4],
        ['custom_agent', 3],
        ['mcp', 2],
        ['slash_cmd', 1],
      ] as const;
      const data = summaries.map(([category, count]) => ({
        ...makeCustomizationSummary(category, 1, [makeCustomizationItem('reported-item', count)]),
        observedInteractions: count,
      }));
      render(renderPeriod(data));

      expect(compositionChart).toHaveBeenCalledTimes(4);
      for (const measure of ['Reported invocations', 'Reported starts', 'Connection attempts']) {
        expect(screen.getAllByText(measure).length).toBeGreaterThan(0);
      }
      expect(screen.queryByText('Totals and shares cover reported per-record top-five items only, not all activity.')).toBeNull();
      expect(compositionChart.mock.calls.map(([props]) => ({
        label: props.label,
        unit: props.unit,
        entries: props.entries.map(entry => ({ label: entry.label, value: entry.value })),
      }))).toEqual([
        { label: 'Invocations by skill', unit: 'invocations', entries: [{ label: 'reported-item', value: 4 }] },
        { label: 'Starts by custom agent', unit: 'starts', entries: [{ label: 'reported-item', value: 3 }] },
        { label: 'Connection attempts by MCP server', unit: 'connection attempts', entries: [{ label: 'reported-item', value: 2 }] },
        { label: 'Invocations by slash command', unit: 'invocations', entries: [{ label: 'reported-item', value: 1 }] },
      ]);
      for (const title of ['Skills', 'Custom agents', 'MCP servers', 'Slash commands']) {
        expect(screen.getByRole('heading', { name: title })).toBeTruthy();
      }
    });

    it('shows invocation charts when distinct-item counts are unavailable', () => {
      const summary = {
        ...makeCustomizationSummary('skill', null, [makeCustomizationItem('review', 5)]),
        observedInteractions: 5,
      };
      render(renderPeriod([summary]));

      expect(screen.getByRole('region', { name: 'Customizations' }).id).toBe('customizations');
      expect(screen.getByText('Reported invocations, agent starts, and MCP connection attempts by item.')).toBeTruthy();
      expect(screen.queryByRole('table')).toBeNull();
      expect(screen.queryByText('Totals and shares cover reported per-record top-five items only, not all activity.')).toBeNull();
      expect(compositionChart).toHaveBeenCalledTimes(1);
      expect(compositionChart.mock.calls[0][0]).toMatchObject({
        label: 'Invocations by skill',
        unit: 'invocations',
        entries: [{ label: 'review', value: 5 }],
      });
    });

    it('distinguishes known-zero totals from unavailable interaction counts', () => {
      const knownZero = {
        ...makeCustomizationSummary('skill', 1, [makeCustomizationItem('unused', 0)]),
        observedInteractions: 0,
      };
      const unknown = makeCustomizationSummary('mcp', 1, [
        makeCustomizationItem('server', 4, { interactionCount: null }),
      ]);
      render(renderPeriod([knownZero, unknown]));

      expect(screen.getByText('No invocations reported')).toBeTruthy();
      expect(screen.getAllByText('Reported counts unavailable').length).toBeGreaterThan(0);
      expect(compositionChart).not.toHaveBeenCalled();
    });

    it('renders reported zero counts and omits categories with missing counts', () => {
      render(renderPeriod([
        { ...makeCustomizationSummary('skill', 0), observedInteractions: 0 },
        { ...makeCustomizationSummary('custom_agent', 0), observedInteractions: 0 },
        makeCustomizationSummary('mcp', null),
        makeCustomizationSummary('slash_cmd', null),
      ]));
      const reportedItems = within(screen.getByRole('heading', { name: 'Reported items' }).parentElement!.parentElement!);

      expect(reportedItems.getByText('0 reported invocations')).toBeTruthy();
      expect(reportedItems.getByText('0 reported starts')).toBeTruthy();
      expect(reportedItems.queryByText('MCP servers')).toBeNull();
      expect(reportedItems.queryByText('Slash commands')).toBeNull();
      expect(screen.queryByText('Not reported')).toBeNull();
      expect(screen.queryByRole('button')).toBeNull();
    });
  });

  describe('expansion', () => {
    it.each(['period', 'day'] as const)('shows unavailable item values as dashes in %s mode', mode => {
      const items = [makeCustomizationItem('other', 0, {
        interactionCount: null,
        daysInvoked: null,
        averagePerDay: null,
      })];
      render(mode === 'period'
        ? renderPeriod([makeCustomizationSummary('skill', 2, items)])
        : <UserDetailsCustomizationsSection sectionId="daily-customizations" mode="day"
            summaries={[makeCustomizationDaySummary('skill', 2, items)]} />,
      );
      fireEvent.click(screen.getByRole('button', { name: /^Skills\s*Counts unavailable$/ }));
      const region = screen.getByRole('region', { name: 'Skills reported items' });
      expect(itemRows(region)).toHaveLength(1);
      expect(cellText(itemRows(region)[0]).slice(1)).toEqual(['-', '-', '-']);
      expect(within(region).queryByRole('group', { name: 'Pagination for skills items' })).toBeNull();
      expect(region.querySelector('p')).toBeNull();
    });

    it('expands category rows independently and labels each item region', () => {
      render(renderPeriod([
        makeCustomizationSummary('skill', 2, [
          makeCustomizationItem('other', 11, { daysInvoked: 2, averagePerDay: 5.5 }),
        ]),
        makeCustomizationSummary('custom_agent', 1, [makeCustomizationItem('reviewer', 2)]),
        makeCustomizationSummary('mcp', 1, [makeCustomizationItem('server', 4)]),
        makeCustomizationSummary('slash_cmd', 1, [makeCustomizationItem('custom', 1)]),
      ]));
      expect(screen.getAllByRole('button', { expanded: false })).toHaveLength(4);
      const skillsButton = screen.getByRole('button', { name: /^Skills/ });
      const reportedRegions = () => screen.getAllByRole('region', { name: /reported items$/ });

      fireEvent.click(skillsButton);
      const skills = screen.getByRole('region', { name: 'Skills reported items' });
      expect(reportedRegions()).toEqual([skills]);
      expect(document.getElementById(skillsButton.getAttribute('aria-controls')!)?.contains(skills)).toBe(true);
      expect(cellText(itemRows(skills)[0])).toEqual(['other (custom)', '11', '2', '5.5']);

      for (const category of ['Custom agents', 'MCP servers', 'Slash commands']) {
        fireEvent.click(screen.getByRole('button', { name: new RegExp(`^${category}`) }));
        expect(screen.getByRole('region', { name: `${category} reported items` })).toBeTruthy();
      }
      expect(reportedRegions()).toHaveLength(4);
      const mcp = screen.getByRole('region', { name: 'MCP servers reported items' });
      expect(within(mcp).getAllByRole('columnheader').map(cell => cell.textContent)).toEqual([
        'Name', 'Connection attempts', 'Days with attempts', 'Avg. / day',
      ]);

      fireEvent.click(skillsButton);
      expect(reportedRegions()).toHaveLength(3);
      expect(screen.queryByRole('region', { name: 'Skills reported items' })).toBeNull();
      expect(skillsButton.getAttribute('aria-expanded')).toBe('false');
    });

    it('paginates nested item rows and preserves reported zero values and category disclosure', () => {
      const items = ['a', 'b', 'c', 'd', 'e'].map(name => makeCustomizationItem(name, 1));
      render(renderPeriod([
        makeCustomizationSummary('skill', 5, [...items, makeCustomizationItem('zero', 0)]),
      ]));

      const disclosure = screen.getByRole('button', { name: /^Skills/ });
      fireEvent.click(disclosure);
      const region = screen.getByRole('region', { name: 'Skills reported items' });
      expect(itemRows(region)).toHaveLength(5);

      fireEvent.click(within(region).getByRole('link', { name: 'Page 2' }));
      expect(itemRows(region)).toHaveLength(1);
      expect(cellText(itemRows(region)[0])).toEqual(['zero', '0', '0', '-']);

      fireEvent.click(within(region).getByRole('link', { name: 'Page 1' }));
      expect(itemRows(region)).toHaveLength(5);
      expect(within(region).queryByRole('button')).toBeNull();
      fireEvent.click(disclosure);
      expect(screen.queryByRole('region', { name: 'Skills reported items' })).toBeNull();
    });

    it('uses day-local copy in the daily view', () => {
      render(
        <UserDetailsCustomizationsSection
          sectionId="daily-customizations"
          mode="day"
          summaries={[{
            ...makeCustomizationDaySummary('custom_agent', 6, [makeCustomizationItem('a', 2)]),
            observedInteractions: 2,
          }]}
        />,
      );

      expect(screen.getByText('Reported invocations, agent starts, and MCP connection attempts by item.')).toBeTruthy();
      fireEvent.click(screen.getByRole('button', { name: /^Custom agents\s*2 reported starts$/ }));
      expect(within(screen.getByRole('region', { name: 'Custom agents reported items' })).getByRole('table')).toBeTruthy();
    });
  });

  describe('on the user profile', () => {
    it('projects day-local reporting on navigation and resets calendar state when users change', () => {
      const firstDay = makeUserDay({ client_telemetry_present: false, usage_metrics_requirements: { met: [], unmet: ['vscode'], unknown: [] } });
      const secondDay = makeUserDay({ day: '2024-01-16', client_telemetry_present: true, usage_metrics_requirements: { met: [], unmet: [], unknown: ['raw-component'] } });
      const profile = (userId: number) => renderProfile(makeUserDetailsViewModel({
        userId, userLogin: `user-${userId}`,
        userDetails: makeUserDetails({ days: userId === 1 ? [firstDay, secondDay] : [makeUserDay()] }),
      }));
      const { rerender } = render(profile(1));
      const modalProps = () => dayDetailsModal.mock.lastCall![0];
      const nextDay = () => within(screen.getByRole('dialog')).getByRole('button', { name: /^Next day/ });

      expect(screen.getAllByTestId('server-only-day')).toHaveLength(1);
      fireEvent.click(screen.getByRole('button', { name: 'Jan 15' }));
      expect(screen.getByRole('dialog', { name: /January 15/ })).toBeTruthy();
      expect(modalProps().reportingQuality).toMatchObject({ day: firstDay.day, telemetryStatus: 'missing', requirementCounts: { unmet: 1, unknown: 0 } });

      fireEvent.click(nextDay());
      expect(screen.getByRole('dialog', { name: /January 16/ })).toBeTruthy();
      expect(modalProps().dayMetrics).toBe(secondDay);
      expect(modalProps().reportingQuality).toMatchObject({ day: secondDay.day, telemetryStatus: 'received', requirementCounts: { unmet: 0, unknown: 1 } });

      fireEvent.click(nextDay());
      expect(within(screen.getByRole('dialog')).getByText('No activity recorded')).toBeTruthy();
      expect(modalProps().reportingQuality).toMatchObject({ telemetryStatus: 'unreported', requirements: null });

      rerender(profile(2));
      expect(screen.queryByRole('dialog')).toBeNull();
      expect(modalProps().dayMetrics).toBeUndefined();
      expect(screen.queryByTestId('server-only-day')).toBeNull();
      expect(screen.getByText('Telemetry status was not reported for this upload.')).toBeTruthy();
    });

    it('keeps section keys unique and resets section state when switching users', async () => {
      const profile = (userId: number) => renderProfile(makeUserDetailsViewModel({
        userId,
        userLogin: `user-${userId}`,
        userDetails: makeUserDetails({
          cliCustomizations: [makeCustomizationSummary('skill', 1, [makeCustomizationItem('review', 2)])],
          agentActivity: makeAgentActivity({ vscodeAgents: { sessions: 1, userInputs: 2, requests: null } }),
        }),
      }));
      const errors = vi.spyOn(console, 'error').mockImplementation(() => {});
      const duplicateKeyErrors = () => errors.mock.calls.filter(args => args.join(' ').includes('same key'));
      try {
        const view = render(profile(1));
        const container = view.container;
        const customizationsButton = () => within(screen.getByRole('heading', { name: 'Customizations' }).closest('section')!)
          .getAllByRole('button')[0];
        const sections = () => ({
          agent: container.querySelector<HTMLElement>('#user-details-agent-activity')!,
          summary: container.querySelector<HTMLElement>('[aria-label="User usage summary"]')!,
        });
        expect(duplicateKeyErrors()).toEqual([]);
        fireEvent.click(customizationsButton());
        expect(customizationsButton().getAttribute('aria-expanded')).toBe('true');
        chooseOption('Agent activity measure', 'Prompts & messages', sections().agent);
        chooseOption('Client summary measure', 'Model requests', sections().summary);
        chooseOption('Model summary measure', 'Model requests', sections().summary);
        expectSelected('Agent activity measure', 'Prompts & messages', sections().agent);
        expectSelected('Client summary measure', 'Model requests', sections().summary);
        expectSelected('Model summary measure', 'Model requests', sections().summary);

        view.rerender(profile(2));
        expect(customizationsButton().getAttribute('aria-expanded')).toBe('false');
        expectSelected('Agent activity measure', 'Sessions', sections().agent);
        expectSelected('Client summary measure', 'Interactions', sections().summary);
        expectSelected('Model summary measure', 'Interactions', sections().summary);
        expect(duplicateKeyErrors()).toEqual([]);
      } finally {
        errors.mockRestore();
      }
    });

    it('renders customizations without unrelated activity sections', () => {
      const { container } = render(renderProfile(makeUserDetailsViewModel({
        userDetails: makeUserDetails({
          cliCustomizations: [{
            ...makeCustomizationSummary('skill', 2, [makeCustomizationItem('other', 7)]),
            observedInteractions: 7,
          }],
        }),
      })));

      expect(container.querySelector('#user-details-cli-customizations')).not.toBeNull();
      expect(screen.getByRole('button', { name: /^Skills\s*7 reported invocations$/ })).toBeTruthy();
      for (const id of [
        'user-details-client-activity',
        'user-details-feature-activity',
        'user-details-language-activity',
        'user-details-model-activity',
        'user-details-vscode-agents',
        'user-details-agent-activity',
      ]) {
        expect(container.querySelector(`#${id}`)).toBeNull();
      }
    });

    it.each([
      { case: 'VS Code Agents sessions and messages', vscodeAgents: { sessions: 2, userInputs: 7, requests: null } },
      { case: 'VS Code Agents reported-zero messages', vscodeAgents: { sessions: null, userInputs: 0, requests: null } },
    ])('shows agent activity for $case', ({ vscodeAgents }) => {
      const { container } = render(renderProfile(makeUserDetailsViewModel({
        userDetails: makeUserDetails({ agentActivity: makeAgentActivity({ vscodeAgents }) }),
      })));

      expect(container.querySelector('#user-details-agent-activity')).not.toBeNull();
      expect(screen.getByText('Daily agent sessions')).toBeTruthy();
      expectSelected('Agent activity measure', 'Sessions');
      expect(container.querySelector('#user-details-vscode-agents')).toBeNull();
      expect(screen.queryByText('Token Usage')).toBeNull();
      expect(screen.queryByText('Daily CLI Sessions')).toBeNull();
    });

    it('keeps reported-zero CLI rows without missing-metric panels', () => {
      const { container } = render(renderProfile(makeUserDetailsViewModel({
        userDetails: makeUserDetails({
          agentActivity: makeAgentActivity({ cli: { sessions: 0, userInputs: 0, requests: 0 } }),
          days: [makeUserDay({
            totals_by_cli: {
              session_count: 0, request_count: 0, prompt_count: 0,
              token_usage: { prompt_tokens_sum: 0, output_tokens_sum: 0, avg_tokens_per_request: 0 },
            },
          })],
        }),
      })));

      expect(container.querySelector('#user-details-client-activity')).not.toBeNull();
      expect(container.querySelector('#user-details-agent-activity')).not.toBeNull();
      expect(screen.getAllByText('Copilot CLI').length).toBeGreaterThan(0);
      expect(container.textContent).not.toMatch(/active users/i);
      expect(screen.queryByText('Not reported')).toBeNull();
      expect(screen.queryByText('No client activity data available')).toBeNull();
      expect(screen.queryByText('Daily Client Interactions')).toBeNull();
    });
  });
});

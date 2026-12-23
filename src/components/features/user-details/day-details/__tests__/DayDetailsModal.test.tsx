// @vitest-environment jsdom
import { useState } from 'react';
import { BaseStyles, ThemeProvider } from '@primer/react';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { UserDayData } from '../../../../../types/metrics';
import DayDetailsModal from '../DayDetailsModal';
import {
  makeCliTotals,
  makeFeatureTotal,
  makeIdeTotal,
  makeLanguageModelTotal,
} from '../../../../../__tests__/factories/metricTotals';
import { chooseOption, expectSelected, getSelect } from '../../../../../__tests__/helpers/simpleSelect';
import { computeUserReportingQuality } from '../../../../../domain/calculators/reportingQualityCalculator';
import {
  makeCustomizationDaySummary,
  makeCustomizationItem,
} from '../../__tests__/helpers/userDetailsFixtures';
import { makeUserDay } from '../../../../../__tests__/factories/metrics';

vi.mock('../DayImpactCard', () => ({
  default: () => <div>Impact card</div>,
}));

vi.mock('../DayFeatureBreakdown', () => ({
  default: () => <div>Feature breakdown</div>,
}));

vi.mock('../../charts/DayClientDistributionChart', () => ({
  default: () => <div>Client distribution</div>,
}));

function withTheme(children: React.ReactNode) {
  return (
    <ThemeProvider colorMode="day">
      <BaseStyles>{children}</BaseStyles>
    </ThemeProvider>
  );
}

function renderDay(dayMetrics?: UserDayData, extraProps: { userLogin?: string } = {}) {
  render(withTheme(
    <DayDetailsModal
      isOpen
      onClose={vi.fn()}
      date={dayMetrics?.day ?? '2024-01-15'}
      dayMetrics={dayMetrics}
      reportingQuality={dayMetrics ? computeUserReportingQuality([dayMetrics]).daily[0] : undefined}
      onNavigateDay={vi.fn()}
      canNavigateNextDay
      canNavigatePrevDay
      {...extraProps}
    />,
  ));
}

function headingCard(name: string) {
  return within(screen.getByRole('heading', { name }).parentElement!);
}

// <dt> takes no accessible name from content, so find the term by text and read its paired <dd>.
function definitionFor(term: string) {
  const termElement = screen.getByText(term);
  expect(termElement.tagName).toBe('DT');
  return termElement.nextElementSibling?.textContent;
}

function formatDialogDate(day: string) {
  return new Date(day).toLocaleDateString('en-US', {
    timeZone: 'UTC',
    weekday: 'long',
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  });
}

function DialogHarness({ onNavigateDay = vi.fn() }: { onNavigateDay?: (direction: -1 | 1) => void }) {
  const [isOpen, setIsOpen] = useState(false);
  return (
    <>
      <button type="button" onClick={() => setIsOpen(true)}>Open day</button>
      <DayDetailsModal
        isOpen={isOpen}
        onClose={() => setIsOpen(false)}
        date="2024-01-15"
        dayMetrics={makeUserDay({ day: '2024-01-15' })}
        userLogin="octocat"
        onNavigateDay={onNavigateDay}
        canNavigatePrevDay={false}
        canNavigateNextDay
      />
    </>
  );
}

function openHarnessDialog(onNavigateDay?: (direction: -1 | 1) => void) {
  render(withTheme(<DialogHarness onNavigateDay={onNavigateDay} />));
  const trigger = screen.getByRole('button', { name: 'Open day' });
  trigger.focus();
  fireEvent.click(trigger);
  return { trigger, dialog: screen.getByRole('dialog') };
}

describe('DayDetailsModal', () => {
  beforeEach(() => {
    vi.stubGlobal('matchMedia', vi.fn((query: string) => ({
      matches: false,
      media: query,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    })));
  });

  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('shows the day pull request card only when pull requests are reported', () => {
    renderDay(makeUserDay({ pull_requests: {
      total_created: 5, total_created_by_copilot: 0, total_merged: 4, total_merged_created_by_copilot: 0,
      total_reviewed: 2, total_reviewed_by_copilot: 6, total_merged_reviewed_by_copilot: 3,
    } }));
    const card = within(screen.getByTestId('day-pull-requests'));
    for (const [label, value] of [['Created', '5'], ['Merged', '4'], ['Merged with Copilot review', '3'], ['Reviewed', '2'], ['Copilot reviews', '6']]) {
      expect(card.getByText(label).nextElementSibling?.textContent).toBe(value);
    }
    expect(card.getByText('0 by Copilot')).toBeTruthy();
    cleanup();
    renderDay(makeUserDay());
    expect(screen.queryByTestId('day-pull-requests')).toBeNull();
  });

  describe('day-local reporting quality', () => {
    it('reports missing telemetry independently of met/unmet/unknown requirements, preserving component identities', () => {
      renderDay(makeUserDay({
        client_telemetry_present: false,
        usage_metrics_requirements: {
          met: ['vscode'], unmet: ['vscode/copilot-chat'], unknown: ['1.138.0:'],
        },
      }));
      const quality = within(screen.getByRole('region', { name: 'Day reporting quality' }));
      expect(quality.getByText('Missing')).toBeTruthy();
      expect(quality.getByText(/Check IDE telemetry settings, connectivity, and any reported version failures/)).toBeTruthy();
      expect(quality.getByRole('cell', { name: 'Meets minimum' })).toBeTruthy();
      expect(quality.getByRole('cell', { name: 'Below minimum' })).toBeTruthy();
      expect(quality.getByRole('cell', { name: 'Unknown' })).toBeTruthy();
      expect(quality.getByText('VS Code / copilot-chat')).toBeTruthy();
      expect(quality.getByText('vscode/copilot-chat')).toBeTruthy();
      expect(quality.getByText('1.138.0:')).toBeTruthy();
      expect(quality.queryByText(/October|upgrade|uploaded period/i)).toBeNull();
    });

    it.each([undefined, null])('shows compact unavailable states for legacy/null input: %s', value => {
      renderDay(makeUserDay({ client_telemetry_present: value, usage_metrics_requirements: value }));
      const quality = within(screen.getByRole('region', { name: 'Day reporting quality' }));
      expect(quality.getByText('Not reported')).toBeTruthy();
      expect(quality.getByText('Version requirements were not reported for this day.')).toBeTruthy();
      expect(quality.queryByRole('table')).toBeNull();
      expect(quality.queryByText('Meets minimum')).toBeNull();
    });

    it('keeps received telemetry independent of unmet requirements and distinguishes reported empty arrays', () => {
      const first = makeUserDay({ client_telemetry_present: true, usage_metrics_requirements: { met: [], unmet: ['goland/copilot-intellij'], unknown: [] } });
      const second = makeUserDay({ day: '2024-01-16', client_telemetry_present: null, usage_metrics_requirements: { met: [], unmet: [], unknown: [] } });
      const modal = (day: UserDayData, userLogin: string) => withTheme(
        <DayDetailsModal isOpen onClose={vi.fn()} date={day.day} dayMetrics={day} userLogin={userLogin}
          reportingQuality={computeUserReportingQuality([day]).daily[0]} />,
      );
      const { rerender } = render(modal(first, 'first-user'));
      let quality = within(screen.getByRole('region', { name: 'Day reporting quality' }));
      expect(quality.getByText('Received')).toBeTruthy();
      expect(quality.getByText('Below minimum')).toBeTruthy();
      expect(quality.getByText('GoLand / copilot-intellij')).toBeTruthy();
      rerender(modal(second, 'first-user'));
      quality = within(screen.getByRole('region', { name: 'Day reporting quality' }));
      expect(quality.getByText('Not reported')).toBeTruthy();
      expect(quality.getByText(/No components were listed in the reported requirements/)).toBeTruthy();
      expect(quality.queryByRole('table')).toBeNull();
      rerender(modal(makeUserDay({ day: second.day }), 'second-user'));
      quality = within(screen.getByRole('region', { name: 'Day reporting quality' }));
      expect(quality.getByText('Version requirements were not reported for this day.')).toBeTruthy();
      expect(quality.queryByText(/No components were listed/)).toBeNull();
      expect(quality.queryByText('Below minimum')).toBeNull();
    });
  });

  describe('daily client and model measures', () => {
    const requestDay = makeUserDay({
      totals_by_client: [{
        client: 'opencode', request_count: 176, session_count: 0,
        token_usage: { prompt_tokens_sum: 36316766, output_tokens_sum: 104427, avg_tokens_per_request: 206938.6 },
        totals_by_model: [{
          model: 'gpt-4o', model_selection_mode: 'user_selected', request_count: 174,
          token_usage: { prompt_tokens_sum: 36315763, output_tokens_sum: 104415, avg_tokens_per_request: 209311.4 },
        }, {
          model: 'unknown', model_selection_mode: 'auto', request_count: 2,
          token_usage: { prompt_tokens_sum: 1003, output_tokens_sum: 12, avg_tokens_per_request: 507.5 },
        }],
      }],
    });

    it('defaults traffic-only clients and models to requests and displays day-local counts', () => {
      renderDay(requestDay);
      expectSelected('Day client measure', 'Model requests');
      expectSelected('Day model measure', 'Model requests');
      const tables = screen.getAllByRole('table');
      expect(within(tables[0]).getAllByRole('cell').map(cell => cell.textContent))
        .toEqual(['OpenCode', '176', '0', '36,316,766', '104,427']);
      expect(within(tables[1]).getAllByRole('cell').map(cell => cell.textContent))
        .toEqual(['OpenCode', 'GPT-4o', 'user_selected', '174', '36,315,763', '104,415',
          'OpenCode', 'Unknown Model', 'auto', '2', '1,003', '12']);
      for (const cell of [
        within(tables[0]).getByRole('cell', { name: 'OpenCode' }),
        within(tables[1]).getByRole('cell', { name: 'GPT-4o' }),
        within(tables[1]).getByRole('cell', { name: 'Unknown Model' }),
      ]) {
        expect(cell.querySelector('[aria-hidden="true"] svg')).toBeTruthy();
      }
      expect(screen.queryByRole('columnheader', { name: 'Language' })).toBeNull();
    });

    it('paginates both day measures with five client and ten model rows, resetting on date changes', () => {
      const client = requestDay.totals_by_client![0];
      const model = client.totals_by_model[0];
      const day = makeUserDay({
        totals_by_ide: Array.from({ length: 6 }, (_, index) =>
          makeIdeTotal(`client-${index}`, 1)),
        totals_by_language_model: Array.from({ length: 11 }, (_, index) =>
          makeLanguageModelTotal(`language-${index}`, 'gpt-4o', { code_generation_activity_count: 1 })),
        totals_by_client: Array.from({ length: 6 }, (_, index) => ({
          ...client, client: `client-${index}`,
          totals_by_model: index === 0
            ? Array.from({ length: 11 }, (_, modelIndex) => ({ ...model, model: `model-${modelIndex}` }))
            : [],
        })),
      });
      const modal = (date: string) => withTheme(
        <DayDetailsModal isOpen onClose={vi.fn()} date={date} dayMetrics={day} />,
      );
      const { rerender } = render(modal(day.day));
      for (const measure of ['Legacy activity', 'Model requests']) {
        chooseOption('Day client measure', measure);
        chooseOption('Day model measure', measure);
        const tables = screen.getAllByRole('table');
        expect(within(tables[0]).getAllByRole('row')).toHaveLength(6);
        expect(within(tables[1]).getAllByRole('row')).toHaveLength(11);
        const pagers = screen.getAllByRole('group', { name: /^Pagination for day/ });
        fireEvent.click(within(pagers[0]).getByRole('link', { name: 'Next Page' }));
        expect(within(tables[0]).getAllByRole('row')).toHaveLength(2);
        expect(within(tables[1]).getAllByRole('row')).toHaveLength(11);
        fireEvent.click(within(pagers[1]).getByRole('link', { name: 'Next Page' }));
        expect(within(tables[1]).getAllByRole('row')).toHaveLength(2);
        chooseOption('Day client measure', measure === 'Legacy activity' ? 'Model requests' : 'Legacy activity');
        expect(within(tables[1]).getAllByRole('row')).toHaveLength(2);
        chooseOption('Day client measure', measure);
        expect(within(tables[1]).getAllByRole('row')).toHaveLength(2);
      }
      rerender(modal('2024-01-16'));
      const tables = screen.getAllByRole('table');
      expect(within(tables[0]).getAllByRole('row')).toHaveLength(6);
      expect(within(tables[1]).getAllByRole('row')).toHaveLength(11);
      expect(screen.queryByRole('button', { name: /show all/i })).toBeNull();
    });

    it('switches client and model measures independently and permits unavailable legacy views', () => {
      renderDay(requestDay);
      chooseOption('Day client measure', 'Legacy activity');
      expect(screen.getByText('No legacy client activity reported for this day.')).toBeTruthy();
      expectSelected('Day model measure', 'Model requests');
      chooseOption('Day model measure', 'Legacy activity');
      expect(screen.getByText('No legacy language and model activity reported for this day.')).toBeTruthy();
      chooseOption('Day client measure', 'Model requests');
      expect(screen.getByRole('cell', { name: '176' })).toBeTruthy();
    });

    it('prefers existing positive legacy data but retains request views', () => {
      renderDay({
        ...requestDay,
        totals_by_ide: [makeIdeTotal('vscode', 0, { assumed_user_initiated_interaction_count: 7 })],
        totals_by_language_model: [makeLanguageModelTotal('typescript', 'legacy-model', { code_generation_activity_count: 3 })],
      });
      expectSelected('Day client measure', 'Legacy activity');
      expectSelected('Day model measure', 'Legacy activity');
      expect(screen.getByRole('cell', { name: 'Legacy model' })).toBeTruthy();
      expect(screen.getByRole('cell', { name: 'Legacy model' }).querySelector('[aria-hidden="true"] svg')).toBeTruthy();
      chooseOption('Day model measure', 'Model requests');
      expect(screen.getByRole('cell', { name: 'GPT-4o' })).toBeTruthy();
      expect(screen.queryByRole('cell', { name: 'Legacy model' })).toBeNull();
    });

    it.each([
      ['gpt-4o', 'GPT-4o'],
      ['claude-3.7-sonnet', 'Claude 3.7 Sonnet'],
      ['unknown', 'Unknown Model'],
      ['', 'Unknown Model'],
    ])('uses the canonical display name for legacy model %s', (model, displayName) => {
      renderDay(makeUserDay({
        totals_by_language_model: [
          makeLanguageModelTotal('typescript', model, { code_generation_activity_count: 1 }),
        ],
      }));
      const cell = screen.getByRole('cell', { name: displayName });
      expect(cell.querySelector('[aria-hidden="true"] svg')).toBeTruthy();
    });

    it('falls back from zero-only legacy data and defaults all-zero data to legacy', () => {
      const zeroLegacy = {
        totals_by_ide: [makeIdeTotal('vscode')],
        totals_by_language_model: [makeLanguageModelTotal('typescript', 'legacy-model')],
      };
      const { rerender } = render(withTheme(
        <DayDetailsModal isOpen onClose={vi.fn()} date={requestDay.day} dayMetrics={{ ...requestDay, ...zeroLegacy }} />,
      ));
      expectSelected('Day client measure', 'Model requests');
      expectSelected('Day model measure', 'Model requests');
      rerender(withTheme(
        <DayDetailsModal isOpen onClose={vi.fn()} date="2024-01-16" dayMetrics={makeUserDay(zeroLegacy)} />,
      ));
      expectSelected('Day client measure', 'Legacy activity');
      expectSelected('Day model measure', 'Legacy activity');
    });

    it('resets manual choices on date changes and reopening, without intercepting select arrow keys', () => {
      const navigate = vi.fn();
      const modal = (date: string, isOpen = true) => withTheme(
        <DayDetailsModal isOpen={isOpen} date={date} dayMetrics={requestDay}
          onClose={vi.fn()} onNavigateDay={navigate} canNavigatePrevDay canNavigateNextDay />,
      );
      const { rerender } = render(modal(requestDay.day));
      const select = getSelect('Day client measure');
      fireEvent.keyDown(select, { key: 'ArrowRight' });
      expect(navigate).not.toHaveBeenCalled();
      chooseOption('Day client measure', 'Legacy activity');
      rerender(modal('2024-01-16'));
      expectSelected('Day client measure', 'Model requests');
      chooseOption('Day model measure', 'Legacy activity');
      rerender(modal('2024-01-16', false));
      rerender(modal('2024-01-16'));
      expectSelected('Day model measure', 'Model requests');
    });
  });

  describe('dialog behavior', () => {
    beforeEach(() => {
      // JSDOM has no layout, so Primer's focus trap would treat every element as hidden.
      vi.spyOn(HTMLElement.prototype, 'offsetWidth', 'get').mockReturnValue(24);
      vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockReturnValue(24);
      vi.spyOn(HTMLElement.prototype, 'offsetParent', 'get').mockImplementation(() => document.body);
      vi.spyOn(Element.prototype, 'getClientRects').mockReturnValue([new DOMRect(0, 0, 24, 24)] as unknown as DOMRectList);
    });

    it('is a modal dialog named by the selected date and described by the user summary', () => {
      const { dialog } = openHarnessDialog();

      expect(dialog.getAttribute('aria-modal')).toBe('true');
      expect(screen.getByRole('dialog', { name: formatDialogDate('2024-01-15') })).toBe(dialog);
      const descriptionId = dialog.getAttribute('aria-describedby');
      expect(descriptionId && document.getElementById(descriptionId)?.textContent).toMatch(/User: octocat.*AI cost:/);
      // Guards against a custom dimmed backdrop; Primer's Dialog owns the backdrop and no role exposes it.
      expect(document.body.innerHTML).not.toContain('bg-black/50');
    });

    it('moves focus to the dialog title and restores it to the trigger when Escape closes it', () => {
      const { trigger } = openHarnessDialog();

      // Initial focus on an IconButton would open its tooltip, and the tooltip would consume the first Escape.
      expect(document.activeElement).toBe(screen.getByRole('heading', { name: formatDialogDate('2024-01-15') }));

      fireEvent.keyDown(document.activeElement ?? document.body, { key: 'Escape' });

      expect(screen.queryByRole('dialog')).toBeNull();
      expect(document.activeElement).toBe(trigger);
    });

    it('keeps focus inside the dialog while it is open', () => {
      const { trigger, dialog } = openHarnessDialog();

      trigger.focus();

      expect(dialog.contains(document.activeElement)).toBe(true);
    });

    it('closes from the labelled close button and restores focus', () => {
      const { trigger } = openHarnessDialog();

      fireEvent.click(screen.getByRole('button', { name: 'Close' }));

      expect(screen.queryByRole('dialog')).toBeNull();
      expect(document.activeElement).toBe(trigger);
    });

    it('renders nothing while closed', () => {
      render(withTheme(<DayDetailsModal isOpen={false} onClose={vi.fn()} date="2024-01-15" />));

      expect(screen.queryByRole('dialog')).toBeNull();
    });
  });

  describe('selected day', () => {
    it('formats the selected report date in UTC for viewers west of UTC', () => {
      const originalTimeZone = process.env.TZ;
      process.env.TZ = 'America/Los_Angeles';

      try {
        renderDay(makeUserDay({ day: '2024-01-15' }));

        expect(screen.getByRole('heading', { name: 'Monday, January 15, 2024' })).toBeDefined();
      } finally {
        if (originalTimeZone === undefined) {
          delete process.env.TZ;
        } else {
          process.env.TZ = originalTimeZone;
        }
      }
    });

    it('renders the given day with navigation controls', () => {
      renderDay(makeUserDay({
        day: '2024-01-16',
        cliCustomizations: [{
          ...makeCustomizationDaySummary('skill', 2),
          observedInteractions: 2,
        }],
      }));

      expect(screen.getByText('2 reported invocations')).toBeTruthy();
      // Without the layout mocks from the dialog-behavior suite, JSDOM reports the dialog content as hidden.
      expect(screen.getByRole('button', { name: /^Previous day/, hidden: true })).toBeTruthy();
      expect(screen.getByRole('button', { name: /^Next day/, hidden: true })).toBeTruthy();
    });

    it('shows the no-record state when the day has no metrics', () => {
      renderDay();

      expect(screen.getByRole('heading', { name: 'No activity recorded' })).toBeTruthy();
      expect(screen.queryByRole('region', { name: 'Customizations' })).toBeNull();
    });

    it('omits optional sections for payloads without newer fields', () => {
      renderDay(makeUserDay());

      expect(screen.getByText('Impact card')).toBeTruthy();
      expect(screen.queryByRole('region', { name: 'Customizations' })).toBeNull();
      for (const absent of [
        /VS Code Agents window/,
        /Activity by Feature/,
        /Activity by Client/,
        /Activity by Language/,
        /Client distribution/,
      ]) {
        expect(screen.queryByText(absent)).toBeNull();
      }
    });

    it.each([
      { used_local_byok: true, showsFeature: true },
      { used_local_byok: false, showsFeature: false },
      { showsFeature: false },
    ])('shows Local BYOK only when the day flag is true: %j', ({ showsFeature, ...fields }) => {
      renderDay(makeUserDay(fields));

      expect(screen.queryByText('Local BYOK') !== null).toBe(showsFeature);
    });
  });

  describe('customizations', () => {
    it('shows collapsed day-local distinct counts per category', () => {
      renderDay(makeUserDay({
        cliCustomizations: [
          { ...makeCustomizationDaySummary('skill', 65, [makeCustomizationItem('other', 19)]), observedInteractions: 19 },
          { ...makeCustomizationDaySummary('custom_agent', 1, [makeCustomizationItem('daily-reviewer', 7)]), observedInteractions: 7 },
          { ...makeCustomizationDaySummary('mcp', 1, [makeCustomizationItem('daily-server', 12)]), observedInteractions: 12 },
          { ...makeCustomizationDaySummary('slash_cmd', 2, [makeCustomizationItem('custom', 3)]), observedInteractions: 3 },
        ],
      }));

      const section = within(screen.getByRole('region', { name: 'Customizations' }));
      expect(section.getByText('Reported invocations, agent starts, and MCP connection attempts by item.')).toBeTruthy();
      for (const title of ['Skills', 'Custom agents', 'MCP servers', 'Slash commands']) {
        expect(section.getAllByText(title).length).toBeGreaterThan(0);
      }
      for (const countLabel of [
        '19 reported invocations',
        '7 reported starts',
        '12 reported connection attempts',
        '3 reported invocations',
      ]) expect(section.getByText(countLabel)).toBeTruthy();
      expect(section.getAllByRole('button', { expanded: false })).toHaveLength(4);
      expect(screen.queryByRole('region', { name: 'Skills reported items' })).toBeNull();
      expect(screen.queryByText(/CLI Customizations/)).toBeNull();
      expect(screen.queryByText(/Average distinct items/)).toBeNull();
    });

    it('renders reported zero counts and omits missing categories', () => {
      renderDay(makeUserDay({
        cliCustomizations: [
          { ...makeCustomizationDaySummary('custom_agent', 0), observedInteractions: 0 },
          {
            ...makeCustomizationDaySummary('skill', 2, [makeCustomizationItem('review', 2)]),
            observedInteractions: 2,
          },
          makeCustomizationDaySummary('mcp', null),
          makeCustomizationDaySummary('slash_cmd', null),
        ],
      }));
      const reportedItems = within(screen.getByRole('heading', { name: 'Reported items' }).parentElement!.parentElement!);

      expect(reportedItems.getByText('0 reported starts')).toBeTruthy();
      expect(reportedItems.getByText('2 reported invocations')).toBeTruthy();
      expect(reportedItems.queryByText(/MCP servers/)).toBeNull();
      expect(reportedItems.queryByText(/Slash commands/)).toBeNull();
      expect(reportedItems.queryByText(/Not reported/)).toBeNull();
      expect(within(screen.getByRole('region', { name: 'Customizations' })).getAllByRole('button', { expanded: false })).toHaveLength(1);
    });
  });

  describe('VS Code Agents', () => {
    it.each([
      { used_vscode_agent: true, totals_by_vscode_agent: { session_count: 2, total_user_messages: 7 }, expected: ['Yes', '2', '7'] },
      { used_vscode_agent: false, totals_by_vscode_agent: { session_count: 0, total_user_messages: 0 }, expected: ['No', '0', '0'] },
    ])('shows reported day metrics: %j', ({ expected, ...fields }) => {
      renderDay(makeUserDay(fields));

      expect(screen.getByText(/Dedicated Agents-window activity/)).toBeTruthy();
      expect(['Used VS Code Agents window', 'Sessions', 'User messages'].map(definitionFor)).toEqual(expected);
      expect(screen.queryByText(/IDE Agent/)).toBeNull();
    });

    it('omits missing fields but preserves reported zeros', () => {
      renderDay(makeUserDay({
        totals_by_vscode_agent: { session_count: 0, total_user_messages: null },
      }));

      const card = headingCard('VS Code Agents window');
      expect(definitionFor('Sessions')).toBe('0');
      expect(card.queryByText('Used VS Code Agents window')).toBeNull();
      expect(card.queryByText(/User messages/)).toBeNull();
      expect(card.queryByText(/Not reported/)).toBeNull();
    });
  });

  describe('activity tables', () => {
    it('keeps feature, language and client tables when rows report zero values', () => {
      renderDay(makeUserDay({
        totals_by_feature: [makeFeatureTotal('code_completion')],
        totals_by_language_model: [makeLanguageModelTotal('typescript', 'test-model')],
        totals_by_ide: [makeIdeTotal('vscode')],
      }));

      expect(screen.getByRole('heading', { name: 'Activity by Feature' })).toBeTruthy();
      expect(screen.getByRole('heading', { name: 'Activity by Language & Model' })).toBeTruthy();
      expect(screen.getByRole('cell', { name: 'typescript' })).toBeTruthy();
      expect(screen.getByRole('heading', { name: 'Activity by Client' })).toBeTruthy();
      expect(screen.queryByText('Client distribution')).toBeNull();
    });
  });

  describe('client-specific activity', () => {
    it('keeps reported-zero CLI rows without an empty client chart or usage pill', () => {
      renderDay(makeUserDay({
        totals_by_cli: {
          session_count: 0, request_count: 0, prompt_count: 0,
          token_usage: { prompt_tokens_sum: 0, output_tokens_sum: 0, avg_tokens_per_request: 0 },
        },
      }));

      expect(screen.getByRole('heading', { name: 'Activity by Client' })).toBeTruthy();
      expect(screen.getByRole('cell', { name: 'Copilot CLI' })).toBeTruthy();
      expect(screen.queryByText('Client distribution')).toBeNull();
      expect(screen.queryByText('Features used:')).toBeNull();
    });

    it('does not infer the App pill or usage card from LOC alone without a normalized usage flag', () => {
      renderDay(makeUserDay({
        totals_by_copilot_app: makeCliTotals(),
        totals_by_feature: [makeFeatureTotal('copilot_app', 0, { loc_added_sum: 3 })],
        totals_by_ide: [makeIdeTotal('copilot_app', 0, { loc_added_sum: 3 })],
      }));
      expect(screen.queryByText('Copilot App')).toBeNull();
      expect(screen.queryByText('Copilot App Usage')).toBeNull();
    });

    it('shows the App pill for assumed IDE interactions without inventing dedicated totals', () => {
      renderDay(makeUserDay({
        totals_by_ide: [makeIdeTotal('copilot_app', 0, { assumed_user_initiated_interaction_count: 2 })],
      }));
      expect(screen.getByText('Copilot App')).toBeTruthy();
      expect(screen.queryByText('Copilot App Usage')).toBeNull();
    });

    const copilotAppDay = makeUserDay({
      used_copilot_app: true,
      totals_by_copilot_app: {
        session_count: 1,
        request_count: 90,
        prompt_count: 7,
        token_usage: {
          avg_tokens_per_request: 138654.93,
          output_tokens_sum: 49838,
          prompt_tokens_sum: 12429106,
        },
      },
      totals_by_ide: [
        makeIdeTotal('copilot_app', 90),
        makeIdeTotal('vscode', 3, {
          last_known_plugin_version: {
            sampled_at: '2024-01-15T00:00:00Z',
            plugin: 'vscode-copilot',
            plugin_version: '1.2.3',
          },
        }),
      ],
    });

    it.each([
      ['Sessions', '1'],
      ['Requests', '90'],
      ['Prompts', '7'],
      ['Prompt tokens', '12,429,106'],
      ['Output tokens', '49,838'],
      ['Avg tokens / request', '138,654.9'],
    ])('shows Copilot App usage %s', (label, value) => {
      renderDay(copilotAppDay, { userLogin: 'octocat' });

      // The usage tiles are plain label/value pairs without term/definition semantics.
      expect(headingCard('Copilot App Usage').getByText(label).nextElementSibling?.textContent).toBe(value);
    });

    it('lists Copilot App separately from IDE clients', () => {
      renderDay(copilotAppDay, { userLogin: 'octocat' });

      expect(screen.getByText('Session and token totals reported by totals_by_copilot_app for this day.')).toBeTruthy();
      expect(screen.getByText(/vscode-copilot v1\.2\.3/)).toBeTruthy();
      expect(screen.getByRole('cell', { name: 'VS Code' })).toBeTruthy();
      expect(screen.queryByRole('cell', { name: 'Copilot App' })).toBeNull();
    });
  });
});

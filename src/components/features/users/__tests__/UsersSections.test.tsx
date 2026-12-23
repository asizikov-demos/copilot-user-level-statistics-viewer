// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { UserSummary } from '../../../../types/metrics';
import { makeUserSummary } from '../../../../__tests__/factories/aggregatedMetrics';
import UsersSummarySection from '../sections/UsersSummarySection';
import UsersTableSection from '../sections/UsersTableSection';

// The package's Node export uses an SSR shim instead of registering the custom element in jsdom.
vi.mock('@primer/live-region-element', () => ({
  announce: vi.fn(() => Promise.resolve()),
  announceFromElement: vi.fn(() => Promise.resolve()),
}));

// An active user who used every surface; all values are explicit because shared defaults are zeros.
function makeUser(overrides: Partial<UserSummary> = {}): UserSummary {
  return makeUserSummary({
    user_login: 'octocat',
    user_id: 1,
    total_user_initiated_interactions: 10,
    total_code_acceptance_activities: 3,
    total_loc_added: 20,
    total_loc_deleted: 4,
    total_loc_suggested_to_add: 30,
    total_loc_suggested_to_delete: 6,
    total_ai_credits_used: 55.053015,
    net_loc_contribution: 16,
    days_active: 2,
    cloud_agent_days: 1,
    code_review_days: 1,
    top_client: 'vscode',
    clients_used: ['copilot_cli', 'vscode'],
    used_code_completion: true,
    used_agent: true,
    used_chat: true,
    used_cli: true,
    used_copilot_app: true,
    used_copilot_coding_agent: true,
    used_copilot_code_review_active: true,
    used_copilot_code_review_passive: false,
    used_auto_mode: true,
    ai_adoption_phase: {
      phase_number: 2,
      phase: 'Phase 2',
      version: 'v1',
    },
    ...overrides,
  });
}

function renderTable(users: UserSummary[], onUserClick = vi.fn()) {
  return render(<UsersTableSection sectionId="users-table" users={users} onUserClick={onUserClick} />);
}

function getResultCount() {
  return screen.getByText(/^Showing [\d,]+ of [\d,]+ users$/).textContent;
}

function toggleFilterOptions(label: string, options: string[]) {
  const anchor = screen.getByRole('button', { name: new RegExp(`^${label}`) });
  fireEvent.click(anchor);
  for (const name of options) {
    fireEvent.click(screen.getByRole('option', { name }));
  }
  fireEvent.click(anchor);
}

describe('Users feature sections', () => {
  beforeEach(() => {
    vi.stubGlobal('matchMedia', vi.fn((query: string) => ({
      matches: false,
      media: query,
      onchange: null,
      addListener: vi.fn(),
      removeListener: vi.fn(),
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      dispatchEvent: vi.fn(),
    })));
  });

  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });

  it('renders the total population and feature adoption rails', () => {
    const users = [
      makeUser(),
      makeUser({
        user_login: 'hubot',
        user_id: 2,
        used_agent: false,
        used_chat: false,
        used_cli: false,
        used_copilot_coding_agent: false,
        used_copilot_code_review_active: false,
        used_code_completion: false,
      }),
    ];

    render(<UsersSummarySection sectionId="users-summary" users={users} />);

    for (const rail of ['Chat', 'Completions', 'Agent mode', 'Code review', 'CLI']) {
      expect(screen.getByText(rail)).toBeTruthy();
      expect(screen.getByRole('progressbar', { name: `${rail} adoption` })).toBeTruthy();
    }
    expect(screen.getByText('2')).toBeTruthy();
    expect(screen.getAllByText('1').length).toBeGreaterThanOrEqual(5);
    expect(screen.getAllByText('users · 50%')).toHaveLength(5);
    expect(screen.getAllByRole('progressbar')).toHaveLength(5);
  });

  it('filters traffic-only clients and deduplicates overlapping client options', () => {
    renderTable([
      makeUser({ user_login: 'legacy', clients_used: ['vscode', 'copilot_cli', 'intellij'] }),
      makeUser({ user_id: 2, user_login: 'traffic', clients_used: ['vscode', 'opencode', 'claude_code', 'codex', 'copilot_cli', 'github_web', 'github_mobile', 'jetbrains', 'azure_devops'] }),
      makeUser({ user_id: 3, user_login: 'alias', clients_used: [' VSCODE '] }),
    ]);
    const anchor = screen.getByRole('button', { name: 'Clients used All clients' });
    fireEvent.click(anchor);
    for (const name of ['VS Code', 'Copilot CLI', 'OpenCode', 'Claude Code', 'Codex', 'JetBrains', 'Azure DevOps']) {
      expect(screen.getAllByRole('option', { name })).toHaveLength(1);
    }
    fireEvent.click(screen.getByRole('option', { name: 'OpenCode' }));
    fireEvent.click(anchor);
    expect(getResultCount()).toBe('Showing 1 of 3 users');
    expect(within(screen.getByRole('table')).getByText('traffic')).toBeTruthy();
    toggleFilterOptions('Clients used', ['OpenCode', 'VS Code']);
    expect(getResultCount()).toBe('Showing 3 of 3 users');
    expect(screen.queryByRole('button', { name: /^IDE used/ })).toBeNull();
  });

  it.each([false, true])('groups both App identifiers into one filter regardless of source order: %s', reverse => {
    const users = [
      makeUser({ user_login: 'legacy-app', clients_used: ['copilot_app'] }),
      makeUser({ user_id: 2, user_login: 'traffic-app', clients_used: [' GITHUB_APP '] }),
      makeUser({ user_id: 3, user_login: 'both-app', clients_used: ['copilot_app', 'github_app'] }),
      makeUser({ user_id: 4, user_login: 'sdk-only', clients_used: ['copilot_sdk'] }),
    ];
    renderTable(reverse ? [...users].reverse() : users);
    const anchor = screen.getByRole('button', { name: 'Clients used All clients' });
    fireEvent.click(anchor);
    expect(screen.getAllByRole('option', { name: 'Copilot App' })).toHaveLength(1);
    expect(screen.getByRole('option', { name: 'Copilot SDK' })).toBeTruthy();
    fireEvent.click(screen.getByRole('option', { name: 'Copilot App' }));
    fireEvent.click(anchor);
    expect(getResultCount()).toBe('Showing 3 of 4 users');
    const table = screen.getByRole('table');
    for (const name of ['legacy-app', 'traffic-app', 'both-app']) {
      expect(within(table).getByText(name)).toBeTruthy();
    }
    expect(within(table).queryByText('sdk-only')).toBeNull();
    expect(users[2].clients_used).toEqual(['copilot_app', 'github_app']);
  });

  it('sorts client labels with letters before digits and natural numeric ordering', () => {
    renderTable([makeUser({ clients_used: [
      '10-client', 'zebra', '2-client', 'alpha10', 'alpha2', 'codex', 'claude_code',
    ] })]);
    fireEvent.click(screen.getByRole('button', { name: 'Clients used All clients' }));
    expect(screen.getAllByRole('option').map(option => option.textContent)).toEqual([
      'alpha2', 'alpha10', 'Claude Code', 'Codex', 'zebra', '2-client', '10-client',
    ]);
  });

  it('combines the server-side-only filter with other filters and clears it', async () => {
    renderTable([
      makeUser({ user_login: 'alice', has_server_side_only_telemetry: true }),
      makeUser({ user_id: 2, user_login: 'alex', has_server_side_only_telemetry: true, clients_used: ['jetbrains'] }),
      makeUser({ user_id: 3, user_login: 'anna', has_server_side_only_telemetry: true, used_cli: false }),
      makeUser({ user_id: 4, user_login: 'bob', has_server_side_only_telemetry: true }),
      makeUser({ user_id: 5, user_login: 'amy', has_server_side_only_telemetry: false }),
      makeUser({ user_id: 6, user_login: 'ava' }),
    ]);

    const checkbox = screen.getByRole('checkbox', { name: 'Server Side Only Telemetry' });
    const clear = screen.getByRole('button', { name: 'Clear' });
    expect(clear.hasAttribute('disabled')).toBe(true);
    fireEvent.click(checkbox);
    expect(getResultCount()).toBe('Showing 4 of 6 users');
    expect(clear.hasAttribute('disabled')).toBe(false);
    toggleFilterOptions('Clients used', ['VS Code']);
    toggleFilterOptions('Feature used', ['CLI']);
    fireEvent.change(screen.getByLabelText('Search by user login'), { target: { value: 'a' } });
    await waitFor(() => expect(getResultCount()).toBe('Showing 1 of 6 users'));
    expect(within(screen.getByRole('table')).getByText('alice')).toBeTruthy();

    fireEvent.click(clear);
    expect((checkbox as HTMLInputElement).checked).toBe(false);
    expect(getResultCount()).toBe('Showing 6 of 6 users');
    expect(clear.hasAttribute('disabled')).toBe(true);
  });

  it('resets pagination when the server-side-only filter changes', () => {
    renderTable(Array.from({ length: 201 }, (_, index) => makeUser({
      user_id: index + 1,
      user_login: `user-${index}`,
      has_server_side_only_telemetry: true,
    })));
    fireEvent.click(within(screen.getByRole('navigation', { name: 'Pagination' }))
      .getByRole('link', { name: 'Next Page' }));
    expect(screen.getByText('Showing 201-201 of 201 users')).toBeTruthy();
    fireEvent.click(screen.getByRole('checkbox', { name: 'Server Side Only Telemetry' }));
    expect(screen.getByText('Showing 1-200 of 201 users')).toBeTruthy();
  });

  it('pages the users table, renders feature chips, and shows the empty state', () => {
    const users = Array.from({ length: 501 }, (_, index) => makeUser({
      user_login: `user-${String(index).padStart(3, '0')}`,
      user_id: index + 1,
      total_user_initiated_interactions: index + 1,
    }));

    renderTable(users);

    expect(screen.getByRole('button', { name: 'Feature used All features' })).toBeTruthy();
    const table = screen.getByRole('table');
    expect(within(table).getByRole('columnheader', { name: /days active/i })).toBeTruthy();
    expect(within(table).queryByRole('columnheader', { name: /generations/i })).toBeNull();
    const [, tableBody] = within(table).getAllByRole('rowgroup');
    for (const chip of ['Cloud Agent', 'Code Review', 'Auto Mode']) {
      expect(within(tableBody).getAllByText(chip).length).toBe(200);
    }
    expect(screen.getByText('Showing 1-200 of 501 users')).toBeTruthy();

    const pagination = screen.getByRole('navigation', { name: 'Pagination' });
    expect(within(pagination).getByRole('link', { current: 'page' }).textContent).toContain('1');
    fireEvent.click(within(pagination).getByRole('link', { name: 'Next Page' }));

    expect(screen.getByText('Showing 201-400 of 501 users')).toBeTruthy();
    expect(within(pagination).getByRole('link', { current: 'page' }).textContent).toContain('2');
    expect(within(tableBody).getAllByRole('row')).toHaveLength(200);
    fireEvent.click(within(pagination).getByRole('link', { name: 'Next Page' }));
    expect(screen.getByText('Showing 401-501 of 501 users')).toBeTruthy();
    expect(within(pagination).getByRole('link', { current: 'page' }).textContent).toContain('3');
    expect(within(tableBody).getAllByRole('row')).toHaveLength(101);
    expect(window.location.hash).toBe('');

    cleanup();
    renderTable([]);
    expect(screen.getByText('No user data available')).toBeTruthy();
    expect(screen.queryByRole('table')).toBeNull();
    // TableCard footers have no landmark role inside a section, so query the semantic element.
    expect(screen.getByRole('region', { name: 'Users' }).querySelector('footer')).toBeNull();
  });

  it('resets pagination when selecting additional feature filters', () => {
    const users = Array.from({ length: 501 }, (_, index) => makeUser({
      user_login: `user-${index}`,
      user_id: index + 1,
      used_chat: true,
      used_code_completion: false,
      used_agent: false,
      used_copilot_app: false,
      used_copilot_coding_agent: false,
      used_copilot_code_review_active: false,
      used_auto_mode: false,
    }));
    renderTable(users);
    const pagination = screen.getByRole('navigation', { name: 'Pagination' });

    fireEvent.click(within(pagination).getByRole('link', { name: 'Next Page' }));
    toggleFilterOptions('Feature used', ['CLI']);
    expect(screen.getByText('Showing 1-200 of 501 users')).toBeTruthy();
    fireEvent.click(within(pagination).getByRole('link', { name: 'Next Page' }));
    toggleFilterOptions('Feature used', ['Chat']);
    expect(screen.getByText('Showing 1-200 of 501 users')).toBeTruthy();
  });

  it('only offers features used by the current users and clears unavailable selections', async () => {
    const user = makeUser({
      used_code_completion: false,
      used_agent: false,
      used_chat: true,
      used_cli: false,
      used_copilot_app: false,
      used_copilot_coding_agent: false,
      used_copilot_code_review_active: false,
      used_copilot_code_review_passive: false,
      used_auto_mode: false,
      used_vscode_agent: false,
      used_local_byok: false,
    });
    const { rerender } = renderTable([user]);
    const featureFilter = screen.getByRole('button', { name: 'Feature used All features' });

    fireEvent.click(featureFilter);
    expect(screen.getAllByRole('option').map(option => option.textContent)).toEqual(['Chat']);
    fireEvent.click(screen.getByRole('option', { name: 'Chat' }));
    fireEvent.click(featureFilter);
    expect(screen.getByRole('button', { name: 'Feature used Chat' })).toBeTruthy();

    rerender(
      <UsersTableSection
        sectionId="users-table"
        users={[{ ...user, used_chat: false }]}
        onUserClick={vi.fn()}
      />
    );
    await waitFor(() => {
      expect(screen.getByRole('button', { name: 'Feature used All features' })).toBeTruthy();
    });

    fireEvent.click(screen.getByRole('button', { name: 'Feature used All features' }));
    expect(screen.queryAllByRole('option')).toHaveLength(0);
  });

  it('keeps controls and the single-page range inside the card without navigation', () => {
    const onUserClick = vi.fn();
    renderTable([makeUser()], onUserClick);
    const card = screen.getByRole('region', { name: 'Users' });

    expect(within(card).getByLabelText('Search by user login')).toBeTruthy();
    expect(within(card).getByRole('button', { name: 'Clients used All clients' })).toBeTruthy();
    expect(within(card).getByRole('button', { name: 'Feature used All features' })).toBeTruthy();
    // TableCard header/footer have no landmark role inside a section, so query the semantic elements.
    expect(card.querySelector('header')?.textContent).toContain('Click a row for user details.');
    expect(card.querySelector('footer')?.textContent).toContain('Showing 1-1 of 1 users');
    expect(screen.queryByRole('navigation', { name: 'Pagination' })).toBeNull();
    fireEvent.click(within(card).getByText('octocat'));
    expect(onUserClick).toHaveBeenCalledWith('octocat', 1);
  });

  it('uses table container width for secondary activity and feature columns', () => {
    const { container } = renderTable([makeUser()]);

    // Responsive column visibility is driven purely by container-query classes; nothing else observable in jsdom.
    expect(container.querySelector('[id="users-table"]')?.classList.contains('@container/users')).toBe(true);
    const table = screen.getByRole('table');
    const headers = within(table).getAllByRole('columnheader');
    const cells = within(table).getAllByRole('cell');
    const secondaryHeaders = ['Days Active', 'Cloud Agent', 'Code Review', 'Features Used'];

    headers.forEach((header, index) => {
      const isSecondary = secondaryHeaders.some(label => header.textContent?.includes(label));
      for (const element of [header, cells[index]]) {
        expect(element.classList.contains('hidden')).toBe(isSecondary);
        expect(element.classList.contains('@min-[100rem]/users:table-cell'))
          .toBe(isSecondary && !header.textContent?.includes('Features Used'));
        expect(element.classList.contains('@min-[80rem]/users:table-cell'))
          .toBe(header.textContent?.includes('Features Used'));
      }
    });
  });

  it('orders users by days active descending and omits the interactions column', () => {
    const { container } = render(
      <UsersTableSection
        sectionId="users-table"
        users={[
          makeUser({ user_login: 'busy-chatter', user_id: 1, days_active: 3, total_user_initiated_interactions: 900 }),
          makeUser({ user_login: 'daily-regular', user_id: 2, days_active: 20, total_user_initiated_interactions: 50 }),
          makeUser({ user_login: 'weekly-visitor', user_id: 3, days_active: 8, total_user_initiated_interactions: 400 }),
        ]}
        onUserClick={vi.fn()}
      />
    );

    const [, tableBody] = within(screen.getByRole('table')).getAllByRole('rowgroup');
    const rows = within(tableBody).getAllByRole('row');
    expect(rows.map(row => row.textContent)).toEqual([
      expect.stringContaining('daily-regular'),
      expect.stringContaining('weekly-visitor'),
      expect.stringContaining('busy-chatter'),
    ]);
    expect(screen.queryByRole('columnheader', { name: /interactions/i })).toBeNull();
    expect(container.textContent).not.toMatch(/interactions/i);
  });

  it('combines client and feature filters and clears them', async () => {
    renderTable([
      makeUser(),
      makeUser({
        user_login: 'hubot',
        user_id: 2,
        clients_used: ['jetbrains'],
        top_client: 'jetbrains',
        used_chat: false,
        used_cli: false,
      }),
      makeUser({
        user_login: 'monalisa',
        user_id: 3,
        clients_used: ['copilot_cli'],
        top_client: 'copilot_cli',
        used_chat: false,
      }),
    ]);

    const clearButton = screen.getByRole('button', { name: 'Clear' }) as HTMLButtonElement;
    expect(clearButton.disabled).toBe(true);

    fireEvent.change(screen.getByLabelText('Search by user login'), { target: { value: 'oct' } });
    await act(async () => {
      await new Promise(resolve => setTimeout(resolve, 250));
    });
    toggleFilterOptions('Clients used', ['Copilot CLI']);
    toggleFilterOptions('Feature used', ['Chat']);

    const table = screen.getByRole('table');
    expect(getResultCount()).toBe('Showing 1 of 3 users');
    expect(within(table).getByText('octocat')).toBeTruthy();
    expect(within(table).queryByText('hubot')).toBeNull();
    expect(within(table).queryByText('monalisa')).toBeNull();

    fireEvent.click(clearButton);

    expect(getResultCount()).toBe('Showing 3 of 3 users');
    expect(within(screen.getByRole('table')).getByText('hubot')).toBeTruthy();
    expect(within(screen.getByRole('table')).getByText('monalisa')).toBeTruthy();
    expect((screen.getByLabelText('Search by user login') as HTMLInputElement).value).toBe('');
    expect(screen.getByRole('button', { name: 'Clients used All clients' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Feature used All features' })).toBeTruthy();
    expect(clearButton.disabled).toBe(true);
  });

  it('matches any selected IDE and feature, intersects groups, and supports deselection', () => {
    renderTable([
      makeUser({ user_login: 'alice', clients_used: ['vscode'], used_chat: true, used_cli: false }),
      makeUser({ user_login: 'bob', user_id: 2, clients_used: ['intellij'], used_chat: false, used_cli: true }),
      makeUser({ user_login: 'carol', user_id: 3, clients_used: ['copilot_cli'], used_chat: true, used_cli: false }),
      makeUser({ user_login: 'dave', user_id: 4, clients_used: ['vscode'], used_chat: false, used_cli: false }),
    ]);

    toggleFilterOptions('Clients used', ['VS Code', 'JetBrains']);
    expect(getResultCount()).toBe('Showing 3 of 4 users');
    toggleFilterOptions('Feature used', ['Chat', 'CLI']);
    expect(getResultCount()).toBe('Showing 2 of 4 users');
    const table = screen.getByRole('table');
    expect(within(table).getByText('alice')).toBeTruthy();
    expect(within(table).getByText('bob')).toBeTruthy();
    expect(within(table).queryByText('carol')).toBeNull();
    expect(within(table).queryByText('dave')).toBeNull();

    toggleFilterOptions('Feature used', ['Chat']);
    expect(getResultCount()).toBe('Showing 1 of 4 users');
    expect(within(table).getByText('bob')).toBeTruthy();
    toggleFilterOptions('Feature used', ['CLI']);
    expect(getResultCount()).toBe('Showing 3 of 4 users');
    toggleFilterOptions('Clients used', ['VS Code', 'JetBrains']);
    expect(getResultCount()).toBe('Showing 4 of 4 users');
    expect((screen.getByRole('button', { name: 'Clear' }) as HTMLButtonElement).disabled).toBe(true);
  });

  it('searches panel options without dropping hidden selections and resets the panel search on close', () => {
    renderTable([makeUser()]);
    const anchor = screen.getByRole('button', { name: 'Feature used All features' });
    fireEvent.click(anchor);
    expect(screen.getByRole('listbox').getAttribute('aria-multiselectable')).toBe('true');
    fireEvent.click(screen.getByRole('option', { name: 'Chat' }));
    const search = screen.getByRole('combobox', { name: 'Filter feature used...' });
    fireEvent.change(search, { target: { value: '  CLI ' } });
    expect(screen.queryByRole('option', { name: 'Chat' })).toBeNull();
    fireEvent.click(screen.getByRole('checkbox', { name: 'Select all' }));
    expect(screen.getByRole('option', { name: 'CLI' }).getAttribute('aria-selected')).toBe('true');
    fireEvent.click(screen.getByRole('checkbox', { name: 'Deselect all' }));
    expect(screen.getByRole('option', { name: 'CLI' }).getAttribute('aria-selected')).toBe('false');
    fireEvent.click(screen.getByRole('option', { name: 'CLI' }));
    fireEvent.change(search, { target: { value: 'missing-option' } });
    expect(screen.queryAllByRole('option')).toHaveLength(0);
    fireEvent.click(anchor);

    fireEvent.click(anchor);
    expect((screen.getByRole('combobox', { name: 'Filter feature used...' }) as HTMLInputElement).value).toBe('');
    expect(screen.getByRole('option', { name: 'Chat' }).getAttribute('aria-selected')).toBe('true');
    expect(screen.getByRole('option', { name: 'CLI' }).getAttribute('aria-selected')).toBe('true');
    fireEvent.click(anchor);
  });

  it('preserves selections and returns focus to the anchor on Escape', async () => {
    renderTable([makeUser()]);
    const anchor = screen.getByRole('button', { name: 'Feature used All features' });
    fireEvent.click(anchor);
    const search = screen.getByRole('combobox', { name: 'Filter feature used...' });
    fireEvent.click(screen.getByRole('option', { name: 'Chat' }));
    expect(screen.getByRole('option', { name: 'Chat' }).getAttribute('aria-selected')).toBe('true');
    fireEvent.keyDown(search, { key: 'Escape', code: 'Escape' });
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).toBeNull();
      expect(document.activeElement).toBe(anchor);
    });
    expect(anchor.textContent).toContain('Chat');
  });

  it('renders IDE visuals and limits both anchor summaries without hiding selected options', () => {
    renderTable([makeUser({ clients_used: ['vscode', 'jetbrains', 'copilot_cli'] })]);
    const ideAnchor = screen.getByRole('button', { name: 'Clients used All clients' });
    fireEvent.click(ideAnchor);
    // IDE icons are decorative (aria-hidden), so their presence is checked structurally.
    for (const name of ['VS Code', 'JetBrains', 'Copilot CLI']) {
      expect(screen.getByRole('option', { name }).querySelector('svg')).not.toBeNull();
    }
    fireEvent.click(screen.getByRole('checkbox', { name: 'Select all' }));
    expect(screen.getAllByRole('option', { selected: true })).toHaveLength(3);
    fireEvent.click(ideAnchor);
    expect(ideAnchor.textContent).toBe('Copilot CLI, JetBrains, ...');
    expect(ideAnchor.getAttribute('aria-label')).toBe('Clients used Copilot CLI, JetBrains, VS Code');
    expect(ideAnchor.getAttribute('title')).toBe('Copilot CLI, JetBrains, VS Code');

    toggleFilterOptions('Feature used', ['Chat', 'Completions', 'Agent']);
    const featureAnchor = screen.getByRole('button', { name: 'Feature used Chat, Completions, Agent' });
    expect(featureAnchor.textContent).toBe('Chat, Completions, ...');
    fireEvent.click(featureAnchor);
    expect(screen.getAllByRole('option', { selected: true })).toHaveLength(3);
    fireEvent.click(featureAnchor);
    toggleFilterOptions('Feature used', ['Agent']);
    expect(featureAnchor.textContent).toBe('Chat, Completions');
    expect(getResultCount()).toBe('Showing 1 of 1 users');
  });

  it('shows a filtered empty state when no users match', () => {
    renderTable([
      makeUser({ user_login: 'vscode-chat', clients_used: ['vscode'], used_cli: false }),
      makeUser({
        user_login: 'cli-only',
        user_id: 2,
        clients_used: ['copilot_cli'],
        used_chat: false,
      }),
    ]);

    toggleFilterOptions('Clients used', ['VS Code']);
    toggleFilterOptions('Feature used', ['CLI']);

    expect(screen.getByText('No users match the selected filters')).toBeTruthy();
  });

  it.each([
    {
      filter: 'app',
      label: 'App',
      included: makeUser({ user_login: 'app-user', used_copilot_app: true }),
      excluded: [makeUser({ user_id: 2, user_login: 'non-app-user', used_copilot_app: false })],
    },
    {
      filter: 'vscode_agent',
      label: 'VS Code Agents window',
      included: makeUser({ user_login: 'agents-window-user', used_agent: false, used_vscode_agent: true }),
      excluded: [
        makeUser({ user_id: 2, user_login: 'editor-only-user', used_vscode_agent: false }),
        makeUser({ user_id: 3, user_login: 'unreported-user', used_vscode_agent: null }),
      ],
    },
  ])('filters users by the $filter feature', ({ label, included, excluded }) => {
    renderTable([included, ...excluded]);

    toggleFilterOptions('Feature used', [label]);

    const table = screen.getByRole('table');
    expect(within(table).getByText(included.user_login)).toBeTruthy();
    for (const user of excluded) expect(within(table).queryByText(user.user_login)).toBeNull();
  });

  it('labels explicit VS Code Agents usage with a feature chip', () => {
    renderTable([makeUser({ used_vscode_agent: true })]);

    expect(within(screen.getByRole('table')).getByText('VS Code Agents window')).toBeTruthy();
  });

  it('labels and filters only users with explicit Local BYOK usage', () => {
    const localByokUser = makeUser({
      user_login: 'byok-user',
      used_local_byok: true,
    });
    const nonByokUsers = [
      makeUser({ user_id: 2, user_login: 'false-user', used_local_byok: false }),
      makeUser({ user_id: 3, user_login: 'unreported-user' }),
    ];
    renderTable([localByokUser, ...nonByokUsers]);

    expect(within(screen.getByRole('table')).getByText('Local BYOK')).toBeTruthy();
    toggleFilterOptions('Feature used', ['Local BYOK']);

    const table = screen.getByRole('table');
    expect(within(table).getByText('byok-user')).toBeTruthy();
    for (const user of nonByokUsers) {
      expect(within(table).queryByText(user.user_login)).toBeNull();
    }
    expect(getResultCount()).toBe('Showing 1 of 3 users');
  });

  it('filters by Custom Model Provider without adding a table chip', () => {
    renderTable([
      makeUser({ user_login: 'provider-user', used_custom_model_provider: true }),
      makeUser({ user_id: 2, user_login: 'plain-user' }),
    ]);

    toggleFilterOptions('Feature used', ['Custom Model Provider']);

    const table = screen.getByRole('table');
    expect(within(table).getByText('provider-user')).toBeTruthy();
    expect(within(table).queryByText('plain-user')).toBeNull();
    expect(within(table).queryByText('Custom Model Provider')).toBeNull();
  });

  it('forwards row selection with the selected user login and id', () => {
    const onUserClick = vi.fn();
    renderTable([
      makeUser({ user_login: 'octocat', user_id: 42 }),
      makeUser({
        user_login: 'hubot',
        user_id: 7,
        total_user_initiated_interactions: 5,
      }),
    ], onUserClick);

    fireEvent.click(within(screen.getByRole('table')).getByText('octocat'));

    expect(onUserClick).toHaveBeenCalledWith('octocat', 42);
  });
});

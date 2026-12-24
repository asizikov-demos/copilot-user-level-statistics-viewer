// @vitest-environment jsdom

import { act, cleanup, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useUserFilters } from '../useUserFilters';
import { makeUserSummary } from '../../__tests__/factories/aggregatedMetrics';

function applySearch(setSearchQuery: (value: string) => void, query: string) {
  act(() => setSearchQuery(query));
  act(() => {
    vi.advanceTimersByTime(200);
  });
}

describe('useUserFilters', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    cleanup();
    vi.useRealTimers();
  });

  it('matches mid-string, hyphenated, and EMU suffix substrings case-insensitively after trimming', () => {
    const users = [
      makeUserSummary({ user_id: 1, user_login: 'john-smith' }),
      makeUserSummary({ user_id: 2, user_login: 'JSmith_corp' }),
      makeUserSummary({ user_id: 3, user_login: 'alice_octocorp' }),
      makeUserSummary({ user_id: 4, user_login: 'octocat' }),
      makeUserSummary({ user_id: 5, user_login: '' }),
    ];

    const { result } = renderHook(() => useUserFilters(users));

    act(() => result.current.setSearchQuery('  SMITH  '));
    expect(result.current.filteredUsers.map(user => user.user_login)).toEqual([
      'john-smith',
      'JSmith_corp',
      'alice_octocorp',
      'octocat',
      '',
    ]);

    act(() => {
      vi.advanceTimersByTime(200);
    });
    expect(result.current.filteredUsers.map(user => user.user_login)).toEqual([
      'john-smith',
      'JSmith_corp',
    ]);

    applySearch(result.current.setSearchQuery, '_OCTOCORP');
    expect(result.current.filteredUsers.map(user => user.user_login)).toEqual(['alice_octocorp']);

    applySearch(result.current.setSearchQuery, 'cat');
    expect(result.current.filteredUsers.map(user => user.user_login)).toEqual(['octocat']);

    applySearch(result.current.setSearchQuery, 'missing-handle');
    expect(result.current.filteredUsers).toEqual([]);
  });

  it('treats empty and whitespace-only queries as unrestricted and clears active search immediately', () => {
    const users = [
      makeUserSummary({ user_id: 1, user_login: 'john-smith' }),
      makeUserSummary({ user_id: 2, user_login: 'alice_corp' }),
    ];

    const { result } = renderHook(() => useUserFilters(users));
    expect(result.current.hasActiveFilters).toBe(false);

    applySearch(result.current.setSearchQuery, '   ');
    expect(result.current.hasActiveFilters).toBe(true);
    expect(result.current.filteredUsers.map(user => user.user_login)).toEqual([
      'john-smith',
      'alice_corp',
    ]);

    applySearch(result.current.setSearchQuery, 'smith');
    expect(result.current.filteredUsers.map(user => user.user_login)).toEqual(['john-smith']);

    act(() => result.current.clearFilters());
    expect(result.current.searchQuery).toBe('');
    expect(result.current.hasActiveFilters).toBe(false);
    expect(result.current.filteredUsers.map(user => user.user_login)).toEqual([
      'john-smith',
      'alice_corp',
    ]);

    act(() => {
      vi.advanceTimersByTime(200);
    });
    expect(result.current.filteredUsers.map(user => user.user_login)).toEqual([
      'john-smith',
      'alice_corp',
    ]);
  });

  it('intersects substring search with client, feature, and server-side-only telemetry filters', () => {
    const users = [
      makeUserSummary({
        user_id: 1,
        user_login: 'ann-smith_emu',
        clients_used: [' GITHUB_APP ', 'vscode'],
        used_cli: true,
        has_server_side_only_telemetry: true,
      }),
      makeUserSummary({
        user_id: 2,
        user_login: 'bob-smith_emu',
        clients_used: ['jetbrains'],
        used_cli: true,
        has_server_side_only_telemetry: true,
      }),
      makeUserSummary({
        user_id: 3,
        user_login: 'cara-smith_emu',
        clients_used: ['copilot_app'],
        used_cli: false,
        has_server_side_only_telemetry: true,
      }),
      makeUserSummary({
        user_id: 4,
        user_login: 'dan-smith_emu',
        clients_used: ['copilot_app'],
        used_cli: true,
        has_server_side_only_telemetry: false,
      }),
      makeUserSummary({
        user_id: 5,
        user_login: 'eve-jones_emu',
        clients_used: ['copilot_app'],
        used_cli: true,
        has_server_side_only_telemetry: true,
      }),
    ];

    const { result } = renderHook(() => useUserFilters(users));

    act(() => {
      result.current.setSearchQuery('smith');
      result.current.setSelectedClients(['copilot_app']);
      result.current.setSelectedFeatures(['cli']);
      result.current.setServerSideOnlyTelemetry(true);
    });
    act(() => {
      vi.advanceTimersByTime(200);
    });

    expect(result.current.hasActiveFilters).toBe(true);
    expect(result.current.filteredUsers.map(user => user.user_login)).toEqual(['ann-smith_emu']);

    act(() => result.current.clearFilters());
    expect(result.current.hasActiveFilters).toBe(false);
    expect(result.current.filteredUsers).toHaveLength(5);
  });

  it('starts from saved filter state with the saved search already applied', () => {
    const users = [
      makeUserSummary({ user_id: 1, user_login: 'octocat', used_cli: true, has_server_side_only_telemetry: true }),
      makeUserSummary({ user_id: 2, user_login: 'octodog', used_cli: true }),
      makeUserSummary({ user_id: 3, user_login: 'hubot', used_cli: true, has_server_side_only_telemetry: true }),
    ];

    const { result } = renderHook(() => useUserFilters(users, {
      searchQuery: ' OCTO ',
      selectedClients: [],
      selectedFeatures: ['cli'],
      serverSideOnlyTelemetry: true,
    }));

    expect(result.current).toMatchObject({
      searchQuery: ' OCTO ',
      selectedFeatures: ['cli'],
      serverSideOnlyTelemetry: true,
      isSearchPending: false,
      hasActiveFilters: true,
    });
    expect(result.current.filteredUsers.map(user => user.user_login)).toEqual(['octocat']);
  });
});


// @vitest-environment jsdom
import { act, cleanup, render } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { VIEW_MODES } from '../../types/navigation';
import { NavigationProvider, useNavigation } from '../NavigationContext';
import { ReportHistory, createMemoryHost } from '../navigation/reportHistory';

const OCTOCAT = { id: 42, login: 'octocat' };
let navigation: ReturnType<typeof useNavigation>;

function Probe() {
  navigation = useNavigation();
  return null;
}

function renderProvider(history?: ReportHistory) {
  return render(<NavigationProvider history={history}><Probe /></NavigationProvider>);
}

function traverse(go: () => void): Promise<void> {
  return act(() => new Promise<void>(resolve => {
    window.addEventListener('popstate', () => resolve(), { once: true });
    go();
  }));
}

beforeEach(() => {
  vi.spyOn(window, 'requestAnimationFrame').mockImplementation(callback => {
    callback(0);
    return 0;
  });
  vi.spyOn(window, 'scrollTo').mockImplementation(() => {});
  window.history.replaceState(null, '', '/#/users/1');
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe('NavigationProvider', () => {
  it('starts on the uploader with the app title and corrects a deep address', () => {
    renderProvider();

    expect(navigation).toMatchObject({ reportId: null, currentView: VIEW_MODES.OVERVIEW, selectedUser: null });
    expect(window.location.hash).toBe('');
    expect(document.title).toBe('GitHub Copilot User Level Metrics Viewer');
  });

  it('names the section in the page title without the user login', () => {
    renderProvider();
    act(() => navigation.openReport(5));
    expect(document.title).toBe('Overview · GitHub Copilot User Level Metrics Viewer');

    act(() => navigation.navigateTo(VIEW_MODES.AI_CREDITS));
    expect(document.title).toBe('AI Credits · GitHub Copilot User Level Metrics Viewer');
    expect(window.location.hash).toBe('#/ai-credits');

    act(() => navigation.selectUser(OCTOCAT));
    expect(navigation.selectedUser).toEqual(OCTOCAT);
    expect(document.title).toBe('User details · GitHub Copilot User Level Metrics Viewer');
    expect(document.title).not.toContain('octocat');
  });

  it('returns from a profile opened on Users with history.back and from elsewhere by replacing', async () => {
    renderProvider();
    act(() => navigation.openReport(5));
    act(() => navigation.navigateTo(VIEW_MODES.USERS));
    act(() => navigation.selectUser(OCTOCAT));
    const length = window.history.length;

    await traverse(() => navigation.backToUsers());
    expect(navigation.currentView).toBe(VIEW_MODES.USERS);
    expect(window.history.length).toBe(length);

    act(() => navigation.navigateTo(VIEW_MODES.OVERVIEW));
    act(() => navigation.selectUser(OCTOCAT));
    const before = window.history.length;
    act(() => navigation.backToUsers());
    expect(navigation.currentView).toBe(VIEW_MODES.USERS);
    expect(window.history.length).toBe(before);
    expect(window.location.hash).toBe('#/users');
  });

  it('follows Back and Forward through sections and the uploader', async () => {
    renderProvider();
    act(() => navigation.openReport(5));
    act(() => navigation.navigateTo(VIEW_MODES.LANGUAGES));

    await traverse(() => window.history.back());
    expect(navigation).toMatchObject({ reportId: 5, currentView: VIEW_MODES.OVERVIEW });
    await traverse(() => window.history.back());
    expect(navigation.reportId).toBeNull();
    await traverse(() => window.history.forward());
    await traverse(() => window.history.forward());
    expect(navigation).toMatchObject({ reportId: 5, currentView: VIEW_MODES.LANGUAGES });
  });

  it('replaces the entry for redirects and maps a bare user details view to Users', () => {
    const history = new ReportHistory(createMemoryHost());
    renderProvider(history);
    act(() => navigation.openReport(5));
    const { entry } = history.getSnapshot();

    act(() => navigation.navigateTo(VIEW_MODES.USER_DETAILS, { replace: true }));
    expect(navigation.currentView).toBe(VIEW_MODES.USERS);
    expect(history.getSnapshot()).toMatchObject({ cause: 'replace' });
    expect(history.getSnapshot().entry).not.toBe(entry);
  });

  it('shows the uploader in a new entry on reset and forgets the report', async () => {
    renderProvider();
    act(() => navigation.openReport(5));
    act(() => navigation.navigateTo(VIEW_MODES.ABOUT));
    act(() => navigation.resetNavigation());

    expect(navigation.reportId).toBeNull();
    expect(document.title).toBe('GitHub Copilot User Level Metrics Viewer');
    await traverse(() => window.history.back());
    expect(navigation.reportId).toBeNull();
    expect(window.location.hash).toBe('');
  });
});

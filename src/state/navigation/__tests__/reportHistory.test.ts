// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { VIEW_MODES } from '../../../types/navigation';
import { ReportHistory, createMemoryHost } from '../reportHistory';
import { formatPageTitle, formatRouteHash, parseRouteHash } from '../routes';

const NEXT_STATE = { __NA: true, __PRIVATE_NEXTJS_INTERNALS_TREE: { tree: ['test'] } };
const OCTOCAT = { id: 42, login: 'octocat' };

function traverse(go: () => void): Promise<void> {
  return new Promise(resolve => {
    window.addEventListener('popstate', () => resolve(), { once: true });
    go();
  });
}

function entryState() {
  return (window.history.state as { metricsViewer: { report: number | null; entry: number; parent: boolean } }).metricsViewer;
}

describe('report routes', () => {
  it('round-trips section and user detail addresses', () => {
    expect(formatRouteHash({ view: VIEW_MODES.CLIENT_VERSIONS, detail: null })).toBe('#/fleet-health');
    expect(parseRouteHash('#/fleet-health')).toEqual({ view: VIEW_MODES.CLIENT_VERSIONS, detail: null });
    expect(formatRouteHash({ view: VIEW_MODES.USER_DETAILS, detail: '3' })).toBe('#/users/3');
    expect(parseRouteHash('#/users/3/')).toEqual({ view: VIEW_MODES.USER_DETAILS, detail: '3' });
    expect(parseRouteHash('#/users')).toEqual({ view: VIEW_MODES.USERS, detail: null });
  });

  it('gives every view a distinct address', () => {
    const hashes = Object.values(VIEW_MODES).map(view => formatRouteHash({
      view,
      detail: view === VIEW_MODES.USER_DETAILS ? '1' : null,
    }));
    expect(new Set(hashes).size).toBe(hashes.length);
    hashes.forEach(hash => expect(parseRouteHash(hash)).not.toBeNull());
  });

  it('rejects unknown sections and anything that is not an opaque user number', () => {
    expect(parseRouteHash('')).toBeNull();
    expect(parseRouteHash('#/settings')).toBeNull();
    expect(parseRouteHash('#/users/octocat')).toBeNull();
    expect(parseRouteHash('#/users/0')).toBeNull();
    expect(parseRouteHash('#/overview/1')).toBeNull();
    expect(parseRouteHash('#/users/1/2')).toBeNull();
  });

  it('names the section in the page title', () => {
    expect(formatPageTitle({ view: VIEW_MODES.MODEL_DETAILS, detail: null })).toBe('Model Usage · GitHub Copilot User Level Metrics Viewer');
    expect(formatPageTitle({ view: VIEW_MODES.USER_DETAILS, detail: '1' })).toBe('User details · GitHub Copilot User Level Metrics Viewer');
    expect(formatPageTitle(null)).toBe('GitHub Copilot User Level Metrics Viewer');
  });
});

describe('ReportHistory with the browser history', () => {
  let history: ReportHistory;
  let stop: () => void;

  beforeEach(() => {
    window.history.replaceState(NEXT_STATE, '', '/copilot-user-level-statistics-viewer/#/users/4');
    history = new ReportHistory(window);
    stop = history.start();
  });

  afterEach(() => stop());

  it('corrects an address opened without a report to the uploader and keeps the base path and Next.js state', () => {
    expect(window.location.pathname).toBe('/copilot-user-level-statistics-viewer/');
    expect(window.location.hash).toBe('');
    expect(window.history.state).toMatchObject(NEXT_STATE);
    expect(history.getSnapshot()).toMatchObject({ report: null, cause: 'start' });
  });

  it('keeps logins out of the address and history state', () => {
    history.openReport(7);
    const token = history.userToken(OCTOCAT);
    history.navigate({ view: VIEW_MODES.USER_DETAILS, detail: token }, { parent: true });

    expect(window.location.hash).toBe(`#/users/${token}`);
    expect(JSON.stringify(window.history.state)).not.toContain('octocat');
    expect(window.location.href).not.toContain('octocat');
    expect(history.resolveUser(token)).toEqual(OCTOCAT);
    expect(history.userToken({ ...OCTOCAT })).toBe(token);
    expect(history.resolveUser('99')).toBeNull();
  });

  it('moves Back and Forward between the uploader, sections and user details', async () => {
    history.openReport(7);
    history.navigate({ view: VIEW_MODES.USERS, detail: null });
    history.navigate({ view: VIEW_MODES.USER_DETAILS, detail: history.userToken(OCTOCAT) }, { parent: true });

    await traverse(() => window.history.back());
    expect(history.getSnapshot()).toMatchObject({ report: 7, route: { view: VIEW_MODES.USERS, detail: null }, cause: 'traverse' });
    await traverse(() => window.history.back());
    expect(window.location.hash).toBe('#/overview');
    await traverse(() => window.history.back());
    expect(history.getSnapshot()).toMatchObject({ report: null });
    expect(window.location.hash).toBe('');

    await traverse(() => window.history.forward());
    expect(history.getSnapshot()).toMatchObject({ report: 7, route: { view: VIEW_MODES.OVERVIEW, detail: null } });
    expect(window.history.state).toMatchObject(NEXT_STATE);
  });

  it('does not add an entry for the page already shown', () => {
    history.openReport(7);
    const { entry } = history.getSnapshot();
    history.navigate({ view: VIEW_MODES.OVERVIEW, detail: null });
    expect(history.getSnapshot().entry).toBe(entry);
  });

  it('returns from user details to the existing Users entry', async () => {
    history.openReport(7);
    history.navigate({ view: VIEW_MODES.USERS, detail: null });
    const list = history.getSnapshot().entry;
    history.navigate({ view: VIEW_MODES.USER_DETAILS, detail: history.userToken(OCTOCAT) }, { parent: true });

    let result: ReturnType<ReportHistory['closeUserDetails']> = null;
    await traverse(() => { result = history.closeUserDetails(); });
    expect(result).toBe('back');
    expect(history.getSnapshot()).toMatchObject({ entry: list, route: { view: VIEW_MODES.USERS, detail: null } });
  });

  it('replaces user details opened from another page instead of adding a Users entry', () => {
    history.openReport(7);
    history.navigate({ view: VIEW_MODES.AI_CREDITS, detail: null });
    history.navigate({ view: VIEW_MODES.USER_DETAILS, detail: history.userToken(OCTOCAT) });
    const before = window.history.length;

    expect(history.closeUserDetails()).toBe('replace');
    expect(window.history.length).toBe(before);
    expect(window.location.hash).toBe('#/users');
  });

  it('never reopens a replaced or closed report from its old entries', async () => {
    history.openReport(7);
    history.navigate({ view: VIEW_MODES.LANGUAGES, detail: null });
    history.closeReport();
    expect(history.getSnapshot().report).toBeNull();
    history.openReport(8);

    await traverse(() => window.history.back());
    expect(history.getSnapshot().report).toBeNull();
    await traverse(() => window.history.back());
    expect(history.getSnapshot().report).toBeNull();
    expect(window.location.hash).toBe('');
    expect(entryState().report).toBeNull();
  });

  it('shows the uploader for entries of a report forgotten while a replacement loads', async () => {
    history.openReport(7);
    await traverse(() => window.history.back());
    history.forgetReport();

    await traverse(() => window.history.forward());
    expect(history.getSnapshot().report).toBeNull();
    expect(window.location.hash).toBe('');
  });

  it('follows an address edited by hand while a report is open', async () => {
    history.openReport(7);
    await traverse(() => { window.location.hash = '#/model-usage'; });
    expect(history.getSnapshot()).toMatchObject({ report: 7, route: { view: VIEW_MODES.MODEL_DETAILS, detail: null } });
    expect(entryState().report).toBe(7);

    await traverse(() => { window.location.hash = '#/unknown'; });
    expect(history.getSnapshot().report).toBeNull();
    expect(window.location.hash).toBe('');
  });
});

describe('ReportHistory with an in-memory history', () => {
  it('replaces user details when no parent entry exists and goes back when one does', () => {
    const history = new ReportHistory(createMemoryHost());
    history.start();
    history.openReport(1);
    history.navigate({ view: VIEW_MODES.USERS, detail: null });
    const list = history.getSnapshot().entry;
    history.navigate({ view: VIEW_MODES.USER_DETAILS, detail: history.userToken(OCTOCAT) }, { parent: true });

    expect(history.closeUserDetails()).toBe('back');
    expect(history.getSnapshot()).toMatchObject({ entry: list, cause: 'traverse' });
    expect(history.closeUserDetails()).toBeNull();
  });
});

describe('ReportHistory transient entry state', () => {
  function openUsers() {
    const host = createMemoryHost();
    const history = new ReportHistory(host);
    history.start();
    history.openReport(1);
    const overview = history.getSnapshot().entry;
    history.navigate({ view: VIEW_MODES.USERS, detail: null });
    return { host, history, overview, users: history.getSnapshot().entry };
  }

  it('gives each report entry its own key and keeps it across Back', () => {
    const { history, overview, users } = openUsers();
    const usersKey = history.entryKey(users);

    expect(history.entryKey(overview)).toBeDefined();
    expect(usersKey).toBeDefined();
    expect(usersKey).not.toBe(history.entryKey(overview));

    history.navigate({ view: VIEW_MODES.USER_DETAILS, detail: history.userToken(OCTOCAT) }, { parent: true });
    history.closeUserDetails();
    expect(history.getSnapshot().entry).toBe(users);
    expect(history.entryKey(users)).toBe(usersKey);
  });

  it('remembers scroll positions only for live entries of the current report', () => {
    const { history, users } = openUsers();
    history.saveScrollPosition(users, { left: 0, top: 300 });
    history.saveScrollPosition(9999, { left: 0, top: 10 });

    expect(history.scrollPosition(users)).toEqual({ left: 0, top: 300 });
    expect(history.scrollPosition(9999)).toBeUndefined();
  });

  it('releases the state of an entry it replaces', () => {
    const { history, users } = openUsers();
    history.saveScrollPosition(users, { left: 0, top: 300 });

    history.navigate({ view: VIEW_MODES.LANGUAGES, detail: null }, { replace: true });
    expect(history.entryKey(users)).toBeUndefined();
    expect(history.scrollPosition(users)).toBeUndefined();
    history.saveScrollPosition(users, { left: 0, top: 300 });
    expect(history.scrollPosition(users)).toBeUndefined();
    expect(history.entryKey(history.getSnapshot().entry)).toBeDefined();
  });

  it('clears keys and scroll positions when the report is forgotten or replaced', () => {
    const { history, overview, users } = openUsers();
    history.saveScrollPosition(users, { left: 0, top: 300 });

    history.forgetReport();
    expect(history.entryKey(overview)).toBeUndefined();
    expect(history.entryKey(users)).toBeUndefined();
    expect(history.scrollPosition(users)).toBeUndefined();

    history.openReport(2);
    const entry = history.getSnapshot().entry;
    history.saveScrollPosition(entry, { left: 0, top: 50 });
    history.openReport(3);
    expect(history.entryKey(entry)).toBeUndefined();
    expect(history.scrollPosition(entry)).toBeUndefined();
  });

  it('takes over scroll restoration while started and hands it back on cleanup', () => {
    const host = createMemoryHost();
    host.history.scrollRestoration = 'auto';
    const stop = new ReportHistory(host).start();

    expect(host.history.scrollRestoration).toBe('manual');
    stop();
    expect(host.history.scrollRestoration).toBe('auto');
  });
});

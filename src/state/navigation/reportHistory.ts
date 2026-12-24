import { VIEW_MODES, type SelectedUser } from '../../types/navigation';
import { OVERVIEW_ROUTE, formatRouteHash, parseRouteHash, sameRoute, type ReportRoute } from './routes';

/**
 * Browser history for the in-memory report; the only code that calls the History API.
 * Each entry's address is a hash route such as `#/users/3`, and `history.state` holds
 * only numbers under one key: the report the entry belongs to, an entry number and
 * whether the previous entry is its parent page. User details use opaque per-report
 * tokens that map to users in memory, so logins never reach the URL or `history.state`.
 */

const STATE_KEY = 'metricsViewer';

interface EntryState {
  report: number | null;
  entry: number;
  /** The previous history entry is this entry's parent page, so in-app Back can use `history.back()`. */
  parent: boolean;
}

export type NavigationCause = 'start' | 'push' | 'replace' | 'traverse';

export interface NavigationSnapshot {
  /** Report shown by the current entry; null shows the uploader. */
  report: number | null;
  route: ReportRoute;
  /** Identifies the current entry, e.g. for remembering its scroll position. */
  entry: number;
  cause: NavigationCause;
}

interface HistoryLike {
  readonly state: unknown;
  scrollRestoration?: ScrollRestoration;
  pushState(data: unknown, unused: string, url?: string): void;
  replaceState(data: unknown, unused: string, url?: string): void;
  back(): void;
}

/** The parts of `window` the store uses, so tests can supply an in-memory history. */
export interface HistoryHost {
  readonly history: HistoryLike;
  readonly location: { readonly pathname: string; readonly search: string; readonly hash: string };
  addEventListener(type: 'popstate', listener: () => void): void;
  removeEventListener(type: 'popstate', listener: () => void): void;
}

export interface ScrollPosition {
  left: number;
  top: number;
}

export interface NavigateOptions {
  replace?: boolean;
  /** The current page is the new page's parent, e.g. Users opening one of its rows. */
  parent?: boolean;
}

function readEntry(state: unknown): EntryState | null {
  if (typeof state !== 'object' || state === null) return null;
  const value = (state as Record<string, unknown>)[STATE_KEY];
  if (typeof value !== 'object' || value === null) return null;
  const { report, entry, parent } = value as Record<string, unknown>;
  if ((report !== null && typeof report !== 'number') || typeof entry !== 'number') return null;
  return { report, entry, parent: parent === true };
}

/** Random so entries left by an earlier page load never match a report loaded after a reload. */
export function createReportId(): number {
  return Math.floor(Math.random() * 2 ** 31) + 1;
}

function userKey({ id, login }: SelectedUser): string {
  return `${id}\u0000${login}`;
}

export class ReportHistory {
  private snapshot: NavigationSnapshot = { report: null, route: OVERVIEW_ROUTE, entry: 0, cause: 'start' };
  private activeReport: number | null = null;
  private nextEntry = 1;
  private readonly listeners = new Set<() => void>();
  private readonly userTokens = new Map<string, string>();
  private readonly usersByToken = new Map<string, SelectedUser>();
  private readonly entryKeys = new Map<number, object>();
  private readonly scrollPositions = new Map<number, ScrollPosition>();
  /** Next.js keeps its router state in `history.state`; entries must keep it or Back reloads the page. */
  private nextState: Record<string, unknown> = {};

  constructor(private readonly host: HistoryHost) {}

  /** Corrects the current address to the uploader (reports live only in memory) and listens for Back and Forward. */
  start(): () => void {
    const previousScrollRestoration = this.host.history.scrollRestoration;
    if (previousScrollRestoration !== undefined) this.host.history.scrollRestoration = 'manual';
    this.captureNextState();
    if (this.activeReport === null) this.write('replace', null, OVERVIEW_ROUTE, false, 'start');
    this.host.addEventListener('popstate', this.handlePopState);
    return () => {
      this.host.removeEventListener('popstate', this.handlePopState);
      if (previousScrollRestoration !== undefined) this.host.history.scrollRestoration = previousScrollRestoration;
    };
  }

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };

  getSnapshot = (): NavigationSnapshot => this.snapshot;

  /** Opaque identity for transient UI state; never written to browser history. */
  entryKey(entry: number): object | undefined {
    return this.entryKeys.get(entry);
  }

  /** Remembers where a live entry of the current report was scrolled; ignored for other entries. */
  saveScrollPosition(entry: number, position: ScrollPosition): void {
    if (this.entryKeys.has(entry)) this.scrollPositions.set(entry, position);
  }

  scrollPosition(entry: number): ScrollPosition | undefined {
    return this.scrollPositions.get(entry);
  }

  /** Shows a newly loaded report on Overview. Its user tokens replace the previous report's. */
  openReport(report: number): void {
    this.forgetReport();
    this.activeReport = report;
    this.write('push', report, OVERVIEW_ROUTE, false);
  }

  /** The report is gone from memory: its entries show the uploader from now on. */
  forgetReport(): void {
    this.activeReport = null;
    this.userTokens.clear();
    this.usersByToken.clear();
    this.entryKeys.clear();
    this.scrollPositions.clear();
  }

  /** Drops the report and adds an uploader entry. */
  closeReport(): void {
    this.forgetReport();
    if (this.snapshot.report === null) return;
    this.write('push', null, OVERVIEW_ROUTE, false);
  }

  navigate(route: ReportRoute, { replace = false, parent = false }: NavigateOptions = {}): void {
    const { report } = this.snapshot;
    if (report === null || sameRoute(route, this.snapshot.route)) return;
    this.write(replace ? 'replace' : 'push', report, route, parent && !replace);
  }

  /** In-app Back from user details: returns to the parent's existing entry instead of adding one. */
  closeUserDetails(): 'back' | 'replace' | null {
    const { report, route } = this.snapshot;
    if (report === null || route.view !== VIEW_MODES.USER_DETAILS) return null;
    if (readEntry(this.host.history.state)?.parent) {
      this.host.history.back();
      return 'back';
    }
    this.write('replace', report, { view: VIEW_MODES.USERS, detail: null }, false);
    return 'replace';
  }

  /** Opaque URL segment for a user in the current report. */
  userToken(user: SelectedUser): string {
    const key = userKey(user);
    let token = this.userTokens.get(key);
    if (token === undefined) {
      token = String(this.userTokens.size + 1);
      this.userTokens.set(key, token);
      this.usersByToken.set(token, { id: user.id, login: user.login });
    }
    return token;
  }

  resolveUser(token: string | null): SelectedUser | null {
    return token === null ? null : this.usersByToken.get(token) ?? null;
  }

  private readonly handlePopState = (): void => {
    this.captureNextState();
    const state = readEntry(this.host.history.state);
    const route = parseRouteHash(this.host.location.hash);

    if (state) {
      if (state.report === null || state.report !== this.activeReport) {
        // The uploader, or a page of a report that is no longer in memory.
        if (state.report === null && route === null) this.set(null, OVERVIEW_ROUTE, state.entry, 'traverse');
        else this.write('replace', null, OVERVIEW_ROUTE, false, 'traverse');
        return;
      }
      if (route === null) this.write('replace', state.report, OVERVIEW_ROUTE, state.parent, 'traverse', state.entry);
      else this.set(state.report, route, state.entry, 'traverse');
      return;
    }

    // An address typed or edited by hand.
    if (this.activeReport !== null && route !== null) this.write('replace', this.activeReport, route, false, 'traverse');
    else this.write('replace', null, OVERVIEW_ROUTE, false, 'traverse');
  };

  private write(
    mode: 'push' | 'replace',
    report: number | null,
    route: ReportRoute,
    parent: boolean,
    cause: NavigationCause = mode,
    // After Back or Forward the browser's current entry is the popped one, not the snapshot's.
    replacedEntry: number | undefined = cause === 'traverse' ? undefined : this.snapshot.entry,
  ): void {
    if (mode === 'replace' && replacedEntry !== undefined) {
      // The overwritten entry can never be revisited, so release its transient state.
      this.entryKeys.delete(replacedEntry);
      this.scrollPositions.delete(replacedEntry);
    }
    const entry = this.nextEntry++;
    const { pathname, search } = this.host.location;
    const url = report === null ? `${pathname}${search}` : `${pathname}${search}${formatRouteHash(route)}`;
    const data = { ...this.nextState, [STATE_KEY]: { report, entry, parent } satisfies EntryState };
    if (mode === 'push') this.host.history.pushState(data, '', url);
    else this.host.history.replaceState(data, '', url);
    this.set(report, route, entry, cause);
  }

  private set(report: number | null, route: ReportRoute, entry: number, cause: NavigationCause): void {
    if (report !== null && !this.entryKeys.has(entry)) this.entryKeys.set(entry, {});
    this.snapshot = { report, route, entry, cause };
    this.listeners.forEach(listener => listener());
  }

  private captureNextState(): void {
    const state = this.host.history.state;
    if (typeof state !== 'object' || state === null) return;
    const next = Object.fromEntries(Object.entries(state).filter(([key]) => key.startsWith('__')));
    if (Object.keys(next).length > 0) this.nextState = next;
  }
}

/** An in-memory history for rendering without the browser's (prerendering and tests). */
export function createMemoryHost(): HistoryHost {
  const entries: Array<{ state: unknown; hash: string }> = [{ state: null, hash: '' }];
  let index = 0;
  const listeners = new Set<() => void>();
  const hashOf = (url?: string) => (url?.includes('#') ? url.slice(url.indexOf('#')) : '');
  return {
    history: {
      get state() { return entries[index].state; },
      pushState(state, _unused, url) {
        entries.splice(index + 1, entries.length, { state, hash: hashOf(url) });
        index = entries.length - 1;
      },
      replaceState(state, _unused, url) {
        entries[index] = { state, hash: hashOf(url) };
      },
      back() {
        if (index === 0) return;
        index--;
        listeners.forEach(listener => listener());
      },
    },
    location: {
      pathname: '/',
      search: '',
      get hash() { return entries[index].hash; },
    },
    addEventListener: (_type, listener) => listeners.add(listener),
    removeEventListener: (_type, listener) => listeners.delete(listener),
  };
}

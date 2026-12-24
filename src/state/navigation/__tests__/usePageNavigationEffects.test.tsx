// @vitest-environment jsdom

import { act, cleanup, render, screen, waitFor } from '@testing-library/react';
import { useSyncExternalStore } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { VIEW_MODES } from '../../../types/navigation';
import { ReportHistory, createMemoryHost } from '../reportHistory';
import { usePageNavigationEffects } from '../usePageNavigationEffects';

const USERS = { view: VIEW_MODES.USERS, detail: null } as const;

function Page({ history, readyEntry }: { history: ReportHistory; readyEntry: number | null }) {
  const { mainRef, announcement } = usePageNavigationEffects(history);
  useSyncExternalStore(history.subscribe, history.getSnapshot);
  return (
    <main ref={mainRef} tabIndex={-1} data-testid="main">
      {readyEntry !== null && <span hidden data-report-page-ready={readyEntry} />}
      <p data-testid="announcement">{announcement}</p>
    </main>
  );
}

function setScroll(top: number) {
  Object.defineProperty(window, 'scrollY', { configurable: true, writable: true, value: top });
}

describe('usePageNavigationEffects', () => {
  let history: ReportHistory;
  let stop: () => void;
  let scrollTo: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    history = new ReportHistory(createMemoryHost());
    stop = history.start();
    scrollTo = vi.fn();
    window.scrollTo = scrollTo as unknown as typeof window.scrollTo;
    setScroll(0);
  });

  afterEach(() => {
    cleanup();
    stop();
  });

  const main = () => screen.getByTestId('main');

  /** Overview, then Users scrolled to 600, then user details opened from Users. */
  function openUserDetailsFromScrolledUsers() {
    act(() => history.openReport(1));
    act(() => history.navigate(USERS));
    const users = history.getSnapshot().entry;
    setScroll(600);
    act(() => history.navigate({ view: VIEW_MODES.USER_DETAILS, detail: history.userToken({ id: 1, login: 'octocat' }) }, { parent: true }));
    setScroll(0);
    scrollTo.mockClear();
    return users;
  }

  it('leaves focus, scroll and the live region alone on the initial load', () => {
    render(<Page history={history} readyEntry={null} />);

    expect(document.activeElement).not.toBe(main());
    expect(scrollTo).not.toHaveBeenCalled();
    expect(screen.getByTestId('announcement').textContent).toBe('');
  });

  it('focuses the page, scrolls to the top and announces the section on push and replace', () => {
    render(<Page history={history} readyEntry={null} />);

    act(() => history.openReport(1));
    expect(document.activeElement).toBe(main());
    expect(scrollTo).toHaveBeenCalledWith({ top: 0, left: 0, behavior: 'instant' });
    expect(screen.getByTestId('announcement').textContent).toMatch(/^Overview · /);

    main().blur();
    scrollTo.mockClear();
    act(() => history.navigate(USERS, { replace: true }));
    expect(document.activeElement).toBe(main());
    expect(scrollTo).toHaveBeenCalledWith({ top: 0, left: 0, behavior: 'instant' });
    expect(screen.getByTestId('announcement').textContent).toMatch(/^Users · /);
  });

  it('restores a traversed entry only once its page reports ready', async () => {
    const { rerender } = render(<Page history={history} readyEntry={null} />);
    const users = openUserDetailsFromScrolledUsers();
    main().blur();

    act(() => { history.closeUserDetails(); });
    expect(history.getSnapshot()).toMatchObject({ entry: users, cause: 'traverse' });
    expect(document.activeElement).toBe(main());
    expect(scrollTo).not.toHaveBeenCalled();

    rerender(<Page history={history} readyEntry={users + 1000} />);
    await Promise.resolve();
    expect(scrollTo).not.toHaveBeenCalled();

    rerender(<Page history={history} readyEntry={users} />);
    await waitFor(() => expect(scrollTo).toHaveBeenCalledWith({ left: 0, top: 600, behavior: 'instant' }));
    expect(scrollTo).toHaveBeenCalledTimes(1);
  });

  it('restores immediately when the traversed page is already mounted', () => {
    render(<Page history={history} readyEntry={null} />);
    const users = openUserDetailsFromScrolledUsers();
    cleanup();
    render(<Page history={history} readyEntry={users} />);

    act(() => { history.closeUserDetails(); });
    expect(scrollTo).toHaveBeenCalledWith({ left: 0, top: 600, behavior: 'instant' });
  });

  it('keeps no position for an uploader entry left from before a reload', () => {
    stop();
    const host = createMemoryHost();
    // Entry 2 of the earlier page load; after the reload the next report entry is also 2.
    host.history.pushState({ metricsViewer: { report: null, entry: 2, parent: false } }, '', '/');
    host.history.pushState(null, '', '/');
    history = new ReportHistory(host);
    stop = history.start();
    render(<Page history={history} readyEntry={null} />);

    act(() => host.history.back());
    expect(history.getSnapshot()).toMatchObject({ report: null, entry: 2, cause: 'traverse' });
    setScroll(500);
    act(() => history.openReport(7));

    expect(history.getSnapshot()).toMatchObject({ report: 7, entry: 2 });
    expect(history.scrollPosition(2)).toBeUndefined();
  });

  it('stops waiting for a traversed page once navigation moves on', async () => {
    const { rerender } = render(<Page history={history} readyEntry={null} />);
    const users = openUserDetailsFromScrolledUsers();
    act(() => { history.closeUserDetails(); });

    act(() => history.navigate({ view: VIEW_MODES.LANGUAGES, detail: null }));
    scrollTo.mockClear();
    rerender(<Page history={history} readyEntry={users} />);
    await new Promise(resolve => setTimeout(resolve, 0));

    expect(scrollTo).not.toHaveBeenCalled();
  });
});

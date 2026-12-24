'use client';

import { useLayoutEffect, useRef, useSyncExternalStore } from 'react';
import type { ReportHistory } from './reportHistory';
import { formatPageTitle } from './routes';

export function usePageNavigationEffects(history: ReportHistory) {
  const mainRef = useRef<HTMLElement>(null);
  const displayedEntry = useRef<number | null>(null);
  const snapshot = useSyncExternalStore(history.subscribe, history.getSnapshot, history.getSnapshot);
  const { entry, cause, report, route } = snapshot;

  useLayoutEffect(() => history.subscribe(() => {
    const previous = displayedEntry.current;
    if (previous !== null) {
      // The store notifies before React removes the outgoing page and clamps its scroll.
      history.saveScrollPosition(previous, { left: window.scrollX, top: window.scrollY });
      displayedEntry.current = null;
    }
  }), [history]);

  useLayoutEffect(() => {
    const main = mainRef.current;
    if (!main) return;
    // Uploader entries keep no position, and stale ones from before reload may reuse a report entry number.
    const ownEntry = report === null ? null : entry;
    if (cause === 'start') {
      displayedEntry.current = ownEntry;
      return;
    }

    main.focus({ preventScroll: true });
    const position = cause === 'traverse' && ownEntry !== null ? history.scrollPosition(ownEntry) : undefined;
    if (!position?.top && !position?.left) {
      window.scrollTo({ top: 0, left: 0, behavior: 'instant' });
      displayedEntry.current = ownEntry;
      return;
    }

    const restore = () => {
      if (!main.querySelector(`[data-report-page-ready="${entry}"]`)) return false;
      window.scrollTo({ ...position, behavior: 'instant' });
      displayedEntry.current = ownEntry;
      return true;
    };

    if (restore()) return;
    // The destination may be a Suspense fallback or waiting for user details from the worker.
    const observer = new MutationObserver(() => {
      if (restore()) observer.disconnect();
    });
    observer.observe(main, { childList: true, subtree: true, attributes: true, attributeFilter: ['data-report-page-ready'] });
    return () => observer.disconnect();
  }, [history, entry, cause, report]);

  return { mainRef, announcement: cause === 'start' ? '' : formatPageTitle(report === null ? null : route) };
}

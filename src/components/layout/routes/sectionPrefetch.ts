import { useEffect } from 'react';
import { VIEW_MODES, type ViewMode } from '../../../types/navigation';
import { LazyUserDetailsView } from '../../features/user-details/lazyUserDetailsView';
import { SECTION_VIEWS } from './sectionViews';
import { STANDARD_VIEW_MODES, isStandardViewMode } from './standardRouteRegistry';

const IDLE_FALLBACK_DELAY_MS = 1000;

export function preloadSection(view: ViewMode): Promise<void> {
  if (view === VIEW_MODES.USER_DETAILS) return LazyUserDetailsView.preload();
  if (isStandardViewMode(view)) return SECTION_VIEWS[view].preload();
  return Promise.resolve();
}

function whenIdle(callback: () => void): () => void {
  if (typeof window.requestIdleCallback === 'function') {
    const id = window.requestIdleCallback(callback);
    return () => window.cancelIdleCallback(id);
  }
  const id = setTimeout(callback, IDLE_FALLBACK_DELAY_MS);
  return () => clearTimeout(id);
}

/**
 * Downloads Overview while a report is processing, then the remaining sections
 * one at a time while the browser is idle.
 */
export function useSectionPrefetch(isLoading: boolean, hasData: boolean): void {
  useEffect(() => {
    if (isLoading) void preloadSection(VIEW_MODES.OVERVIEW);
  }, [isLoading]);

  useEffect(() => {
    if (!hasData) return;

    const queue: ViewMode[] = [...STANDARD_VIEW_MODES, VIEW_MODES.USER_DETAILS];
    let cancelled = false;
    let cancelIdle = () => {};
    const preloadNext = () => {
      const view = queue.shift();
      if (!view || cancelled) return;
      void preloadSection(view).then(() => {
        if (!cancelled) cancelIdle = whenIdle(preloadNext);
      });
    };
    cancelIdle = whenIdle(preloadNext);

    return () => {
      cancelled = true;
      cancelIdle();
    };
  }, [hasData]);
}

// @vitest-environment jsdom

import { renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { VIEW_MODES } from '../../../../types/navigation';
import { STANDARD_VIEW_MODES } from '../standardRouteRegistry';
import { useSectionPrefetch } from '../sectionPrefetch';

const mocks = vi.hoisted(() => ({ preloaded: [] as string[] }));

vi.mock('../sectionViews', async () => {
  const { VIEW_MODES: modes } = await import('../../../../types/navigation');
  return {
    SECTION_VIEWS: Object.fromEntries(Object.values(modes).map(view => [view, {
      preload: () => {
        mocks.preloaded.push(view);
        return Promise.resolve();
      },
    }])),
  };
});

vi.mock('../../../features/user-details/lazyUserDetailsView', () => ({
  LazyUserDetailsView: {
    preload: () => {
      mocks.preloaded.push('userDetails');
      return Promise.resolve();
    },
  },
}));

describe('useSectionPrefetch', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    mocks.preloaded.length = 0;
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('downloads only Overview while a report is processing', async () => {
    renderHook(() => useSectionPrefetch(true, false));
    await vi.runAllTimersAsync();

    expect(mocks.preloaded).toEqual([VIEW_MODES.OVERVIEW]);
  });

  it('downloads every section and the user profile one at a time when idle', async () => {
    renderHook(() => useSectionPrefetch(false, true));
    expect(mocks.preloaded).toEqual([]);

    await vi.advanceTimersToNextTimerAsync();
    expect(mocks.preloaded).toEqual([STANDARD_VIEW_MODES[0]]);

    await vi.runAllTimersAsync();
    expect(mocks.preloaded).toEqual([...STANDARD_VIEW_MODES, VIEW_MODES.USER_DETAILS]);
  });

  it('stops idle downloads when the report is cleared', async () => {
    const { rerender } = renderHook(
      ({ hasData }) => useSectionPrefetch(false, hasData),
      { initialProps: { hasData: true } },
    );
    await vi.advanceTimersToNextTimerAsync();
    rerender({ hasData: false });
    await vi.runAllTimersAsync();

    expect(mocks.preloaded).toEqual([STANDARD_VIEW_MODES[0]]);
  });
});

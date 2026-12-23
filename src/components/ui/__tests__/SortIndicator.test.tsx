// @vitest-environment jsdom
import { cleanup, render } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { SortIndicator, getSortIndicatorAriaSort } from '../SortIndicator';

afterEach(cleanup);

describe('getSortIndicatorAriaSort', () => {
  it('returns "none" for inactive columns', () => {
    expect(getSortIndicatorAriaSort(false, 'asc')).toBe('none');
    expect(getSortIndicatorAriaSort(false, 'desc')).toBe('none');
  });

  it('returns "ascending" for active ascending column', () => {
    expect(getSortIndicatorAriaSort(true, 'asc')).toBe('ascending');
  });

  it('returns "descending" for active descending column', () => {
    expect(getSortIndicatorAriaSort(true, 'desc')).toBe('descending');
  });
});

// The indicator is aria-hidden (aria-sort on the header carries the semantics), so these tests read its
// data-* state hooks and Octicon class, the only signals of which glyph and styling render.
describe('SortIndicator', () => {
  it('renders a hidden Octicon describing the active sort direction', () => {
    const ascending = render(<SortIndicator active direction="asc" />).container.firstElementChild;
    const descending = render(<SortIndicator active direction="desc" />).container.firstElementChild;

    expect(ascending?.getAttribute('aria-hidden')).toBe('true');
    expect(ascending?.getAttribute('data-active')).toBe('true');
    expect(ascending?.getAttribute('data-direction')).toBe('asc');
    expect(ascending?.querySelector('svg.octicon-triangle-up')).not.toBeNull();
    expect(descending?.getAttribute('data-direction')).toBe('desc');
    expect(descending?.querySelector('svg.octicon-triangle-down')).not.toBeNull();
  });

  it('renders a neutral sortable affordance for inactive columns', () => {
    const indicator = render(<SortIndicator active={false} direction="desc" />).container.firstElementChild;

    expect(indicator?.getAttribute('aria-hidden')).toBe('true');
    expect(indicator?.getAttribute('data-active')).toBe('false');
    expect(indicator?.getAttribute('data-direction')).toBe('none');
    expect(indicator?.querySelector('svg.octicon-arrow-switch')).not.toBeNull();
  });
});

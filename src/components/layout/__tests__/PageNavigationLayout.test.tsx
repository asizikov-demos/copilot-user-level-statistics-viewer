// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import Home from '../../../app/page';
import styles from '../AppShell.module.css';

const mocks = vi.hoisted(() => ({
  sections: [] as { id: string; label: string }[],
}));

vi.mock('../../../hooks/useIsReportShown', () => ({
  useIsReportShown: () => true,
}));

vi.mock('../../../state/NavigationContext', () => ({
  useReportPage: () => ({ mainRef: null, announcement: '' }),
}));

vi.mock('../useContextSections', () => ({
  useContextSections: () => ({ sections: mocks.sections, activeId: null }),
}));

vi.mock('../index', () => ({
  AppHeader: () => null,
  ViewRouter: () => <span>Page content</span>,
  StickyHeader: () => null,
  SideNav: () => null,
  ContextPanel: () => null,
  DataInfoBar: () => null,
}));

describe('page navigation layout', () => {
  afterEach(() => {
    cleanup();
    mocks.sections = [];
  });

  it('reserves rail space only while sections are rendered', () => {
    const { rerender } = render(<Home />);
    // The rail is reserved by a CSS Module class; jsdom has no layout, so the class is the observable behaviour.
    const content = screen.getByRole('main').parentElement?.parentElement;
    expect(content?.classList.contains(styles.withContextPanel)).toBe(false);

    mocks.sections = [{ id: 'overview', label: 'Overview' }];
    rerender(<Home />);
    expect(content?.classList.contains(styles.withContextPanel)).toBe(true);

    mocks.sections = [];
    rerender(<Home />);
    expect(content?.classList.contains(styles.withContextPanel)).toBe(false);
  });
});

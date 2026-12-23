// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import DashboardStatsCard from '../DashboardStatsCard';

afterEach(cleanup);

describe('DashboardStatsCard', () => {
  it('collapses decorative accents into a neutral card', () => {
    const { container } = render(<DashboardStatsCard label="Languages" value={42} accent="teal" />);
    const card = container.firstElementChild;

    // data-role/tone/size are the CSS hooks that drive card color and type scale; nothing accessible exposes them.
    expect(card?.getAttribute('data-role')).toBe('neutral');
    expect(card?.getAttribute('data-tone')).toBe('neutral');
    expect(card?.getAttribute('data-size')).toBe('lg');
    expect(screen.getByText('Languages')).toBeTruthy();
    expect(screen.getByText('42')).toBeTruthy();
  });

  it('keeps status roles for tinted cards and shows a dash for missing values', () => {
    const { container } = render(
      <DashboardStatsCard label="LOC deleted" value={null} accent="rose" tone="tint" helperText="Across all users" />
    );
    const card = container.firstElementChild;

    expect(card?.getAttribute('data-role')).toBe('danger');
    expect(card?.getAttribute('data-tone')).toBe('tint');
    expect(screen.getByText('—')).toBeTruthy();
    expect(screen.getByText('Across all users')).toBeTruthy();
  });
});

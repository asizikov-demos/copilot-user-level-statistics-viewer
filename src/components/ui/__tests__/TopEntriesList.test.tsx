// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import TopEntriesList from '../TopEntriesList';

const TestIcon = () => <svg data-icon="test" />;

afterEach(cleanup);

describe('TopEntriesList', () => {
  it('renders the shared empty state', () => {
    render(<TopEntriesList entries={[]} />);

    expect(screen.getByText('No data')).toBeTruthy();
  });

  it('renders formatted entries with icons, raw-name titles, and unique-user totals', () => {
    const total = 1234;
    const uniqueUsers = 56;
    const { container } = render(
      <TopEntriesList
        entries={[{ name: 'gpt-4o', total, uniqueUsers }]}
        formatName={(name) => `Formatted ${name}`}
        getIcon={() => TestIcon}
      />
    );

    expect(screen.getByText('Formatted gpt-4o').getAttribute('title')).toBe('gpt-4o');
    expect(screen.getByTitle(`${uniqueUsers.toLocaleString()} users`).textContent).toBe(total.toLocaleString());
    const icon = container.querySelector('svg[data-icon="test"]');
    expect(icon).not.toBeNull();
    expect(icon?.parentElement?.getAttribute('aria-hidden')).toBe('true');
  });

  it('renders plain-text entries without requiring an icon callback', () => {
    const uniqueUsers = 3;
    const { container } = render(
      <TopEntriesList entries={[{ name: 'TypeScript', total: 7, uniqueUsers }]} />
    );

    expect(screen.getByText('TypeScript')).toBeTruthy();
    expect(screen.getByTitle(`${uniqueUsers.toLocaleString()} users`).textContent).toBe('7');
    expect(container.querySelector('svg')).toBeNull();
  });

  it('pluralizes unique-user tooltip labels', () => {
    render(<TopEntriesList entries={[{ name: 'Model A', total: 1, uniqueUsers: 1 }]} />);

    expect(screen.getByTitle(`${(1).toLocaleString()} user`)).toBeTruthy();
  });
});

// @vitest-environment jsdom

import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import AboutView from '../AboutView';

afterEach(cleanup);

describe('AboutView', () => {
  it('renders the repository link as a Primer button', () => {
    render(<AboutView />);

    const link = screen.getByRole('link', { name: 'View source on GitHub' });
    expect(link.getAttribute('href')).toBe('https://github.com/asizikov-demos/copilot-user-level-statistics-viewer');
    expect(link.getAttribute('target')).toBe('_blank');
    expect(link.getAttribute('rel')).toBe('noopener noreferrer');
    // Primer's class prefix is the only signal that LinkButton (not a plain Link) renders this link.
    expect(link.className).toContain('prc-Button-ButtonBase-');
    expect(link.querySelector('svg[aria-hidden="true"]')).not.toBeNull();
  });

  it('links to the bundled Positron license terms', () => {
    render(<AboutView />);
    const link = screen.getByRole('link', { name: 'Positron license terms' });
    expect(link.getAttribute('href')).toMatch(/\/licenses\/positron\.txt$/);
  });
});

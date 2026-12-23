// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import TableCard from '../TableCard';

afterEach(cleanup);

const precedes = (a: Node, b: Node) => (a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING) !== 0;

describe('TableCard', () => {
  it('associates the section with its heading and renders the supplied slots', () => {
    render(
      <TableCard
        id="client-traffic"
        title="Model traffic by client"
        description={<p>Successful model calls by client.</p>}
        headingAs="h3"
        headerActions={<button type="button">Filter</button>}
        toolbar={<label>Search<input type="search" /></label>}
        footer={<p>Showing 1-3 of 3 clients</p>}
      >
        <table><tbody><tr><td>Editor</td></tr></tbody></table>
      </TableCard>
    );
    const region = screen.getByRole('region', { name: 'Model traffic by client' });
    const heading = screen.getByRole('heading', { level: 3, name: 'Model traffic by client' });

    expect(region.id).toBe('client-traffic');
    expect(region.getAttribute('aria-labelledby')).toBe(heading.id);
    const description = screen.getByText('Successful model calls by client.');
    expect(screen.getByRole('button', { name: 'Filter' })).toBeTruthy();
    expect(screen.getByRole('cell', { name: 'Editor' })).toBeTruthy();
    const toolbar = screen.getByRole('searchbox', { name: 'Search' });
    const table = screen.getByRole('table');
    expect(precedes(description, toolbar)).toBe(true);
    expect(description.closest('header')?.contains(toolbar)).toBe(false);
    expect(precedes(toolbar, table)).toBe(true);
    // <footer> inside a <section> has no contentinfo role, so locate it from its text.
    const footer = screen.getByText('Showing 1-3 of 3 clients').closest('footer');
    expect(footer).not.toBeNull();
    expect(precedes(table, footer!)).toBe(true);
  });

  it('omits the footer when none is provided', () => {
    const { container } = render(
      <TableCard title="Version drift">
        <p>No outdated versions.</p>
      </TableCard>
    );

    expect(screen.getByRole('heading', { level: 3, name: 'Version drift' })).toBeTruthy();
    expect(container.querySelector('footer')).toBeNull();
  });
});

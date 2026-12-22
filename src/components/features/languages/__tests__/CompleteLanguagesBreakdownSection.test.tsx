// @vitest-environment jsdom
import { fireEvent, render, screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import type { LanguageStats } from '../../../../domain/calculators/languageCalculator';
import CompleteLanguagesBreakdownSection from '../sections/CompleteLanguagesBreakdownSection';

function makeLanguage(language: string, overrides: Partial<LanguageStats> = {}): LanguageStats {
  return {
    language,
    totalGenerations: 0,
    totalAcceptances: 0,
    totalEngagements: 0,
    uniqueUsers: 0,
    generationsPerUser: null,
    generationShare: null,
    locAdded: 0,
    locDeleted: 0,
    locSuggestedToAdd: 0,
    locSuggestedToDelete: 0,
    ...overrides,
  };
}

function makeLanguages(): LanguageStats[] {
  return [
    makeLanguage('typescript', { totalGenerations: 600, totalEngagements: 600, uniqueUsers: 150, generationsPerUser: 4, generationShare: 0.6 }),
    makeLanguage('kotlin', { totalGenerations: 400, totalEngagements: 400, uniqueUsers: 50, generationsPerUser: 8, generationShare: 0.4 }),
  ];
}

function renderTable(languages: LanguageStats[]) {
  return render(<CompleteLanguagesBreakdownSection sectionId="breakdown" languages={languages} />);
}

function click(label: string) {
  fireEvent.click(screen.getByRole('button', { name: label }));
}

function rows() {
  return screen.queryAllByRole('row').flatMap(row => {
    const cells = within(row).queryAllByRole('cell');
    return cells.length ? [cells.map(cell => cell.textContent?.trim())] : [];
  });
}

describe('Complete Languages Breakdown view toggle', () => {
  it('defaults to the unchanged Totals columns and switches to contextualized normalized values', () => {
    renderTable(makeLanguages());
    const totalsHeaders = screen.getAllByRole('columnheader').map(header => header.textContent?.trim());
    expect(totalsHeaders).toEqual([
      'Language', 'Total Engagements', 'Generations', 'Acceptances', 'Unique Users',
      'LOC Added', 'LOC Deleted', 'Suggested Add', 'Net LOC Impact', 'Acceptance Rate',
    ]);
    expect(screen.getByRole('button', { name: 'Totals' }).getAttribute('aria-pressed')).toBe('true');
    expect(rows()[0].slice(0, 5)).toEqual(['typescript', '600', '600', '0', '150']);
    click('Normalized');
    expect(screen.getAllByRole('columnheader')).toHaveLength(5);
    expect(rows()).toEqual([
      ['kotlin', '50', '400', '8.0', '40%'],
      ['typescript', '150', '600', '4.0', '60%'],
    ]);
    expect(screen.getByText(/uploaded period/).textContent).toContain('zero-activity entries');
    expect(screen.getByText(/not weekly rates or productivity/)).toBeDefined();
    click('Totals');
    expect(rows()[0][0]).toBe('typescript');
    expect(screen.getAllByRole('columnheader')).toHaveLength(10);
  });

  it('sorts all normalized columns and retains independent sort selections on toggling', () => {
    renderTable(makeLanguages());
    click('Language');
    expect(rows()[0][0]).toBe('kotlin');
    click('Normalized');
    for (const label of ['Observed Language Users', 'Generations', 'Share of Language Generations']) {
      click(label);
      expect(rows()[0][0]).toBe('kotlin');
      click(label);
      expect(rows()[0][0]).toBe('typescript');
    }
    click('Generations / Observed User');
    expect(rows()[0][0]).toBe('typescript');
    click('Generations / Observed User');
    expect(rows()[0][0]).toBe('kotlin');
    click('Language');
    click('Language');
    expect(rows()[0][0]).toBe('typescript');
    click('Totals');
    expect(rows()[0][0]).toBe('kotlin');
    click('Normalized');
    expect(rows()[0][0]).toBe('typescript');
  });

  it('paginates languages without changing shares and resets on sorting and view changes', () => {
    const languages = Array.from({ length: 12 }, (_, index) => makeLanguage(`language-${index}`, {
      totalGenerations: 10, totalEngagements: 10, uniqueUsers: 1, generationsPerUser: 10, generationShare: 1 / 12,
    }));
    renderTable(languages);
    expect(rows()).toHaveLength(10);
    click('Normalized');
    expect(rows()).toHaveLength(10);
    expect(rows().every(row => row[4] === '8.3%')).toBe(true);
    fireEvent.click(screen.getByRole('link', { name: 'Page 2' }));
    expect(rows()).toHaveLength(2);
    expect(rows().every(row => row[4] === '8.3%')).toBe(true);
    click('Language');
    expect(rows()).toHaveLength(10);
    fireEvent.click(screen.getByRole('link', { name: 'Page 2' }));
    expect(rows()).toHaveLength(2);
    click('Totals');
    expect(rows()).toHaveLength(10);
    expect(screen.queryByRole('button', { name: /Show All|Show Less/ })).toBeNull();
  });

  it('displays dashes for unavailable ratios and sorts them last in either direction', () => {
    const languages = [...makeLanguages(), makeLanguage('unavailable')];
    renderTable(languages);
    click('Normalized');
    expect(rows()[2]).toEqual(['unavailable', '0', '0', '-', '-']);
    click('Generations / Observed User');
    expect(rows()[2][0]).toBe('unavailable');
    click('Share of Language Generations');
    expect(rows()[2][0]).toBe('unavailable');
    click('Share of Language Generations');
    expect(rows()[2][0]).toBe('unavailable');
  });

  it('renders real zero averages, zero-total shares, and the empty state', () => {
    const { unmount } = renderTable([makeLanguage('zero', { uniqueUsers: 1, generationsPerUser: 0 })]);
    click('Normalized');
    expect(rows()).toEqual([['zero', '1', '0', '0.0', '-']]);
    unmount();

    renderTable([]);
    click('Normalized');
    expect(rows()).toEqual([]);
    expect(screen.getByRole('heading', { level: 4, name: 'No language data available' })).toBeDefined();
  });
});

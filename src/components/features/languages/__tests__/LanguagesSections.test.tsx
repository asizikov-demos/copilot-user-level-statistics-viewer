// @vitest-environment jsdom

import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import type { ChartOptions, TooltipItem } from 'chart.js';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { LanguageStats } from '../../../../domain/calculators/metricCalculators';
import CompleteLanguagesBreakdownSection from '../sections/CompleteLanguagesBreakdownSection';
import LanguageDailyChartsSection from '../sections/LanguageDailyChartsSection';
import LanguageFeatureImpactSection from '../sections/LanguageFeatureImpactSection';
import LanguageSummarySection from '../sections/LanguageSummarySection';
import NetProductivityImpactSection from '../sections/NetProductivityImpactSection';
import TopLanguageListsSection from '../sections/TopLanguageListsSection';

const captureOptions = vi.hoisted(() => vi.fn());
vi.mock('react-chartjs-2', () => ({
  Bar: ({ options }: { options: ChartOptions<'bar'> }) => {
    captureOptions(options);
    return null;
  },
}));

const languages: LanguageStats[] = [
  {
    language: 'typescript',
    totalGenerations: 20,
    totalAcceptances: 10,
    totalEngagements: 30,
    uniqueUsers: 3,
    generationsPerUser: 20 / 3,
    generationShare: 20 / 30,
    locAdded: 45,
    locDeleted: 5,
    locSuggestedToAdd: 60,
    locSuggestedToDelete: 8,
  },
  {
    language: 'python',
    totalGenerations: 10,
    totalAcceptances: 4,
    totalEngagements: 25,
    uniqueUsers: 5,
    generationsPerUser: 2,
    generationShare: 10 / 30,
    locAdded: 12,
    locDeleted: 20,
    locSuggestedToAdd: 15,
    locSuggestedToDelete: 25,
  },
];

afterEach(cleanup);

// DashboardStatsCard renders value and label as unassociated siblings, so read the value next to its label.
function statValue(label: string): string {
  return screen.getByText(label).previousElementSibling?.textContent ?? '';
}

// TableCard footers have no landmark role inside a section, so query the semantic element.
function footerOf(region: HTMLElement): HTMLElement | null {
  return region.querySelector('footer');
}

describe('Languages feature sections', () => {
  it('renders the summary totals and net LOC impact', () => {
    render(<LanguageSummarySection sectionId="languages-summary" languages={languages} />);

    expect(statValue('LOC Added')).toBe('57');
    expect(statValue('LOC Deleted')).toBe('25');
    expect(statValue('Net LOC Impact')).toBe('32');
  });

  it('renders language feature impact with translated feature headers', () => {
    render(
      <LanguageFeatureImpactSection
        languageFeatureImpactData={{
          features: ['code_completion', 'chat'],
          rows: [
            {
              language: 'typescript',
              total: 50,
              features: {
                code_completion: 35,
                chat: 15,
              },
            },
          ],
        }}
      />
    );

    const region = screen.getByRole('region', { name: 'LOC Impact by Language and Feature' });
    expect(within(region).getByRole('columnheader', { name: /Code Completion/ })).toBeTruthy();
    expect(within(region).getByRole('columnheader', { name: /^chat/ })).toBeTruthy();
    const row = within(region).getByRole('row', { name: /typescript/ });
    expect(within(row).getByRole('cell', { name: 'typescript' })).toBeTruthy();
    expect(within(row).getByRole('cell', { name: '50' })).toBeTruthy();
    expect(footerOf(region)).toBeNull();
  });

  it('omits language feature impact when no rows are available', () => {
    const { container } = render(
      <LanguageFeatureImpactSection
        languageFeatureImpactData={{ features: [], rows: [] }}
      />
    );

    expect(container.childElementCount).toBe(0);
    expect(screen.queryByRole('region')).toBeNull();
  });

  it('hides languages with no activity that day from the daily chart tooltips', () => {
    const chartData = {
      dates: ['2024-01-01'],
      languages: ['typescript', 'python'],
      data: { '2024-01-01': { typescript: 4 } },
      totals: { typescript: 4, python: 0 },
    };
    render(
      <LanguageDailyChartsSection
        sectionId="languages-daily"
        dailyLanguageGenerationsData={chartData}
        dailyLanguageLocData={chartData}
      />
    );

    expect(captureOptions).toHaveBeenCalledTimes(2);
    const item = (value: number) => ({ parsed: { x: 0, y: value } }) as TooltipItem<'bar'>;
    for (const [options] of captureOptions.mock.calls as [ChartOptions<'bar'>][]) {
      const filter = options.plugins?.tooltip?.filter;
      expect(filter?.(item(0), 0, [], { labels: [], datasets: [] })).toBe(false);
      expect(filter?.(item(4), 0, [], { labels: [], datasets: [] })).toBe(true);
    }
  });

  it('keeps top language lists ranked by generations and users', () => {
    render(<TopLanguageListsSection sectionId="languages-top-lists" languages={languages} />);
    const generations = within(screen.getByRole('region', { name: 'Languages by Code Generations' }));
    const users = within(screen.getByRole('region', { name: 'Languages by Number of Users' }));

    expect(screen.getAllByText('50.0%').length).toBeGreaterThan(0);
    expect(screen.getAllByText('40.0%').length).toBeGreaterThan(0);
    expect(screen.getAllByText('10.0').length).toBeGreaterThan(0);
    expect(screen.getAllByText('5.0').length).toBeGreaterThan(0);
    expect(generations.getByText('Ranked by total code generations.')).toBeTruthy();
    expect(users.getByText('Ranked by unique user count.')).toBeTruthy();
    expect(generations.getByText('Showing 1-2 of 2 languages')).toBeTruthy();
    expect(users.getByText('Showing 1-2 of 2 languages')).toBeTruthy();
  });

  it('keeps each ranked list on its own 10-row page and resets after data changes', () => {
    const manyLanguages = Array.from({ length: 12 }, (_, index) => {
      const rank = index + 1;
      return {
        ...languages[0],
        language: `language-${rank}`,
        totalGenerations: rank,
        totalAcceptances: rank / 2,
        totalEngagements: rank * 2,
        uniqueUsers: 13 - rank,
      };
    });

    const { rerender } = render(
      <TopLanguageListsSection sectionId="languages-top-lists" languages={manyLanguages} />
    );
    const generationsCard = screen.getByRole('region', { name: 'Languages by Code Generations' });
    const usersCard = screen.getByRole('region', { name: 'Languages by Number of Users' });

    expect(within(generationsCard).getByText('Showing 1-10 of 12 languages')).toBeTruthy();
    expect(within(usersCard).getByText('Showing 1-10 of 12 languages')).toBeTruthy();
    fireEvent.click(within(generationsCard).getByRole('link', { name: 'Next Page' }));
    fireEvent.click(within(usersCard).getByRole('link', { name: 'Next Page' }));
    expect(within(generationsCard).getByText('language-1')).toBeTruthy();
    expect(within(usersCard).getByText('language-12')).toBeTruthy();
    expect(within(generationsCard).getByText('Showing 11-12 of 12 languages')).toBeTruthy();
    expect(within(usersCard).getByText('Showing 11-12 of 12 languages')).toBeTruthy();

    rerender(
      <TopLanguageListsSection sectionId="languages-top-lists" languages={[...manyLanguages]} />
    );
    expect(within(generationsCard).getByText('Showing 1-10 of 12 languages')).toBeTruthy();
    expect(within(usersCard).getByText('Showing 1-10 of 12 languages')).toBeTruthy();
  });

  it('renders net productivity impact with positive and negative impact styling', () => {
    render(<NetProductivityImpactSection sectionId="languages-net-impact" languages={languages} />);

    const region = screen.getByRole('region', { name: 'Net Productivity Impact by Language' });
    const positive = within(within(region).getByRole('row', { name: /typescript/ })).getByText('40');
    const negative = within(within(region).getByRole('row', { name: /python/ })).getByText('-8');
    // Impact direction is conveyed only by color; data-tone is the sole non-class signal for it.
    expect(positive.getAttribute('data-tone')).toBe('positive');
    expect(negative.getAttribute('data-tone')).toBe('negative');
    expect(within(region).getByText('Showing 1-2 of 2 languages')).toBeTruthy();
    expect(footerOf(region)).not.toBeNull();
  });

  it('renders the complete breakdown empty state only when no languages exist', () => {
    const { unmount } = render(
      <CompleteLanguagesBreakdownSection
        sectionId="languages-complete-breakdown"
        languages={[]}
      />
    );
    const emptyRegion = screen.getByRole('region', { name: 'Complete Languages Breakdown' });
    expect(within(emptyRegion).getByRole('heading', { name: 'No language data available' })).toBeTruthy();
    expect(footerOf(emptyRegion)).toBeNull();
    unmount();

    render(
      <CompleteLanguagesBreakdownSection
        sectionId="languages-complete-breakdown"
        languages={languages}
      />
    );
    const region = screen.getByRole('region', { name: 'Complete Languages Breakdown' });
    expect(within(region).queryByText('No language data available')).toBeNull();
    expect(within(region).getByText('Switch between language totals and normalized per-user metrics.')).toBeTruthy();
    expect(within(region).getByText('Showing 1-2 of 2 languages')).toBeTruthy();
    expect(footerOf(region)).not.toBeNull();

    const header = region.querySelector('header');
    expect(header?.contains(within(region).getByLabelText('Language breakdown view'))).toBe(true);
  });
});

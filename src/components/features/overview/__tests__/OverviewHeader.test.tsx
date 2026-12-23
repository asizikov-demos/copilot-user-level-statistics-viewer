// @vitest-environment jsdom
import { cleanup, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import type {
  OverviewBillingMonth,
  OverviewHeaderModel,
  OverviewWindowDay,
} from '../../../../read-models/overviewHeader';
import OverviewHeader from '../OverviewHeader';

function makeDay(overrides: Partial<OverviewWindowDay> & Pick<OverviewWindowDay, 'date'>): OverviewWindowDay {
  return { activeUsers: 0, aiCreditsUsed: 0, locAdded: 0, locDeleted: 0, isWeekend: false, isPeak: false, ...overrides };
}

function makeBillingMonth(overrides: Partial<OverviewBillingMonth> & Pick<OverviewBillingMonth, 'key' | 'label' | 'shortLabel'>): OverviewBillingMonth {
  return { daysInWindow: 1, avgDailyActiveUsers: 0, aiCreditsUsed: 0, locAdded: 0, locDeleted: 0, ...overrides };
}

function makeModel(overrides: Partial<OverviewHeaderModel> = {}): OverviewHeaderModel {
  return {
    uniqueUsers: 1,
    enterpriseId: null,
    reportStartDay: '',
    reportEndDay: '',
    days: [],
    billingMonths: [],
    peakDay: null,
    typicalWeekdayActiveUsers: null,
    ...overrides,
  };
}

const peakDay = makeDay({ date: '2026-09-01', activeUsers: 700, aiCreditsUsed: 2500, locAdded: 400, locDeleted: 100, isPeak: true });

const model = makeModel({
  uniqueUsers: 1248,
  enterpriseId: '48213',
  reportStartDay: '2026-08-31',
  reportEndDay: '2026-09-01',
  days: [
    makeDay({ date: '2026-08-31', activeUsers: 600, aiCreditsUsed: 1000, locAdded: 1200, locDeleted: 300 }),
    peakDay,
  ],
  billingMonths: [
    makeBillingMonth({ key: '2026-08', label: 'August 2026', shortLabel: 'Aug', avgDailyActiveUsers: 600, aiCreditsUsed: 1000, locAdded: 1200, locDeleted: 300 }),
    makeBillingMonth({ key: '2026-09', label: 'September 2026', shortLabel: 'Sep', avgDailyActiveUsers: 700, aiCreditsUsed: 2500, locAdded: 400, locDeleted: 100 }),
  ],
  peakDay,
  typicalWeekdayActiveUsers: 650,
});

afterEach(cleanup);

function billingMonth(label: string) {
  return screen.getByRole('region', { name: `${label} billing month` });
}

function definitionIn(region: HTMLElement, term: string) {
  return within(region).getByText(term, { selector: 'dt' }).nextElementSibling as HTMLElement;
}

// Equal-width tiles are a responsive layout decision; the grid class is the only signal for it.
function monthGridClass(label: string): string {
  return billingMonth(label).parentElement?.className ?? '';
}

describe('OverviewHeader', () => {
  it('keeps the accessible daily activity list outside the atomic image role', () => {
    render(<OverviewHeader model={model} enterpriseName="acme" />);

    expect(screen.getByRole('img', { name: /Peak of 700/ })).toBeDefined();
    const list = screen.getByRole('list', { name: 'Daily activity' });
    expect(list.tagName).toBe('UL');
    // Visually hidden but exposed to assistive tech; sr-only is the behaviour under test.
    expect(list.classList.contains('sr-only')).toBe(true);
    expect(within(list).getAllByRole('listitem')).toHaveLength(model.days.length);
    expect(list.closest('[role="img"]')).toBeNull();
  });

  it('shows the enterprise identity, window, users, and billing months', () => {
    const { container } = render(<OverviewHeader model={model} enterpriseName="acme" />);

    expect(screen.getByRole('heading', { level: 2, name: 'acme' })).toBeTruthy();
    expect(screen.getByText('Enterprise ID', { exact: false }).textContent).toBe('Enterprise ID 48213');
    expect(screen.getByText('Aug 31 – Sep 1, 2026 (2 days)')).toBeTruthy();
    expect(screen.getByText('1,248')).toBeTruthy();
    expect(screen.getByText('650')).toBeTruthy();
    expect(container.textContent).toContain('650 on a typical weekday');
    expect(screen.getByText('Peak · 700 on Sep 1')).toBeTruthy();
    expect(screen.getByText('Sep billing starts')).toBeTruthy();
    const august = billingMonth('August 2026');
    const september = billingMonth('September 2026');
    expect(within(august).getByRole('heading', { name: /^August 2026/ })).toBeTruthy();
    expect(within(september).getByRole('heading', { name: /^September 2026/ })).toBeTruthy();
    expect(definitionIn(september, 'Est. cost').textContent).toBe('$25.00');
    const augustLines = definitionIn(august, 'Lines changed');
    expect(monthGridClass('August 2026')).not.toContain('md:grid-cols-3');
    expect(augustLines.textContent).toContain('1.5K');
    expect(augustLines.textContent).toContain('+1.2K');
    expect(augustLines.textContent).toContain('−300');
  });

  it('shows zero deleted lines without a minus sign', () => {
    render(
      <OverviewHeader
        model={makeModel({
          days: [makeDay({ date: '2026-09-01' })],
          billingMonths: [makeBillingMonth({ key: '2026-09', label: 'September 2026', shortLabel: 'Sep', locAdded: 12 })],
        })}
        enterpriseName={null}
      />
    );

    expect(definitionIn(billingMonth('September 2026'), 'Lines changed').textContent).toBe('12+12 0');
  });

  it('falls back to the enterprise ID when no name is derived', () => {
    const { container } = render(<OverviewHeader model={model} enterpriseName={null} />);

    expect(screen.getByRole('heading', { level: 2, name: 'Enterprise 48213' })).toBeTruthy();
    expect(container.textContent).not.toContain('Enterprise ID');
  });

  it('uses equal-width tiles for two billing months and a full-width tile for one', () => {
    const { unmount } = render(<OverviewHeader model={model} enterpriseName="acme" />);
    expect(monthGridClass('August 2026')).toContain('md:grid-cols-2');
    unmount();

    const { container } = render(
      <OverviewHeader
        model={makeModel({
          reportStartDay: '2026-09-01',
          reportEndDay: '2026-09-28',
          days: [makeDay({ date: '2026-09-01' }), makeDay({ date: '2026-09-28' })],
          billingMonths: [makeBillingMonth({ key: '2026-09', label: 'September 2026', shortLabel: 'Sep', daysInWindow: 28 })],
        })}
        enterpriseName={null}
      />
    );

    expect(monthGridClass('September 2026')).not.toContain('md:grid-cols-2');
    expect(container.textContent).not.toContain('billing starts');
  });

  it('includes both years when the window crosses a year boundary', () => {
    const crossYear = makeModel({
      reportStartDay: '2025-12-31',
      reportEndDay: '2026-01-01',
      days: [makeDay({ date: '2025-12-31' }), makeDay({ date: '2026-01-01' })],
    });
    render(<OverviewHeader model={crossYear} enterpriseName={null} />);

    expect(screen.getByText('Dec 31, 2025 – Jan 1, 2026 (2 days)')).toBeTruthy();
  });

  it('omits the window strip when the report has no days', () => {
    const empty = makeModel({ uniqueUsers: 0 });
    render(<OverviewHeader model={empty} enterpriseName={null} />);

    expect(screen.getByRole('heading', { level: 2, name: 'Metrics Overview' })).toBeTruthy();
    expect(screen.getByText('No report window')).toBeTruthy();
    expect(screen.queryByRole('img')).toBeNull();
  });
});

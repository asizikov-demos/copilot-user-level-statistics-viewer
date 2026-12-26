import { describe, expect, it } from 'vitest';
import { generateDateRange } from '../../../utils/formatters';
import { computeRepeatUsage } from '../repeatUsageCalculator';

/** Report of 28 days, 2026-11-18 to 2026-12-15, with each user's active days given as 1-based day numbers. */
const START = '2026-11-18';
const END = '2026-12-15';

function usersByDate(activeDays: Record<number, number[]>) {
  const dates = generateDateRange(START, END);
  const result = new Map(dates.map(date => [date, new Set<number>()]));
  for (const [userId, days] of Object.entries(activeDays)) {
    for (const day of days) result.get(dates[day - 1])!.add(Number(userId));
  }
  return result;
}

describe('computeRepeatUsage', () => {
  it('buckets users by days active and separates those first seen in the last seven days', () => {
    const days = (count: number, from = 1) => Array.from({ length: count }, (_, i) => from + i);
    const usage = computeRepeatUsage(usersByDate({
      1: [1], 2: days(2), 3: days(4), 4: days(5), 5: days(9), 6: days(10),
      7: [21], // last day that still leaves a full week to return
      8: [22], // first of the last seven days
      9: [22, 28],
    }), START, END);

    expect(usage).toMatchObject({
      totalUsers: 9,
      repeatUsers: 6,
      earlierUsers: 7,
      earlierRepeatUsers: 5,
      recentStartDay: '2026-12-09',
      daysActive: [
        { label: '1 day', earlierUsers: 2, recentUsers: 1 },
        { label: '2–4 days', earlierUsers: 2, recentUsers: 1 },
        { label: '5–9 days', earlierUsers: 2, recentUsers: 0 },
        { label: '10+ days', earlierUsers: 1, recentUsers: 0 },
      ],
    });
  });

  it('counts each user once per week', () => {
    const usage = computeRepeatUsage(usersByDate({ 1: [1, 2, 7, 8], 2: [7], 3: [28] }), START, END);
    expect(usage.weeklyActiveUsers).toEqual([
      { startDay: '2026-11-18', endDay: '2026-11-24', activeUsers: 2 },
      { startDay: '2026-11-25', endDay: '2026-12-01', activeUsers: 1 },
      { startDay: '2026-12-02', endDay: '2026-12-08', activeUsers: 0 },
      { startDay: '2026-12-09', endDay: '2026-12-15', activeUsers: 1 },
    ]);
  });

  it('aligns full weeks to the report end and drops the leading partial week', () => {
    const usage = computeRepeatUsage(new Map([['2026-12-01', new Set([1])]]), '2026-12-01', '2026-12-09');
    expect(usage.weeklyActiveUsers).toEqual([{ startDay: '2026-12-03', endDay: '2026-12-09', activeUsers: 0 }]);
    expect(usage.totalUsers).toBe(1);
  });

  it('treats everyone as recent when the report is shorter than a week', () => {
    const usage = computeRepeatUsage(new Map([['2026-12-01', new Set([1])]]), '2026-12-01', '2026-12-03');
    expect(usage).toMatchObject({ totalUsers: 1, earlierUsers: 0, recentStartDay: '2026-12-01', weeklyActiveUsers: [] });
  });
});

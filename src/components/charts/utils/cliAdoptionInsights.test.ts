import { describe, it, expect } from 'vitest';
import { computeCliInsights } from './cliAdoptionInsights';
import type { MetricsStats } from '../../../types/metrics';
import type { RepeatUsage } from '../../../domain/calculators/repeatUsageCalculator';
import type { DailyCliAdoptionTrend } from '../../../domain/calculators/metricCalculators';

function makeStats(overrides: Partial<MetricsStats> = {}): MetricsStats {
  return {
    uniqueUsers: 100,
    cliUsers: 0,
    chatUsers: 50,
    agentUsers: 30,
    codingAgentUsers: 0,
    completionOnlyUsers: 20,
    reportStartDay: '2024-01-01',
    reportEndDay: '2024-01-15',
    enterpriseId: null,
    totalRecords: 150,
    topLanguage: { name: 'TypeScript', engagements: 80 },
    topIde: { name: 'VSCode', entries: 60 },
    topModel: { name: 'gpt-4.1', engagements: 90 },
    ...overrides,
  };
}

function makeTrend(days: Array<{ date: string; newUsers: number; returningUsers: number }>): DailyCliAdoptionTrend[] {
  let cumulative = 0;
  const seenIds = new Set<number>();
  return days.map(d => {
    cumulative += d.newUsers;
    for (let i = 0; i < d.newUsers; i++) {
      seenIds.add(seenIds.size + 1);
    }
    return {
      date: d.date,
      newUsers: d.newUsers,
      returningUsers: d.returningUsers,
      totalActiveUsers: d.newUsers + d.returningUsers,
      cumulativeUsers: cumulative,
    };
  });
}

function makeUsage(overrides: Partial<RepeatUsage> = {}): RepeatUsage {
  return {
    totalUsers: 0,
    repeatUsers: 0,
    earlierUsers: 0,
    earlierRepeatUsers: 0,
    recentStartDay: '2024-01-08',
    daysActive: [],
    weeklyActiveUsers: [],
    ...overrides,
  };
}

function makeWeeks(previous: number, latest: number): RepeatUsage['weeklyActiveUsers'] {
  return [
    { startDay: '2024-01-01', endDay: '2024-01-07', activeUsers: previous },
    { startDay: '2024-01-08', endDay: '2024-01-14', activeUsers: latest },
  ];
}

describe('computeCliInsights', () => {
  it('uses App users and App wording rather than CLI users', () => {
    const insights = computeCliInsights(makeStats({ cliUsers: 90 }), [], makeUsage(), {
      client: 'Copilot App', clientUsers: 0,
    });
    expect(insights).toHaveLength(1);
    expect(insights[0].title).toBe('Copilot App Not in Use');
  });

  it('should return "CLI Not in Use" when cliUsers is 0', () => {
    const insights = computeCliInsights(makeStats({ cliUsers: 0 }), [], makeUsage());
    expect(insights).toHaveLength(1);
    expect(insights[0].title).toBe('CLI Not in Use');
    expect(insights[0].variant).toBe('red');
  });

  it('should return "Collecting Data" when trend has fewer than 2 entries', () => {
    const stats = makeStats({ cliUsers: 5 });
    const trend = makeTrend([{ date: '2024-01-15', newUsers: 5, returningUsers: 0 }]);

    const insights = computeCliInsights(stats, trend, makeUsage());
    expect(insights).toHaveLength(1);
    expect(insights[0].title).toBe('Collecting Data');
    expect(insights[0].variant).toBe('blue');
  });

  it('should flag low adoption when under 5%', () => {
    const stats = makeStats({ cliUsers: 3, uniqueUsers: 100 });
    const trend = makeTrend([
      { date: '2024-01-01', newUsers: 1, returningUsers: 0 },
      { date: '2024-01-02', newUsers: 1, returningUsers: 0 },
      { date: '2024-01-03', newUsers: 1, returningUsers: 0 },
    ]);

    const insights = computeCliInsights(stats, trend, makeUsage());
    const lowAdoption = insights.find(i => i.title === 'Low CLI Adoption');
    expect(lowAdoption).toBeDefined();
    expect(lowAdoption!.variant).toBe('orange');
  });

  describe('weekly users', () => {
    const steadyArrivals = makeTrend([
      { date: '2024-01-07', newUsers: 9, returningUsers: 0 },
      { date: '2024-01-08', newUsers: 3, returningUsers: 4 },
      { date: '2024-01-09', newUsers: 3, returningUsers: 5 },
      { date: '2024-01-10', newUsers: 3, returningUsers: 6 },
    ]);

    it.each([
      { previous: 10, latest: 12, title: 'Weekly Users Up', variant: 'green' },
      { previous: 10, latest: 11, title: 'Weekly Users Steady', variant: 'blue' },
      { previous: 10, latest: 8, title: 'Weekly Users Steady', variant: 'blue' },
      { previous: 10, latest: 7, title: 'Weekly Users Down', variant: 'orange' },
    ])('reports $title for $previous then $latest', ({ previous, latest, title, variant }) => {
      const [insight] = computeCliInsights(
        makeStats({ cliUsers: 10 }), steadyArrivals, makeUsage({ weeklyActiveUsers: makeWeeks(previous, latest) })
      );
      expect(insight).toMatchObject({ title, variant });
      expect(insight.message).toContain(`${previous} → ${latest}`);
    });

    it('attributes growth to a one-day jump and reports where daily use ended', () => {
      const trend = makeTrend([
        { date: '2024-01-07', newUsers: 5, returningUsers: 0 },
        { date: '2024-01-08', newUsers: 2, returningUsers: 3 },
        { date: '2024-01-09', newUsers: 20, returningUsers: 4 },
        { date: '2024-01-10', newUsers: 1, returningUsers: 8 },
      ]);
      const [insight] = computeCliInsights(
        makeStats({ cliUsers: 10 }), trend, makeUsage({ weeklyActiveUsers: makeWeeks(5, 27) })
      );
      expect(insight).toMatchObject({ title: 'Weekly Users Up After a One-Day Jump', variant: 'blue' });
      expect(insight.message).toContain('20 of the week’s 23 first-seen users arrived on Jan 9');
      expect(insight.message).toContain('peaked at 24 that week and stood at 9 on Jan 10');
    });
  });

  describe('repeat use', () => {
    const trend = makeTrend([
      { date: '2024-01-01', newUsers: 10, returningUsers: 0 },
      { date: '2024-01-02', newUsers: 0, returningUsers: 10 },
    ]);
    const repeatInsight = (usage: Partial<RepeatUsage>) =>
      computeCliInsights(makeStats({ cliUsers: 10 }), trend, makeUsage(usage)).find(i => i.title.endsWith('Came Back'));

    it.each([
      { earlierRepeatUsers: 5, title: 'Most Users Came Back', variant: 'green' },
      { earlierRepeatUsers: 3, title: 'Some Users Came Back', variant: 'blue' },
      { earlierRepeatUsers: 2, title: 'Few Users Came Back', variant: 'orange' },
    ])('reports $title for $earlierRepeatUsers of 10', ({ earlierRepeatUsers, title, variant }) => {
      expect(repeatInsight({ totalUsers: 10, earlierUsers: 10, earlierRepeatUsers })).toMatchObject({ title, variant });
    });

    it('bases the share on users with a week to return and discloses the rest', () => {
      const message = repeatInsight({ totalUsers: 50, earlierUsers: 10, earlierRepeatUsers: 8 })?.message;
      expect(message).toContain('8 of the 10 people first seen before Jan 8');
      expect(message).toContain('(80%)');
      expect(message).toContain('The 40 first seen since then are left out');
    });

    it('makes no claim when nobody has had a week to return', () => {
      expect(repeatInsight({ totalUsers: 10, repeatUsers: 9 })).toBeUndefined();
    });
  });
});

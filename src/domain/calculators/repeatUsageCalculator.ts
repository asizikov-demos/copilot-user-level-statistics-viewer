import { generateDateRange } from '../../utils/formatters';

const WEEK_DAYS = 7;

const DAYS_ACTIVE_BUCKETS = [
  { label: '1 day', maxDays: 1 },
  { label: '2–4 days', maxDays: 4 },
  { label: '5–9 days', maxDays: 9 },
  { label: '10+ days', maxDays: Infinity },
];

export interface DaysActiveBucket {
  label: string;
  earlierUsers: number;
  recentUsers: number;
}

export interface WeeklyActiveUsers {
  startDay: string;
  endDay: string;
  activeUsers: number;
}

export interface RepeatUsage {
  totalUsers: number;
  /** Users active on at least two days. */
  repeatUsers: number;
  /** Users first seen before `recentStartDay`, who had at least a week left to return. */
  earlierUsers: number;
  earlierRepeatUsers: number;
  /** First of the last seven report days. */
  recentStartDay: string;
  daysActive: DaysActiveBucket[];
  /** Distinct users per full seven-day block, counted back from the report end, oldest first. */
  weeklyActiveUsers: WeeklyActiveUsers[];
}

export function computeRepeatUsage(
  usersByDate: ReadonlyMap<string, ReadonlySet<number>>,
  reportStartDay: string,
  reportEndDay: string
): RepeatUsage {
  const days = generateDateRange(reportStartDay, reportEndDay);
  const recentStartDay = days.at(-WEEK_DAYS) ?? days[0] ?? '';
  const activity = new Map<number, { firstDay: string; daysActive: number }>();

  for (const day of days) {
    for (const userId of usersByDate.get(day) ?? []) {
      const user = activity.get(userId);
      if (user) user.daysActive++;
      else activity.set(userId, { firstDay: day, daysActive: 1 });
    }
  }

  const daysActive = DAYS_ACTIVE_BUCKETS.map(({ label }) => ({ label, earlierUsers: 0, recentUsers: 0 }));
  let repeatUsers = 0;
  let earlierUsers = 0;
  let earlierRepeatUsers = 0;

  for (const user of activity.values()) {
    const bucket = daysActive[DAYS_ACTIVE_BUCKETS.findIndex(({ maxDays }) => user.daysActive <= maxDays)];
    const isRepeat = user.daysActive >= 2;
    if (isRepeat) repeatUsers++;
    if (user.firstDay < recentStartDay) {
      bucket.earlierUsers++;
      earlierUsers++;
      if (isRepeat) earlierRepeatUsers++;
    } else {
      bucket.recentUsers++;
    }
  }

  const weeklyActiveUsers: WeeklyActiveUsers[] = [];
  for (let start = days.length % WEEK_DAYS; start < days.length; start += WEEK_DAYS) {
    const week = days.slice(start, start + WEEK_DAYS);
    const users = new Set(week.flatMap(day => [...(usersByDate.get(day) ?? [])]));
    weeklyActiveUsers.push({ startDay: week[0], endDay: week[WEEK_DAYS - 1], activeUsers: users.size });
  }

  return {
    totalUsers: activity.size,
    repeatUsers,
    earlierUsers,
    earlierRepeatUsers,
    recentStartDay,
    daysActive,
    weeklyActiveUsers,
  };
}

import type { DailyPullRequestCounts } from '../../../../types/metrics';
import { formatShortDate, generateDateRange } from '../../../../utils/formatters';

export interface WeeklyMergeCoverage {
  label: string;
  reportedDays: number;
  /** Null when no day in the week was reported, as opposed to a reported zero. */
  merged: number | null;
  mergedReviewedByCopilot: number | null;
}

/** Groups the report range into Monday-based weeks, clipped to the range at both ends. */
export function bucketMergeCoverageByWeek(
  daily: DailyPullRequestCounts[],
  reportStartDay: string,
  reportEndDay: string,
): WeeklyMergeCoverage[] {
  const byDate = new Map(daily.map(day => [day.date, day]));
  const weeks: string[][] = [];
  for (const date of generateDateRange(reportStartDay, reportEndDay)) {
    const isMonday = new Date(`${date}T00:00:00Z`).getUTCDay() === 1;
    if (weeks.length === 0 || isMonday) weeks.push([]);
    weeks[weeks.length - 1].push(date);
  }

  return weeks.map(dates => {
    const reported = dates.flatMap(date => byDate.get(date) ?? []);
    const first = dates[0];
    const last = dates[dates.length - 1];
    const hasData = reported.length > 0;
    return {
      label: first === last ? formatShortDate(first) : `${formatShortDate(first)} – ${formatShortDate(last)}`,
      reportedDays: reported.length,
      merged: hasData ? reported.reduce((total, day) => total + day.merged, 0) : null,
      mergedReviewedByCopilot: hasData ? reported.reduce((total, day) => total + day.mergedReviewedByCopilot, 0) : null,
    };
  });
}

export function formatCoverage(part: number, total: number): string {
  return total > 0 ? `${Math.round((part / total) * 100)}%` : 'N/A';
}

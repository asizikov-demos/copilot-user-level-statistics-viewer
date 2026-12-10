import type { PullRequestTotals } from '../types/metrics';

export function getPullRequestCount(totals: PullRequestTotals, key: keyof PullRequestTotals): number {
  const value = totals[key];
  return typeof value === 'number' && Number.isFinite(value) && value > 0 ? value : 0;
}

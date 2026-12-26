import type { CopilotAppMetricsSlice } from '../../types/aggregatedMetrics';
import type { CopilotMetrics, MetricsStats } from '../../types/metrics';
import { hasCopilotAppPresence } from '../clientActivityEvidence';
import {
  accumulateClientUsage,
  computeCliAdoptionTrend,
  computeDailyCliSessionData,
  computeDailyCliTokenData,
  createCliUsageAccumulator,
  ensureCliDates,
  type CliUsageAccumulator,
} from '../calculators/cliUsageCalculator';
import { computeRepeatUsage } from '../calculators/repeatUsageCalculator';

export function createCopilotAppAggregationAccumulator(): CliUsageAccumulator {
  return createCliUsageAccumulator();
}

export function accumulateCopilotAppAggregation(
  accumulator: CliUsageAccumulator,
  metric: CopilotMetrics
): void {
  ensureCliDates(accumulator, metric.day);
  accumulateClientUsage(
    accumulator,
    metric.day,
    metric.user_id,
    metric.totals_by_copilot_app ?? undefined
  );
  if (hasCopilotAppPresence(metric)) {
    accumulator.dailySessions.get(metric.day)!.users.add(metric.user_id);
  }
}

export function finalizeCopilotAppAggregation(
  accumulator: CliUsageAccumulator,
  { reportStartDay, reportEndDay }: Pick<MetricsStats, 'reportStartDay' | 'reportEndDay'>
): CopilotAppMetricsSlice {
  return {
    dailyAppSessionData: computeDailyCliSessionData(accumulator),
    dailyAppTokenData: computeDailyCliTokenData(accumulator),
    dailyAppAdoptionTrend: computeCliAdoptionTrend(accumulator),
    appRepeatUsage: computeRepeatUsage(
      new Map(Array.from(accumulator.dailySessions, ([date, { users }]) => [date, users])),
      reportStartDay,
      reportEndDay
    ),
  };
}

import type { CopilotMetrics } from '../../../../types/metrics';
import { makeMetric } from '../../../../__tests__/factories/metrics';
import { makeCliTotals, type CliTotals } from '../../../../__tests__/factories/metricTotals';
import {
  accumulateUserDetail,
  computeSingleUserDetailedMetrics,
  createUserDetailAccumulator,
  type UserDetailAccumulator,
} from '../../userDetailCalculator';
import type { UserDetailedMetrics } from '../../../../types/aggregatedMetrics';

/** CLI totals for one active session unless overridden. */
export function cliTotals(overrides: Partial<CliTotals> = {}): CliTotals {
  return makeCliTotals({ session_count: 1, request_count: 1, prompt_count: 1, ...overrides });
}

export function cliVersion(cli_version: string, sampled_at: string): CliTotals['last_known_cli_version'] {
  return { cli_version, sampled_at };
}

export function accumulateUserDays(metrics: Array<Partial<CopilotMetrics>>): UserDetailAccumulator {
  const accumulator = createUserDetailAccumulator();
  accumulator.reportStartDay = '2024-01-01';
  accumulator.reportEndDay = '2024-01-31';
  metrics.forEach(overrides => accumulateUserDetail(accumulator, makeMetric(overrides)));
  return accumulator;
}

export function userDetails(metrics: Array<Partial<CopilotMetrics>>, userId = 1): UserDetailedMetrics {
  const details = computeSingleUserDetailedMetrics(accumulateUserDays(metrics), userId);
  if (!details) throw new Error(`Expected details for user ${userId}`);
  return details;
}

import type { CopilotMetrics, ReportWindow } from '../../types/metrics';
import {
  accumulateUserDetail,
  createUserDetailAccumulator,
  type UserDetailAccumulator,
} from '../calculators/userDetailCalculator';

export type { UserDetailAccumulator } from '../calculators/userDetailCalculator';

export interface UserDetailAggregationAccumulator {
  detail: UserDetailAccumulator;
}

export function createUserDetailAggregationAccumulator(
): UserDetailAggregationAccumulator {
  return {
    detail: createUserDetailAccumulator(),
  };
}

export function accumulateUserDetailAggregation(
  accumulator: UserDetailAggregationAccumulator,
  metric: CopilotMetrics,
  usedCopilotCloudAgent: boolean
): void {
  accumulateUserDetail(
    accumulator.detail,
    metric,
    usedCopilotCloudAgent
  );
}

export function finalizeUserDetailAggregation(
  accumulator: UserDetailAggregationAccumulator,
  { reportStartDay, reportEndDay }: ReportWindow
): UserDetailAccumulator {
  return { ...accumulator.detail, reportStartDay, reportEndDay };
}

import type {
  AdoptionMetricsSlice,
  OverviewMetricsSlice,
} from '../../types/aggregatedMetrics';
import type { CopilotMetrics, ReportWindow } from '../../types/metrics';
import {
  accumulateWorkingPatterns,
  computeWorkingPatterns,
  createWorkingPatternsAccumulator,
  type WorkingPatternsAccumulator,
} from '../calculators/workingPatternsCalculator';
import {
  accumulateVSCodeAgentUsage,
  computeVSCodeAgentUsage,
  createVSCodeAgentUsageAccumulator,
  type VSCodeAgentUsageAccumulator,
} from '../calculators/vscodeAgentUsageCalculator';
import {
  accumulateCloudAgentAdoption,
  accumulateCodeReviewAdoptionSignal,
  computeDailyCloudAgentAdoptionData,
  computeDailyCodeReviewAdoptionData,
  createAdvancedAdoptionAccumulator,
  type AdvancedAdoptionAccumulator,
} from '../calculators/advancedAdoptionCalculator';
import {
  accumulateChatFeature,
  computeChatRequestsData,
  computeChatUsersData,
  createChatAccumulator,
  type ChatAccumulator,
} from '../calculators/chatCalculator';
import type { CliUsageForDownstreamCalculations } from '../calculators/cliUsageCalculator';
import {
  accumulateEngagement,
  computeAdoptionTrend,
  computeEngagementData,
  createEngagementAccumulator,
  type EngagementAccumulator,
} from '../calculators/engagementCalculator';
import {
  accumulateCliAdoption,
  accumulateCopilotAppAdoption,
  accumulateCodeReviewAdoption,
  accumulateCodingAgentAdoption,
  accumulateFeatureAdoption,
  accumulateVSCodeAgentAdoption,
  computeFeatureAdoptionData,
  createFeatureAdoptionAccumulator,
  type FeatureAdoptionAccumulator,
} from '../calculators/featureAdoptionCalculator';

export interface EngagementAdoptionAggregationAccumulator {
  vscodeAgentUsage: VSCodeAgentUsageAccumulator;
  engagement: EngagementAccumulator;
  chat: ChatAccumulator;
  featureAdoption: FeatureAdoptionAccumulator;
  advancedAdoption: AdvancedAdoptionAccumulator;
  workingPatterns: WorkingPatternsAccumulator;
}

export type EngagementAdoptionAggregationResult = Pick<
  OverviewMetricsSlice,
  | 'engagementData'
  | 'chatUsersData'
  | 'chatRequestsData'
  | 'workingPatterns'
> & Pick<
  AdoptionMetricsSlice,
  | 'vscodeAgentUsage'
  | 'featureAdoptionData'
  | 'dailyAdoptionTrend'
  | 'dailyCloudAgentAdoptionData'
  | 'dailyCodeReviewAdoptionData'
>;

export function createEngagementAdoptionAggregationAccumulator(
): EngagementAdoptionAggregationAccumulator {
  return {
    vscodeAgentUsage: createVSCodeAgentUsageAccumulator(),
    engagement: createEngagementAccumulator(),
    chat: createChatAccumulator(),
    featureAdoption: createFeatureAdoptionAccumulator(),
    advancedAdoption: createAdvancedAdoptionAccumulator(),
    workingPatterns: createWorkingPatternsAccumulator(),
  };
}

export function accumulateEngagementAdoptionAggregation(
  accumulator: EngagementAdoptionAggregationAccumulator,
  metric: CopilotMetrics,
  usedCopilotCloudAgent: boolean
): void {
  const date = metric.day;
  accumulateWorkingPatterns(accumulator.workingPatterns, metric, usedCopilotCloudAgent);
  accumulateVSCodeAgentUsage(accumulator.vscodeAgentUsage, metric);
  const userId = metric.user_id;
  const usedActiveCodeReview = metric.used_copilot_code_review_active ?? false;
  const usedPassiveCodeReview = metric.used_copilot_code_review_passive ?? false;

  accumulateEngagement(accumulator.engagement, date, userId);
  accumulateCliAdoption(accumulator.featureAdoption, userId, metric.used_cli);
  accumulateCopilotAppAdoption(
    accumulator.featureAdoption,
    userId,
    metric.used_copilot_app ?? false
  );
  accumulateVSCodeAgentAdoption(
    accumulator.featureAdoption,
    userId,
    metric.used_vscode_agent === true
  );
  accumulateCodingAgentAdoption(
    accumulator.featureAdoption,
    userId,
    usedCopilotCloudAgent
  );
  accumulateCodeReviewAdoption(
    accumulator.featureAdoption,
    userId,
    usedActiveCodeReview || usedPassiveCodeReview
  );
  accumulateCloudAgentAdoption(
    accumulator.advancedAdoption,
    date,
    userId,
    usedCopilotCloudAgent
  );
  accumulateCodeReviewAdoptionSignal(
    accumulator.advancedAdoption,
    date,
    userId,
    usedActiveCodeReview,
    usedPassiveCodeReview
  );

  for (const feature of metric.totals_by_feature) {
    accumulateFeatureAdoption(
      accumulator.featureAdoption,
      userId,
      feature.feature,
      feature.user_initiated_interaction_count,
      feature.code_generation_activity_count
    );
    accumulateChatFeature(
      accumulator.chat,
      date,
      userId,
      feature.feature,
      feature.user_initiated_interaction_count
    );
  }
}

export function finalizeEngagementAdoptionAggregation(
  accumulator: EngagementAdoptionAggregationAccumulator,
  cliUsage: CliUsageForDownstreamCalculations,
  reportWindow: ReportWindow
): EngagementAdoptionAggregationResult {
  return {
    vscodeAgentUsage: computeVSCodeAgentUsage(accumulator.vscodeAgentUsage),
    workingPatterns: computeWorkingPatterns(accumulator.workingPatterns, reportWindow),
    engagementData: computeEngagementData(accumulator.engagement, cliUsage),
    chatUsersData: computeChatUsersData(accumulator.chat, cliUsage),
    chatRequestsData: computeChatRequestsData(accumulator.chat, cliUsage),
    featureAdoptionData: computeFeatureAdoptionData(accumulator.featureAdoption),
    dailyAdoptionTrend: computeAdoptionTrend(accumulator.engagement, cliUsage),
    dailyCloudAgentAdoptionData: computeDailyCloudAgentAdoptionData(
      accumulator.advancedAdoption
    ),
    dailyCodeReviewAdoptionData: computeDailyCodeReviewAdoptionData(
      accumulator.advancedAdoption
    ),
  };
}

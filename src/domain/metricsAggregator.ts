import type { CopilotMetrics } from '../types/metrics';
import type { AggregatedMetrics } from '../types/aggregatedMetrics';
import {
  accumulateCopilotAppAggregation,
  createCopilotAppAggregationAccumulator,
  finalizeCopilotAppAggregation,
} from './aggregation/copilotAppAggregation';
import { getIDEMetadata } from '../utils/ideMetadata';
import { resolveCopilotCloudAgentUsage } from './copilotCloudAgentUsage';
import { extractEnterpriseNameFromLogin } from './enterpriseName';
import { computeExecutiveSummary } from './calculators/executiveSummaryCalculator';
import { computeClientReach } from './calculators/clientReachCalculator';
import {
  accumulateCoreStatsAggregation,
  createCoreStatsAggregationAccumulator,
  finalizeCoreStatsAggregation,
  getStatsAccumulatorForDimensions,
  type CoreStatsAggregationResult,
} from './aggregation/coreStatsAggregation';
import {
  accumulateUserSummaryAggregation,
  createUserSummaryAggregationAccumulator,
  finalizeUserSummaryAggregation,
  type UserSummaryAggregationResult,
} from './aggregation/userSummaryAggregation';
import {
  accumulateUserDetailAggregation,
  createUserDetailAggregationAccumulator,
  finalizeUserDetailAggregation,
  type UserDetailAccumulator,
} from './aggregation/userDetailAggregation';
import {
  accumulateClientAggregation,
  createClientAggregationAccumulator,
  finalizeClientAggregation,
  type ClientAggregationResult,
} from './aggregation/clientAggregation';
import {
  accumulateCliAggregation,
  createCliAggregationAccumulator,
  finalizeCliAggregation,
  getCliUsageForDownstreamCalculations,
  type CliAggregationResult,
} from './aggregation/cliAggregation';
import {
  accumulateCustomizationsAggregation,
  createCustomizationsAggregationAccumulator,
  finalizeCustomizationsAggregation,
  type CustomizationsAggregationResult,
} from './aggregation/customizationsAggregation';
import {
  accumulateLanguageAggregation,
  createLanguageAggregationAccumulator,
  finalizeLanguageAggregation,
  type LanguageAggregationResult,
} from './aggregation/languageAggregation';
import {
  accumulateModelAggregation,
  createModelAggregationAccumulator,
  finalizeModelAggregation,
  type ModelAggregationResult,
} from './aggregation/modelAggregation';
import {
  accumulateEngagementAdoptionAggregation,
  createEngagementAdoptionAggregationAccumulator,
  finalizeEngagementAdoptionAggregation,
  type EngagementAdoptionAggregationResult,
} from './aggregation/engagementAdoptionAggregation';
import {
  accumulateImpactAggregation,
  createImpactAggregationAccumulator,
  finalizeImpactAggregation,
  type ImpactAggregationResult,
} from './aggregation/impactAggregation';
import {
  accumulateAiAggregation,
  createAiAggregationAccumulator,
  finalizeAiAggregation,
  type AiAggregationResult,
} from './aggregation/aiAggregation';
import {
  accumulateSurfaceProductivityAggregation,
  createSurfaceProductivityAggregationAccumulator,
  finalizeSurfaceProductivityAggregation,
  type SurfaceProductivityAggregationResult,
} from './aggregation/surfaceProductivityAggregation';

interface FinalizedAggregationResults {
  coreStatsAggregation: CoreStatsAggregationResult;
  userSummaryAggregation: UserSummaryAggregationResult;
  engagementAdoptionAggregation: EngagementAdoptionAggregationResult;
  impactAggregation: ImpactAggregationResult;
  languageAggregation: LanguageAggregationResult;
  clientAggregation: ClientAggregationResult;
  modelAggregation: ModelAggregationResult;
  cliAggregation: CliAggregationResult;
  copilotAppAggregation: AggregatedMetrics['copilotApp'];
  customizationsAggregation: CustomizationsAggregationResult;
  aiAggregation: AiAggregationResult;
  surfaceProductivityAggregation: SurfaceProductivityAggregationResult;
}

export function assembleAggregatedMetrics(results: FinalizedAggregationResults): AggregatedMetrics {
  const { userSummaryAggregation: users, engagementAdoptionAggregation: engagement } = results;
  return {
    overview: {
      stats: results.coreStatsAggregation.stats,
      engagementData: engagement.engagementData,
      chatUsersData: engagement.chatUsersData,
      chatRequestsData: engagement.chatRequestsData,
      executiveSummary: computeExecutiveSummary(users.userSummaries, engagement.engagementData),
      clientReachData: computeClientReach(users.userSummaries),
      workingPatterns: engagement.workingPatterns,
    },
    users,
    adoption: {
      vscodeAgentUsage: engagement.vscodeAgentUsage,
      featureAdoptionData: engagement.featureAdoptionData,
      dailyAdoptionTrend: engagement.dailyAdoptionTrend,
      dailyCloudAgentAdoptionData: engagement.dailyCloudAgentAdoptionData,
      dailyCodeReviewAdoptionData: engagement.dailyCodeReviewAdoptionData,
    },
    impact: results.impactAggregation,
    languages: results.languageAggregation,
    clients: results.clientAggregation,
    models: results.modelAggregation,
    cli: results.cliAggregation,
    copilotApp: results.copilotAppAggregation,
    customizations: results.customizationsAggregation,
    ai: results.aiAggregation,
    productivity: results.surfaceProductivityAggregation,
  };
}

function bindIndependentFamily<State, Result>(
  state: State,
  accumulate: (state: State, metric: CopilotMetrics) => void,
  finalize: (state: State) => Result
) {
  return {
    accumulate: (metric: CopilotMetrics) => accumulate(state, metric),
    finalize: () => finalize(state),
  };
}

export function createMetricsAggregationAccumulator() {
  const coreStats = createCoreStatsAggregationAccumulator();
  return {
    coreStats,
    dimensionStats: getStatsAccumulatorForDimensions(coreStats),
    users: createUserSummaryAggregationAccumulator(),
    engagement: createEngagementAdoptionAggregationAccumulator(),
    clients: createClientAggregationAccumulator(),
    cli: createCliAggregationAccumulator(),
    copilotApp: bindIndependentFamily(
      createCopilotAppAggregationAccumulator(),
      accumulateCopilotAppAggregation,
      finalizeCopilotAppAggregation
    ),
    customizations: bindIndependentFamily(
      createCustomizationsAggregationAccumulator(),
      accumulateCustomizationsAggregation,
      finalizeCustomizationsAggregation
    ),
    languages: createLanguageAggregationAccumulator(),
    models: createModelAggregationAccumulator(),
    impact: bindIndependentFamily(
      createImpactAggregationAccumulator(),
      accumulateImpactAggregation,
      finalizeImpactAggregation
    ),
    ai: createAiAggregationAccumulator(),
    productivity: bindIndependentFamily(
      createSurfaceProductivityAggregationAccumulator(),
      accumulateSurfaceProductivityAggregation,
      finalizeSurfaceProductivityAggregation
    ),
    userDetails: createUserDetailAggregationAccumulator(),
    recordCount: 0,
    enterpriseName: null as string | null,
  };
}

export type MetricsAggregationAccumulator = ReturnType<typeof createMetricsAggregationAccumulator>;

export function accumulateMetrics(
  accumulator: MetricsAggregationAccumulator,
  rawMetric: CopilotMetrics
): void {
  accumulator.recordCount++;
  accumulator.enterpriseName ??= extractEnterpriseNameFromLogin(rawMetric.user_login);
  // Normalize the new TablePro aliases before every family consumes them,
  // preserving existing client identities and the uploaded records.
  const hasTableProAlias = rawMetric.totals_by_ide.some(
    total => total.ide !== 'tablepro'
      && getIDEMetadata(total.ide)?.canonicalKey === 'tablepro'
  );
  const metric = hasTableProAlias
    ? {
        ...rawMetric,
        totals_by_ide: rawMetric.totals_by_ide.map(total =>
          getIDEMetadata(total.ide)?.canonicalKey === 'tablepro'
            ? { ...total, ide: 'tablepro' }
            : total
        ),
      }
    : rawMetric;
  const usedCopilotCloudAgent = resolveCopilotCloudAgentUsage(metric);

  accumulateCoreStatsAggregation(accumulator.coreStats, metric, usedCopilotCloudAgent);
  accumulateUserSummaryAggregation(accumulator.users, metric, usedCopilotCloudAgent);
  accumulateUserDetailAggregation(accumulator.userDetails, metric, usedCopilotCloudAgent);
  accumulateAiAggregation(accumulator.ai, metric);
  accumulator.productivity.accumulate(metric);
  accumulateEngagementAdoptionAggregation(accumulator.engagement, metric, usedCopilotCloudAgent);
  accumulator.impact.accumulate(metric);
  accumulateClientAggregation(accumulator.clients, accumulator.dimensionStats, metric);
  accumulateCliAggregation(accumulator.cli, metric);
  accumulator.copilotApp.accumulate(metric);
  accumulator.customizations.accumulate(metric);
  accumulateLanguageAggregation(accumulator.languages, accumulator.dimensionStats, metric);
  accumulateModelAggregation(accumulator.models, accumulator.dimensionStats, metric);
}

export function finalizeMetricsAggregation(
  accumulator: MetricsAggregationAccumulator
): {
  aggregated: AggregatedMetrics;
  userDetailAccumulator: UserDetailAccumulator;
  recordCount: number;
  enterpriseName: string | null;
} {
  const coreStatsAggregation = finalizeCoreStatsAggregation(accumulator.coreStats);
  const { stats } = coreStatsAggregation;
  const userSummaryAggregation = finalizeUserSummaryAggregation(accumulator.users);
  const userDetailAccumulator = finalizeUserDetailAggregation(accumulator.userDetails, stats);

  return {
    aggregated: assembleAggregatedMetrics({
      coreStatsAggregation,
      userSummaryAggregation,
      languageAggregation: finalizeLanguageAggregation(accumulator.languages),
      modelAggregation: finalizeModelAggregation(accumulator.models, stats),
      clientAggregation: finalizeClientAggregation(accumulator.clients, stats),
      cliAggregation: finalizeCliAggregation(accumulator.cli),
      customizationsAggregation: accumulator.customizations.finalize(),
      engagementAdoptionAggregation: finalizeEngagementAdoptionAggregation(
        accumulator.engagement,
        getCliUsageForDownstreamCalculations(accumulator.cli),
        stats
      ),
      impactAggregation: accumulator.impact.finalize(),
      aiAggregation: finalizeAiAggregation(accumulator.ai, userSummaryAggregation.userSummaries),
      surfaceProductivityAggregation: accumulator.productivity.finalize(),
      copilotAppAggregation: accumulator.copilotApp.finalize(),
    }),
    userDetailAccumulator,
    recordCount: accumulator.recordCount,
    enterpriseName: accumulator.enterpriseName,
  };
}

export function aggregateMetrics(
  metrics: CopilotMetrics[]
): { aggregated: AggregatedMetrics; userDetailAccumulator: UserDetailAccumulator } {
  const accumulator = createMetricsAggregationAccumulator();
  for (const metric of metrics) accumulateMetrics(accumulator, metric);
  const { aggregated, userDetailAccumulator } = finalizeMetricsAggregation(accumulator);
  return { aggregated, userDetailAccumulator };
}

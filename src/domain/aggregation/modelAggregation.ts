import type { ModelsMetricsSlice } from '../../types/aggregatedMetrics';
import type { CopilotMetrics, ModelSelectionRequests, ReportWindow } from '../../types/metrics';
import { generateDateRange } from '../../utils/formatters';
import { computeAdoptionTrendFromUserSets } from '../calculators/adoptionTrendHelpers';
import { getModelCategory, isUnknownModelName, MODEL_CATEGORY_ORDER } from '../modelConfig';
import { getCanonicalUserInitiatedInteractionCount } from '../assumedInteractions';
import {
  accumulateModelBreakdown,
  computeModelBreakdownData,
  createModelBreakdownAccumulator,
  type ModelBreakdownAccumulator,
} from '../calculators/modelBreakdownCalculator';
import {
  accumulateLocalByok,
  computeLocalByokUsageData,
  createLocalByokAccumulator,
  type LocalByokAccumulator,
} from '../calculators/localByokCalculator';
import {
  accumulateModelFeature,
  computeDailyModelUsageData,
  createModelUsageAccumulator,
  type ModelUsageAccumulator,
} from '../calculators/modelUsageCalculator';
import {
  accumulateModelEngagement,
  type StatsAccumulator,
} from '../calculators/statsCalculator';

export interface ModelAggregationAccumulator {
  usage: ModelUsageAccumulator;
  breakdown: ModelBreakdownAccumulator;
  localByok: LocalByokAccumulator;
  selectionModeRequests: ModelSelectionRequests;
  fusionUsersByDate: Map<string, Set<number>>;
}

export type ModelAggregationResult = ModelsMetricsSlice;

export function createModelAggregationAccumulator(): ModelAggregationAccumulator {
  return {
    usage: createModelUsageAccumulator(),
    breakdown: createModelBreakdownAccumulator(),
    localByok: createLocalByokAccumulator(),
    fusionUsersByDate: new Map(),
    selectionModeRequests: {
      recordCount: 0,
      reportedRecords: 0,
      excludedRequestCount: 0,
      modes: (['user_selected', 'auto', 'product_selected'] as const).map(mode => ({
        mode,
        categories: [...MODEL_CATEGORY_ORDER, 'Code Review Model' as const]
          .map(category => ({ category, requestCount: 0 })),
      })),
      fusionTiers: (['fusion_standard', 'fusion_high', 'fusion_max'] as const)
        .map(tier => ({ tier, models: [] })),
    },
  };
}

export function accumulateModelAggregation(
  accumulator: ModelAggregationAccumulator,
  statsAccumulator: StatsAccumulator,
  metric: CopilotMetrics
): void {
  accumulateLocalByok(accumulator.localByok, metric);
  const selectionRequests = accumulator.selectionModeRequests;
  let usedFusion = false;
  selectionRequests.recordCount++;
  if (metric.totals_by_client != null) {
    selectionRequests.reportedRecords++;
    for (const client of metric.totals_by_client) {
      for (const row of client.totals_by_model) {
        const fusionTier = selectionRequests.fusionTiers.find(entry => entry.tier === row.model_selection_mode);
        if (fusionTier) {
          if (row.request_count > 0) usedFusion = true;
          const model = fusionTier.models.find(entry => entry.model === row.model);
          if (model) model.requestCount += row.request_count;
          else fusionTier.models.push({ model: row.model, requestCount: row.request_count });
          continue;
        }
        const mode = selectionRequests.modes.find(entry => entry.mode === row.model_selection_mode);
        if (!mode) {
          selectionRequests.excludedRequestCount += row.request_count;
          continue;
        }
        const category = client.client === 'code_review' && isUnknownModelName(row.model)
          ? 'Code Review Model'
          : getModelCategory(row.model) ?? 'Uncategorized';
        for (const entry of mode.categories) {
          if (entry.category === category) entry.requestCount += row.request_count;
        }
      }
    }
  }
  if (usedFusion) {
    const users = accumulator.fusionUsersByDate.get(metric.day) ?? new Set<number>();
    users.add(metric.user_id);
    accumulator.fusionUsersByDate.set(metric.day, users);
  }
  for (const modelFeature of metric.totals_by_model_feature) {
    const engagements =
      modelFeature.code_generation_activity_count
      + modelFeature.code_acceptance_activity_count;
    accumulateModelEngagement(
      statsAccumulator,
      modelFeature.model,
      engagements
    );
    accumulateModelFeature(
      accumulator.usage,
      metric.day,
      modelFeature.model,
      getCanonicalUserInitiatedInteractionCount(modelFeature)
    );
    accumulateModelBreakdown(
      accumulator.breakdown,
      metric.day,
      metric.user_id,
      modelFeature
    );
  }
}

export function finalizeModelAggregation(
  accumulator: ModelAggregationAccumulator,
  { reportStartDay, reportEndDay }: ReportWindow
): ModelAggregationResult {
  for (const { models } of accumulator.selectionModeRequests.fusionTiers) {
    models.sort((a, b) => b.requestCount - a.requestCount || a.model.localeCompare(b.model));
  }
  return {
    modelUsageData: computeDailyModelUsageData(accumulator.usage),
    modelBreakdownData: {
      ...computeModelBreakdownData(accumulator.breakdown),
      fusionAdoptionTrend: computeAdoptionTrendFromUserSets(
        generateDateRange(reportStartDay, reportEndDay).map(date => ({
          date,
          users: accumulator.fusionUsersByDate.get(date) ?? new Set<number>(),
        }))
      ),
    },
    localByokUsage: computeLocalByokUsageData(accumulator.localByok),
    selectionModeRequests: accumulator.selectionModeRequests,
  };
}

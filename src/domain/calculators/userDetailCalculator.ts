import type { CopilotMetrics, DailyPullRequestCounts, ReportWindow } from '../../types/metrics';
import type { UserDetailedMetrics } from '../../types/aggregatedMetrics';
import { computeUserPresentationSummary } from './userPresentationCalculator';
import { computeAgentActivity } from './agentActivityCalculator';
import { computeActivityCalendar } from './activityCalendarCalculator';
import { computeUserReportingQuality } from './reportingQualityCalculator';
import {
  accumulatePullRequests,
  computePullRequestSummary,
  createPullRequestAccumulator,
} from './pullRequestCalculator';
import { accumulateClientTraffic, computeClientTraffic, createClientTrafficAccumulator } from './clientTrafficCalculator';
import {
  accumulateThirdPartyAgentActivity,
  computeThirdPartyAgentActivity,
  createThirdPartyAgentActivityAccumulator,
  type ThirdPartyAgentActivityAccumulator,
} from './thirdPartyAgentActivityCalculator';
import {
  accumulateCliCustomizations,
  computeCliCustomizations,
  computeDailyCliCustomizations,
  createCliCustomizationAccumulator,
} from './cliCustomizationCalculator';
import {
  accumulateVSCodeAgentUsage,
  computeVSCodeAgentUsage,
  createVSCodeAgentUsageAccumulator,
} from './vscodeAgentUsageCalculator';
import {
  createImpactAccumulator,
  ensureImpactDates,
  accumulateFeatureImpactRecord,
  computeAgentImpactData,
  computeAskModeImpactData,
  computeCodeCompletionImpactData,
  computeCopilotAppImpactData,
  computeCliImpactData,
  computeJoinedImpactData,
} from './impactCalculator';
import {
  createModelUsageAccumulator,
  accumulateModelFeature,
  computeDailyModelUsageData,
} from './modelUsageCalculator';
import {
  getCanonicalUserInitiatedInteractionCount,
  withAssumedUserInitiatedInteractionCount,
} from '../assumedInteractions';
import {
  accumulateActivityMetrics,
  accumulateInteractionMetrics,
  projectIdeMetrics,
  snapshotUserDay,
  type ActivityMetricTotals,
  type InteractionMetricTotals,
  type UserDaySnapshot,
} from './userDaySnapshot';

interface PluginVersionEntry {
  plugin: string;
  plugin_version: string;
  sampled_at: string;
}

interface CliVersionEntry {
  cli_version: string;
  sampled_at: string;
}

interface UserAccState {
  thirdPartyAgents: ThirdPartyAgentActivityAccumulator;
  totalModelRequests: number;
  totalAiCreditsUsed: number;
  pluginVersionMap: Map<string, PluginVersionEntry>;
  cliVersionMap: Map<string, CliVersionEntry>;
  days: UserDaySnapshot[];
}

export interface UserDetailAccumulator extends ReportWindow {
  users: Map<number, UserAccState>;
}

export function createUserDetailAccumulator(): UserDetailAccumulator {
  return {
    users: new Map(),
    reportStartDay: '',
    reportEndDay: '',
  };
}

function getOrCreateUserState(accumulator: UserDetailAccumulator, userId: number): UserAccState {
  let state = accumulator.users.get(userId);
  if (!state) {
    state = {
      thirdPartyAgents: createThirdPartyAgentActivityAccumulator(),
      totalModelRequests: 0,
      totalAiCreditsUsed: 0,
      pluginVersionMap: new Map(),
      cliVersionMap: new Map(),
      days: [],
    };
    accumulator.users.set(userId, state);
  }
  return state;
}

/**
 * Upserts an aggregate entry into a keyed map.
 * If the key exists, calls `accumulate` to merge `entry` into the existing record.
 * If not, inserts a shallow copy of `entry` as a new record.
 */
function upsertAggMapEntry<T extends object>(
  map: Map<string, T>,
  key: string,
  entry: T,
  accumulate: (existing: T, incoming: T) => void
): void {
  const existing = map.get(key);
  if (existing) {
    accumulate(existing, entry);
  } else {
    map.set(key, { ...entry } as T);
  }
}

export function accumulateUserDetail(
  accumulator: UserDetailAccumulator,
  metric: CopilotMetrics,
  usedCopilotCloudAgent =
    metric.used_copilot_coding_agent ?? false
): void {
  const userId = metric.user_id;
  const state = getOrCreateUserState(accumulator, userId);
  accumulateThirdPartyAgentActivity(state.thirdPartyAgents, metric);
  const day = snapshotUserDay(metric, usedCopilotCloudAgent);

  for (const mf of day.totals_by_model_feature) {
    state.totalModelRequests += getCanonicalUserInitiatedInteractionCount(mf);
  }
  state.totalAiCreditsUsed += metric.ai_credits_used;

  for (const ide of metric.totals_by_ide) {
    if (ide.last_known_plugin_version) {
      const pv = ide.last_known_plugin_version;
      const key = `${pv.plugin}-${pv.plugin_version}`;
      const existing = state.pluginVersionMap.get(key);
      if (!existing || new Date(pv.sampled_at).getTime() > new Date(existing.sampled_at).getTime()) {
        state.pluginVersionMap.set(key, { ...pv });
      }
    }
  }

  if (metric.totals_by_cli?.last_known_cli_version) {
    const cv = metric.totals_by_cli.last_known_cli_version;
    const key = cv.cli_version;
    const existing = state.cliVersionMap.get(key);
    if (!existing || new Date(cv.sampled_at).getTime() > new Date(existing.sampled_at).getTime()) {
      state.cliVersionMap.set(key, { ...cv });
    }
  }

  state.days.push(day);
}

export function computeUserDetailedMetrics(
  accumulator: UserDetailAccumulator
): Map<number, UserDetailedMetrics> {
  const result = new Map<number, UserDetailedMetrics>();

  for (const [userId] of accumulator.users) {
    const details = computeSingleUserDetailedMetrics(accumulator, userId);
    if (details) {
      result.set(userId, details);
    }
  }

  return result;
}

export function computeSingleUserDetailedMetrics(
  accumulator: UserDetailAccumulator,
  userId: number
): UserDetailedMetrics | null {
  const state = accumulator.users.get(userId);
  if (!state) return null;

  const pluginVersions = Array.from(state.pluginVersionMap.values()).sort(
    (a, b) => new Date(b.sampled_at).getTime() - new Date(a.sampled_at).getTime()
  );

  const cliVersions = Array.from(state.cliVersionMap.values()).sort(
    (a, b) => new Date(b.sampled_at).getTime() - new Date(a.sampled_at).getTime()
  );

  const impactAccumulator = createImpactAccumulator();
  const modelUsageAccumulator = createModelUsageAccumulator();
  const vscodeAgentUsageAccumulator = createVSCodeAgentUsageAccumulator();
  const clientTrafficAccumulator = createClientTrafficAccumulator();
  const pullRequestAccumulator = createPullRequestAccumulator();
  const dailyPullRequests = new Map<string, DailyPullRequestCounts>();
  const featureMap = new Map<string, InteractionMetricTotals & { feature: string }>();
  const ideMap = new Map<string, InteractionMetricTotals & { ide: string }>();
  const langFeatureMap = new Map<string, ActivityMetricTotals & { language: string; feature: string }>();
  const modelFeatureMap = new Map<string, InteractionMetricTotals & { model: string; feature: string }>();

  const cliCustomizations = createCliCustomizationAccumulator();
  const days = state.days.map(day => {
    const observations = { day: day.day, ...day.cliCustomizations };
    accumulateCliCustomizations(cliCustomizations, observations);
    return { ...day, cliCustomizations: computeDailyCliCustomizations(observations) };
  });

  for (const day of days) {
    for (const feature of day.totals_by_feature) {
      upsertAggMapEntry(featureMap, feature.feature, withAssumedUserInitiatedInteractionCount(feature), accumulateInteractionMetrics);
    }
    for (const ide of day.totals_by_ide) {
      upsertAggMapEntry(ideMap, ide.ide, projectIdeMetrics(ide), accumulateInteractionMetrics);
    }
    for (const language of day.totals_by_language_feature) {
      upsertAggMapEntry(langFeatureMap, `${language.language}-${language.feature}`, language, accumulateActivityMetrics);
    }
    for (const model of day.totals_by_model_feature) {
      upsertAggMapEntry(modelFeatureMap, `${model.model}-${model.feature}`, withAssumedUserInitiatedInteractionCount(model), accumulateInteractionMetrics);
    }
    accumulateClientTraffic(clientTrafficAccumulator, { ...day, user_id: userId });
    accumulateVSCodeAgentUsage(vscodeAgentUsageAccumulator, { ...day, user_id: userId });
    accumulatePullRequests(
      pullRequestAccumulator,
      { day: day.day, user_id: userId, pull_requests: day.pull_requests },
      dailyPullRequests,
    );
    ensureImpactDates(impactAccumulator, day.day);
    accumulateFeatureImpactRecord(impactAccumulator, day.day, userId, day);

    for (const mf of day.totals_by_model_feature) {
      accumulateModelFeature(
        modelUsageAccumulator,
        day.day,
        mf.model,
        getCanonicalUserInitiatedInteractionCount(mf)
      );
    }
  }

  const details = {
    activityCalendar: computeActivityCalendar(days),
    reportingQuality: computeUserReportingQuality(days),
    pullRequestSummary: computePullRequestSummary(pullRequestAccumulator),
    dailyPullRequests: [...dailyPullRequests.values()],
    clientTraffic: computeClientTraffic(clientTrafficAccumulator),
    totalModelRequests: state.totalModelRequests,
    agentActivity: computeAgentActivity(days),
    thirdPartyAgentActivity: computeThirdPartyAgentActivity(state.thirdPartyAgents),
    cliCustomizations: computeCliCustomizations(cliCustomizations),
    vscodeAgentUsage: computeVSCodeAgentUsage(vscodeAgentUsageAccumulator),
    total_ai_credits_used: state.totalAiCreditsUsed,
    featureAggregates: Array.from(featureMap.values()),
    ideAggregates: Array.from(ideMap.values()),
    languageFeatureAggregates: Array.from(langFeatureMap.values()),
    modelFeatureAggregates: Array.from(modelFeatureMap.values()),
    pluginVersions,
    cliVersions,
    dailyCombinedImpact: computeJoinedImpactData(impactAccumulator),
    dailyModelUsage: computeDailyModelUsageData(modelUsageAccumulator),
    dailyAgentImpact: computeAgentImpactData(impactAccumulator),
    dailyAskModeImpact: computeAskModeImpactData(impactAccumulator),
    dailyCompletionImpact: computeCodeCompletionImpactData(impactAccumulator),
    dailyCopilotAppImpact: computeCopilotAppImpactData(impactAccumulator),
    dailyCliImpact: computeCliImpactData(impactAccumulator),
    days,
    reportStartDay: accumulator.reportStartDay,
    reportEndDay: accumulator.reportEndDay,
  };
  return { ...details, presentationSummary: computeUserPresentationSummary(details) };
}

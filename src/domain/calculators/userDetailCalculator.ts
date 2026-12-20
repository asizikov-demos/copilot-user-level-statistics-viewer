import type { CopilotMetrics, DailyPullRequestCounts, ReportWindow, UserDayData } from '../../types/metrics';
import type { UserDetailedMetrics } from '../../types/aggregatedMetrics';
import type { CliCustomizationFields } from '../../types/cliCustomizations';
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
  snapshotCliCustomizations,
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
  distributeAssumedInteractionsByGeneration,
  getCanonicalUserInitiatedInteractionCount,
  sumAssumedUserInitiatedInteractions,
  withAssumedUserInitiatedInteractionCount,
} from '../assumedInteractions';

interface FeatureAgg {
  feature: string;
  user_initiated_interaction_count: number;
  assumed_user_initiated_interaction_count: number;
  code_generation_activity_count: number;
  code_acceptance_activity_count: number;
  loc_added_sum: number;
  loc_deleted_sum: number;
  loc_suggested_to_add_sum: number;
  loc_suggested_to_delete_sum: number;
}

interface IDEAgg {
  ide: string;
  user_initiated_interaction_count: number;
  assumed_user_initiated_interaction_count: number;
  code_generation_activity_count: number;
  code_acceptance_activity_count: number;
  loc_added_sum: number;
  loc_deleted_sum: number;
  loc_suggested_to_add_sum: number;
  loc_suggested_to_delete_sum: number;
}

interface LangFeatureAgg {
  language: string;
  feature: string;
  code_generation_activity_count: number;
  code_acceptance_activity_count: number;
  loc_added_sum: number;
  loc_deleted_sum: number;
  loc_suggested_to_add_sum: number;
  loc_suggested_to_delete_sum: number;
}

interface ModelFeatureAgg {
  model: string;
  feature: string;
  user_initiated_interaction_count: number;
  assumed_user_initiated_interaction_count: number;
  code_generation_activity_count: number;
  code_acceptance_activity_count: number;
  loc_added_sum: number;
  loc_deleted_sum: number;
  loc_suggested_to_add_sum: number;
  loc_suggested_to_delete_sum: number;
}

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
  days: (Omit<UserDayData, 'cliCustomizations'> & { cliCustomizations: CliCustomizationFields })[];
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

// Shared metric accumulation helpers

/** Fields shared by all four aggregate types: code-generation, acceptance, and LOC. */
interface AggMetricTotals {
  code_generation_activity_count: number;
  code_acceptance_activity_count: number;
  loc_added_sum: number;
  loc_deleted_sum: number;
  loc_suggested_to_add_sum: number;
  loc_suggested_to_delete_sum: number;
}

/** Extends AggMetricTotals with user-initiated interaction count (used by Feature, IDE, ModelFeature). */
interface InteractionAggMetricTotals extends AggMetricTotals {
  user_initiated_interaction_count: number;
  assumed_user_initiated_interaction_count: number;
}

/** Accumulates the 6 shared code-gen/acceptance/LOC fields in-place on `existing`. */
function accumulateAggMetricTotals(existing: AggMetricTotals, incoming: AggMetricTotals): void {
  existing.code_generation_activity_count += incoming.code_generation_activity_count;
  existing.code_acceptance_activity_count += incoming.code_acceptance_activity_count;
  existing.loc_added_sum += incoming.loc_added_sum;
  existing.loc_deleted_sum += incoming.loc_deleted_sum;
  existing.loc_suggested_to_add_sum += incoming.loc_suggested_to_add_sum;
  existing.loc_suggested_to_delete_sum += incoming.loc_suggested_to_delete_sum;
}

/** Accumulates user-interaction count plus the 6 shared code-gen/acceptance/LOC fields in-place on `existing`. */
function accumulateInteractionAggMetricTotals(
  existing: InteractionAggMetricTotals,
  incoming: InteractionAggMetricTotals
): void {
  existing.user_initiated_interaction_count += incoming.user_initiated_interaction_count;
  existing.assumed_user_initiated_interaction_count += incoming.assumed_user_initiated_interaction_count;
  accumulateAggMetricTotals(existing, incoming);
}

function coalesceTableProDayRows(
  rows: (UserDayData['totals_by_ide'][number] & InteractionAggMetricTotals)[]
): UserDayData['totals_by_ide'] {
  const result: typeof rows = [];
  let tablePro: typeof rows[number] | undefined;
  for (const row of rows) {
    if (row.ide !== 'tablepro' || !tablePro) {
      result.push(row);
      if (row.ide === 'tablepro') tablePro = row;
      continue;
    }

    accumulateInteractionAggMetricTotals(tablePro, row);
    const incoming = row.last_known_plugin_version;
    const existing = tablePro.last_known_plugin_version;
    if (incoming && (!existing || Date.parse(incoming.sampled_at) > Date.parse(existing.sampled_at))) {
      tablePro.last_known_plugin_version = incoming;
    }
  }
  return result;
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
  const featureTotals = metric.totals_by_feature.map(withAssumedUserInitiatedInteractionCount);
  const modelFeatureTotals = metric.totals_by_model_feature.map(withAssumedUserInitiatedInteractionCount);
  const ideTotals = coalesceTableProDayRows(metric.totals_by_ide.map(ide => ({
    ...ide,
    assumed_user_initiated_interaction_count: 0,
  })));
  const assumptionEligibleIdeEntries = ideTotals
    .map((ide, index) => ({ ide, index }))
    .filter(({ ide }) => ide.ide !== 'copilot_app');
  const eligibleIdeAssumedInteractionCounts = distributeAssumedInteractionsByGeneration(
    assumptionEligibleIdeEntries.map(({ ide }) => ide),
    sumAssumedUserInitiatedInteractions(featureTotals),
  );
  const ideAssumedInteractionCounts = ideTotals.map(() => 0);
  assumptionEligibleIdeEntries.forEach(({ index }, eligibleIndex) => {
    ideAssumedInteractionCounts[index] =
      eligibleIdeAssumedInteractionCounts[eligibleIndex] ?? 0;
  });

  for (const mf of modelFeatureTotals) {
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

  state.days.push({
    ...('client_telemetry_present' in metric ? { client_telemetry_present: metric.client_telemetry_present } : {}),
    ...('usage_metrics_requirements' in metric ? {
      usage_metrics_requirements: metric.usage_metrics_requirements == null
        ? metric.usage_metrics_requirements
        : {
            met: [...metric.usage_metrics_requirements.met],
            unmet: [...metric.usage_metrics_requirements.unmet],
            unknown: [...metric.usage_metrics_requirements.unknown],
          },
    } : {}),
    ...('pull_requests' in metric ? {
      pull_requests: metric.pull_requests == null ? metric.pull_requests : { ...metric.pull_requests },
    } : {}),
    totals_by_client: metric.totals_by_client?.map(client => ({
      ...client,
      token_usage: { ...client.token_usage },
      totals_by_model: client.totals_by_model.map(model => ({
        ...model,
        token_usage: { ...model.token_usage },
      })),
    })) ?? metric.totals_by_client,
    day: metric.day,
    cliCustomizations: snapshotCliCustomizations(metric),
    used_vscode_agent: metric.used_vscode_agent,
    totals_by_vscode_agent: metric.totals_by_vscode_agent == null
      ? metric.totals_by_vscode_agent
      : { ...metric.totals_by_vscode_agent },
    user_initiated_interaction_count: metric.user_initiated_interaction_count,
    code_generation_activity_count: metric.code_generation_activity_count,
    code_acceptance_activity_count: metric.code_acceptance_activity_count,
    loc_added_sum: metric.loc_added_sum,
    loc_deleted_sum: metric.loc_deleted_sum,
    loc_suggested_to_add_sum: metric.loc_suggested_to_add_sum,
    loc_suggested_to_delete_sum: metric.loc_suggested_to_delete_sum,
    ai_credits_used: metric.ai_credits_used,
    used_copilot_app: metric.used_copilot_app ?? false,
    used_copilot_coding_agent: usedCopilotCloudAgent,
    used_copilot_code_review_active: metric.used_copilot_code_review_active ?? false,
    used_copilot_code_review_passive: metric.used_copilot_code_review_passive ?? false,
    used_local_byok: metric.used_local_byok,
    totals_by_feature: featureTotals.map((f) => ({ ...f })),
    totals_by_ide: ideTotals.map((ide, index) => ({
      ide: ide.ide,
      user_initiated_interaction_count: ide.user_initiated_interaction_count,
      assumed_user_initiated_interaction_count: ideAssumedInteractionCounts[index] ?? 0,
      code_generation_activity_count: ide.code_generation_activity_count,
      code_acceptance_activity_count: ide.code_acceptance_activity_count,
      loc_added_sum: ide.loc_added_sum,
      loc_deleted_sum: ide.loc_deleted_sum,
      loc_suggested_to_add_sum: ide.loc_suggested_to_add_sum,
      loc_suggested_to_delete_sum: ide.loc_suggested_to_delete_sum,
      last_known_plugin_version: ide.last_known_plugin_version
        ? { ...ide.last_known_plugin_version }
        : undefined,
    })),
    totals_by_language_feature: metric.totals_by_language_feature.map((lf) => ({ ...lf })),
    totals_by_language_model: metric.totals_by_language_model.map((lm) => ({ ...lm })),
    totals_by_model_feature: modelFeatureTotals.map((mf) => ({ ...mf })),
    totals_by_copilot_app: metric.totals_by_copilot_app == null
      ? metric.totals_by_copilot_app
      : {
        ...metric.totals_by_copilot_app,
        session_count: metric.totals_by_copilot_app.session_count,
        request_count: metric.totals_by_copilot_app.request_count,
        prompt_count: metric.totals_by_copilot_app.prompt_count,
        token_usage: { ...metric.totals_by_copilot_app.token_usage },
        ...(metric.totals_by_copilot_app.last_known_app_version == null
          ? {}
          : { last_known_app_version: { ...metric.totals_by_copilot_app.last_known_app_version } }),
      },
    totals_by_cli: metric.totals_by_cli ? {
      session_count: metric.totals_by_cli.session_count,
      request_count: metric.totals_by_cli.request_count,
      prompt_count: metric.totals_by_cli.prompt_count,
      token_usage: { ...metric.totals_by_cli.token_usage },
      last_known_cli_version: metric.totals_by_cli.last_known_cli_version
        ? { ...metric.totals_by_cli.last_known_cli_version }
        : undefined,
    } : undefined,
  });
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
  const featureMap = new Map<string, FeatureAgg>();
  const ideMap = new Map<string, IDEAgg>();
  const langFeatureMap = new Map<string, LangFeatureAgg>();
  const modelFeatureMap = new Map<string, ModelFeatureAgg>();

  const cliCustomizations = createCliCustomizationAccumulator();
  const days = state.days.map(day => {
    const observations = { day: day.day, ...day.cliCustomizations };
    accumulateCliCustomizations(cliCustomizations, observations);
    return { ...day, cliCustomizations: computeDailyCliCustomizations(observations) };
  });

  for (const day of days) {
    for (const feature of day.totals_by_feature) {
      upsertAggMapEntry(featureMap, feature.feature, withAssumedUserInitiatedInteractionCount(feature), accumulateInteractionAggMetricTotals);
    }
    for (const ide of day.totals_by_ide) {
      upsertAggMapEntry(ideMap, ide.ide, {
        ide: ide.ide,
        user_initiated_interaction_count: ide.user_initiated_interaction_count,
        assumed_user_initiated_interaction_count: ide.assumed_user_initiated_interaction_count ?? 0,
        code_generation_activity_count: ide.code_generation_activity_count,
        code_acceptance_activity_count: ide.code_acceptance_activity_count,
        loc_added_sum: ide.loc_added_sum,
        loc_deleted_sum: ide.loc_deleted_sum,
        loc_suggested_to_add_sum: ide.loc_suggested_to_add_sum,
        loc_suggested_to_delete_sum: ide.loc_suggested_to_delete_sum,
      }, accumulateInteractionAggMetricTotals);
    }
    for (const language of day.totals_by_language_feature) {
      upsertAggMapEntry(langFeatureMap, `${language.language}-${language.feature}`, language, accumulateAggMetricTotals);
    }
    for (const model of day.totals_by_model_feature) {
      upsertAggMapEntry(modelFeatureMap, `${model.model}-${model.feature}`, withAssumedUserInitiatedInteractionCount(model), accumulateInteractionAggMetricTotals);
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

import type { CliCustomizationFields } from '../../types/cliCustomizations';
import type { CopilotClientUsageTotals, CopilotMetrics, UserDayData } from '../../types/metrics';
import {
  distributeAssumedInteractionsByGeneration,
  sumAssumedUserInitiatedInteractions,
  withAssumedUserInitiatedInteractionCount,
} from '../assumedInteractions';
import { snapshotCliCustomizations } from './cliCustomizationCalculator';

export type UserDaySnapshot = Omit<UserDayData, 'cliCustomizations'> & {
  cliCustomizations: CliCustomizationFields;
};

export interface ActivityMetricTotals {
  code_generation_activity_count: number;
  code_acceptance_activity_count: number;
  loc_added_sum: number;
  loc_deleted_sum: number;
  loc_suggested_to_add_sum: number;
  loc_suggested_to_delete_sum: number;
}

export interface InteractionMetricTotals extends ActivityMetricTotals {
  user_initiated_interaction_count: number;
  assumed_user_initiated_interaction_count: number;
}

export function accumulateActivityMetrics(existing: ActivityMetricTotals, incoming: ActivityMetricTotals): void {
  existing.code_generation_activity_count += incoming.code_generation_activity_count;
  existing.code_acceptance_activity_count += incoming.code_acceptance_activity_count;
  existing.loc_added_sum += incoming.loc_added_sum;
  existing.loc_deleted_sum += incoming.loc_deleted_sum;
  existing.loc_suggested_to_add_sum += incoming.loc_suggested_to_add_sum;
  existing.loc_suggested_to_delete_sum += incoming.loc_suggested_to_delete_sum;
}

export function accumulateInteractionMetrics(existing: InteractionMetricTotals, incoming: InteractionMetricTotals): void {
  existing.user_initiated_interaction_count += incoming.user_initiated_interaction_count;
  existing.assumed_user_initiated_interaction_count += incoming.assumed_user_initiated_interaction_count;
  accumulateActivityMetrics(existing, incoming);
}

function projectActivityMetrics(totals: ActivityMetricTotals): ActivityMetricTotals {
  return {
    code_generation_activity_count: totals.code_generation_activity_count,
    code_acceptance_activity_count: totals.code_acceptance_activity_count,
    loc_added_sum: totals.loc_added_sum,
    loc_deleted_sum: totals.loc_deleted_sum,
    loc_suggested_to_add_sum: totals.loc_suggested_to_add_sum,
    loc_suggested_to_delete_sum: totals.loc_suggested_to_delete_sum,
  };
}

type DailyIdeTotals = UserDayData['totals_by_ide'][number];

export function projectIdeMetrics(
  totals: DailyIdeTotals,
  assumedCount = totals.assumed_user_initiated_interaction_count ?? 0,
): InteractionMetricTotals & { ide: string } {
  return {
    ide: totals.ide,
    user_initiated_interaction_count: totals.user_initiated_interaction_count,
    assumed_user_initiated_interaction_count: assumedCount,
    ...projectActivityMetrics(totals),
  };
}

function projectDailyIdeTotals(
  totals: CopilotMetrics['totals_by_ide'],
  assumedInteractions: number,
): UserDayData['totals_by_ide'] {
  const rows = totals.map(ide => ({
    ...projectIdeMetrics(ide, 0),
    last_known_plugin_version: ide.last_known_plugin_version,
  }));
  const coalesced: typeof rows = [];
  let tablePro: typeof rows[number] | undefined;
  for (const row of rows) {
    if (row.ide !== 'tablepro' || !tablePro) {
      coalesced.push(row);
      if (row.ide === 'tablepro') tablePro = row;
      continue;
    }

    accumulateInteractionMetrics(tablePro, row);
    const incoming = row.last_known_plugin_version;
    const existing = tablePro.last_known_plugin_version;
    if (incoming && (!existing || Date.parse(incoming.sampled_at) > Date.parse(existing.sampled_at))) {
      tablePro.last_known_plugin_version = incoming;
    }
  }

  const allocations = distributeAssumedInteractionsByGeneration(
    coalesced.filter(row => row.ide !== 'copilot_app'),
    assumedInteractions,
  );
  let eligibleIndex = 0;
  for (const row of coalesced) {
    if (row.ide !== 'copilot_app') {
      row.assumed_user_initiated_interaction_count = allocations[eligibleIndex++] ?? 0;
    }
    row.last_known_plugin_version = row.last_known_plugin_version
      ? { ...row.last_known_plugin_version }
      : undefined;
  }
  return coalesced;
}

function projectClientUsage(totals: CopilotClientUsageTotals): CopilotClientUsageTotals {
  return {
    session_count: totals.session_count,
    request_count: totals.request_count,
    prompt_count: totals.prompt_count,
    token_usage: { ...totals.token_usage },
  };
}

export function snapshotUserDay(metric: CopilotMetrics, usedCopilotCloudAgent: boolean): UserDaySnapshot {
  const {
    totals_by_client,
    totals_by_vscode_agent,
    totals_by_copilot_app,
    totals_by_cli,
    pull_requests,
    usage_metrics_requirements,
  } = metric;
  const featureTotals = metric.totals_by_feature.map(withAssumedUserInitiatedInteractionCount);

  // Only project fields needed by per-user calculations and presentation.
  return {
    ...('client_telemetry_present' in metric ? { client_telemetry_present: metric.client_telemetry_present } : {}),
    ...('usage_metrics_requirements' in metric ? {
      usage_metrics_requirements: usage_metrics_requirements == null
        ? usage_metrics_requirements
        : {
            met: [...usage_metrics_requirements.met],
            unmet: [...usage_metrics_requirements.unmet],
            unknown: [...usage_metrics_requirements.unknown],
          },
    } : {}),
    ...('pull_requests' in metric ? {
      pull_requests: pull_requests == null ? pull_requests : { ...pull_requests },
    } : {}),
    totals_by_client: totals_by_client?.map(client => ({
      ...client,
      token_usage: { ...client.token_usage },
      totals_by_model: client.totals_by_model.map(model => ({
        ...model,
        token_usage: { ...model.token_usage },
      })),
    })) ?? totals_by_client,
    day: metric.day,
    cliCustomizations: snapshotCliCustomizations(metric),
    used_vscode_agent: metric.used_vscode_agent,
    totals_by_vscode_agent: totals_by_vscode_agent == null
      ? totals_by_vscode_agent
      : { ...totals_by_vscode_agent },
    user_initiated_interaction_count: metric.user_initiated_interaction_count,
    ...projectActivityMetrics(metric),
    ai_credits_used: metric.ai_credits_used,
    used_copilot_app: metric.used_copilot_app ?? false,
    used_copilot_coding_agent: usedCopilotCloudAgent,
    used_copilot_code_review_active: metric.used_copilot_code_review_active ?? false,
    used_copilot_code_review_passive: metric.used_copilot_code_review_passive ?? false,
    used_local_byok: metric.used_local_byok,
    totals_by_feature: featureTotals,
    totals_by_ide: projectDailyIdeTotals(
      metric.totals_by_ide,
      sumAssumedUserInitiatedInteractions(featureTotals),
    ),
    totals_by_language_feature: metric.totals_by_language_feature.map(lf => ({ ...lf })),
    totals_by_language_model: metric.totals_by_language_model.map(lm => ({ ...lm })),
    totals_by_model_feature: metric.totals_by_model_feature.map(withAssumedUserInitiatedInteractionCount),
    totals_by_copilot_app: totals_by_copilot_app == null
      ? totals_by_copilot_app
      : {
        ...totals_by_copilot_app,
        ...projectClientUsage(totals_by_copilot_app),
        ...(totals_by_copilot_app.last_known_app_version == null
          ? {}
          : { last_known_app_version: { ...totals_by_copilot_app.last_known_app_version } }),
      },
    totals_by_cli: totals_by_cli ? {
      ...projectClientUsage(totals_by_cli),
      last_known_cli_version: totals_by_cli.last_known_cli_version
        ? { ...totals_by_cli.last_known_cli_version }
        : undefined,
    } : undefined,
  };
}

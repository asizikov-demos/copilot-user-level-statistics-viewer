#!/usr/bin/env node
/* eslint-disable no-console */

import { writeFile } from 'node:fs/promises';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import type { ClientUsageTotals, CopilotClientUsageTotals, CopilotMetrics } from '../src/types/metrics';

const REPORT_START_DAY = '2026-11-20';
const REPORT_DAYS = 28;
const USER_COUNT = 797;
const RECORD_COUNT = 6415;
const ENTERPRISE_ID = 'synthetic-enterprise';
const SAMPLE_PATH = path.resolve(process.cwd(), 'public/data/sample-report.ndjson');

const FEATURE_NAMES = [
  'code_completion',
  'chat_panel_ask_mode',
  'chat_panel_agent_mode',
  'chat_panel_edit_mode',
  'chat_panel_plan_mode',
  'chat_inline',
  'agent_edit',
  'copilot_cli',
  'copilot_app',
  'vscode_agent',
] as const;

const LANGUAGES = ['typescript', 'python', 'go', 'tsx', 'ruby', 'markdown'] as const;
const MODELS = [
  'claude-sonnet-4.6',
  'gpt-5.3-codex',
  'Kimi K3.1 Pro',
  'claude-opus-4.6',
  'gpt-4.1',
] as const;
const TRAFFIC_MODELS = [
  { model: 'claude-sonnet-4.6', mode: 'user_selected' },
  { model: 'gpt-5.3-codex', mode: 'auto' },
  { model: 'claude-haiku-4.5', mode: 'product_selected' },
] as const;
const FUSION_MODES = [
  { models: ['Kimi K3.1 Pro', 'claude-sonnet-4.6', 'gpt-5.3-codex'], mode: 'fusion_standard' },
  { models: ['claude-opus-4.6', 'gpt-5.3-codex'], mode: 'fusion_high' },
  { models: ['gpt-5.3-codex', 'Kimi K3.1 Pro'], mode: 'fusion_max' },
] as const;

function seed(userId: number, dayIndex: number, salt: number): number {
  let result = (
    Math.imul(userId, 0x9e3779b1)
    + Math.imul(dayIndex, 0x85ebca77)
    + Math.imul(salt, 0xc2b2ae3d)
  ) | 0;
  result ^= result >>> 16;
  result = Math.imul(result, 0x7feb352d);
  result ^= result >>> 15;
  result = Math.imul(result, 0x846ca68b);
  result ^= result >>> 16;
  return result >>> 0;
}

function value(userId: number, dayIndex: number, salt: number, limit: number): number {
  return seed(userId, dayIndex, salt) % limit;
}

function dateFor(dayIndex: number): string {
  const date = new Date(`${REPORT_START_DAY}T00:00:00.000Z`);
  date.setUTCDate(date.getUTCDate() + dayIndex);
  return date.toISOString().slice(0, 10);
}

function dayIndexesFor(userId: number): number[] {
  const count = userId <= RECORD_COUNT - USER_COUNT * 8 ? 9 : 8;
  return Array.from({ length: REPORT_DAYS }, (_, dayIndex) => dayIndex)
    .sort((left, right) => {
      const startWeekday = new Date(`${REPORT_START_DAY}T00:00:00.000Z`).getUTCDay();
      const leftWeekend = (startWeekday + left) % 7 >= 5 ? 8000 : 0;
      const rightWeekend = (startWeekday + right) % 7 >= 5 ? 8000 : 0;
      return value(userId, left, 1, 100000) + leftWeekend
        - value(userId, right, 1, 100000) - rightWeekend;
    })
    .slice(0, count)
    .sort((left, right) => left - right);
}

function modelFor(userId: number): string {
  if (userId % 17 === 0) return 'synthetic-provider/compact-chat';
  return MODELS[userId % MODELS.length];
}

function ideFor(userId: number): string {
  return ['vscode', 'jetbrains', 'visualstudio', 'positron'][userId % 4];
}

function featureRowsFor(userId: number, dayIndex: number, model: string) {
  const featureSets = [
    ['chat_panel_ask_mode', 'copilot_cli'],
    ['chat_panel_agent_mode', 'copilot_cli'],
    ['chat_panel_edit_mode', 'copilot_app'],
    ['chat_panel_plan_mode', 'copilot_cli'],
    ['chat_inline', 'copilot_app'],
    ['agent_edit', 'copilot_cli'],
    ['chat_panel_ask_mode'],
    ['chat_panel_agent_mode'],
    ['chat_panel_edit_mode'],
    ['chat_panel_plan_mode'],
    [],
    ['vscode_agent'],
  ] as const;
  const selected = userId % 5 === 0 ? [] : ['code_completion'];
  selected.push(...featureSets[userId % featureSets.length]);
  if (userId === 117) selected.push('copilot_cli');
  if (userId === 429) selected.push('copilot_app');
  const activityLevels = [2, 10, 24, 55];
  const featureModel = value(userId, dayIndex, 58, 5) === 0 ? 'auto' : model;

  return selected.map((feature, index) => {
    const key = FEATURE_NAMES.indexOf(feature as typeof FEATURE_NAMES[number]);
    const activityLevel = activityLevels[userId % activityLevels.length];
    const interactions = feature === 'code_completion'
      ? 0
      : activityLevel + value(userId, dayIndex, key + 2, Math.max(2, Math.floor(activityLevel * 0.4)));
    const generations = feature === 'code_completion'
      ? 12 + value(userId, dayIndex, key + 3, 25)
      : ['chat_panel_agent_mode', 'chat_panel_edit_mode', 'agent_edit', 'copilot_cli', 'copilot_app', 'vscode_agent'].includes(feature)
        ? 2 + value(userId, dayIndex, key + 4, 7)
        : 0;
    const acceptances = userId % 7 === 0
      ? 0
      : feature === 'code_completion'
        ? Math.floor(generations * 0.42)
        : Math.floor(generations * 0.35);
    const suggestedToAdd = generations * (5 + value(userId, dayIndex, key + 5, 12));
    const suggestedToDelete = generations * value(userId, dayIndex, key + 6, 4);
    const copiedModeLines = ['chat_panel_ask_mode', 'chat_inline'].includes(feature) && interactions > 0
      ? 2 + value(userId, dayIndex, key + 7, 8)
      : 0;
    const added = copiedModeLines + acceptances * (4 + value(userId, dayIndex, key + 7, 7));
    const deleted = value(userId, dayIndex, key + 8, 3)
      + acceptances * value(userId, dayIndex, key + 8, 3);

    return {
      feature,
      user_initiated_interaction_count: interactions,
      code_generation_activity_count: generations,
      code_acceptance_activity_count: acceptances,
      loc_added_sum: added,
      loc_deleted_sum: deleted,
      loc_suggested_to_add_sum: suggestedToAdd,
      loc_suggested_to_delete_sum: suggestedToDelete,
      model: featureModel,
      language: LANGUAGES[(userId + index + dayIndex) % LANGUAGES.length],
    };
  });
}

function clientTotalsFor(client: string, userId: number, dayIndex: number): ClientUsageTotals {
  const fusionTier = FUSION_MODES[value(userId, dayIndex, client.length + 72, FUSION_MODES.length)];
  const fusionMode = {
    model: fusionTier.models[value(userId, dayIndex, client.length + 73, fusionTier.models.length)],
    mode: fusionTier.mode,
  };
  const totalsByModel = [...TRAFFIC_MODELS, fusionMode].map(({ model, mode }, modelIndex) => {
    const requestCount = 2 + value(userId, dayIndex, modelIndex + client.length, 13);
    const promptTokens = requestCount * (650 + value(userId, dayIndex, modelIndex + 14, 1100));
    const outputTokens = requestCount * (110 + value(userId, dayIndex, modelIndex + 25, 300));
    return {
      model: userId % 17 === 0 && mode === 'product_selected'
        ? 'synthetic-provider/compact-chat'
        : model,
      model_selection_mode: mode,
      is_custom_enterprise_model: userId % 17 === 0 && mode === 'product_selected',
      request_count: requestCount,
      token_usage: {
        prompt_tokens_sum: promptTokens,
        output_tokens_sum: outputTokens,
        avg_tokens_per_request: Number(((promptTokens + outputTokens) / requestCount).toFixed(2)),
      },
    };
  });
  const requestCount = totalsByModel.reduce((sum, item) => sum + item.request_count, 0);
  const promptTokens = totalsByModel.reduce((sum, item) => sum + item.token_usage.prompt_tokens_sum, 0);
  const outputTokens = totalsByModel.reduce((sum, item) => sum + item.token_usage.output_tokens_sum, 0);

  return {
    client,
    request_count: requestCount,
    session_count: client === 'code_review' ? 0 : 1 + value(userId, dayIndex, client.length + 37, 5),
    token_usage: {
      prompt_tokens_sum: promptTokens,
      output_tokens_sum: outputTokens,
      avg_tokens_per_request: Number(((promptTokens + outputTokens) / requestCount).toFixed(2)),
    },
    totals_by_model: totalsByModel,
  };
}

function copilotClientTotals(client: ClientUsageTotals, userId: number, dayIndex: number): CopilotClientUsageTotals {
  return {
    session_count: client.session_count,
    request_count: client.request_count,
    prompt_count: 2 + value(userId, dayIndex, client.client.length + 43, 9),
    token_usage: client.token_usage,
  };
}

function clientTrafficFor(userId: number, dayIndex: number): ClientUsageTotals[] | null {
  if ((userId + dayIndex) % 31 === 0) return [];
  if ((userId + dayIndex) % 11 === 0) return null;
  const clients = [ideFor(userId)];
  if ([0, 1, 3, 5].includes(userId % 12) || userId === 117) clients.push('copilot_cli');
  if ([2, 4].includes(userId % 12) || userId === 429) clients.push('copilot_app');
  if (userId % 7 === 0) clients.push('github_web');
  if (userId % 9 === 0) clients.push('code_review');
  if (dayIndex % 3 === 0) {
    clients.push(['github_desktop', 'github_mobile', 'slack', 'cloud_agent', 'agentic_workflows', 'copilot_sdk', 'other'][userId % 7]);
  }
  if (userId === 358) clients.push('github_web', 'copilot_cli', 'slack', 'cloud_agent');
  if (userId === 429) clients.push('github_app');
  return [...new Set(clients)].map(client => clientTotalsFor(client, userId, dayIndex));
}

function ideTotalsFor(featureRows: ReturnType<typeof featureRowsFor>, day: string, userId: number) {
  const byIde = new Map<string, typeof featureRows>();
  for (const row of featureRows) {
    const ide = row.feature === 'copilot_app'
      ? 'copilot_app'
      : row.feature === 'copilot_cli'
        ? 'copilot_cli'
        : row.feature === 'vscode_agent'
          ? 'vscode'
          : ideFor(userId);
    const rows = byIde.get(ide) ?? [];
    rows.push(row);
    byIde.set(ide, rows);
  }

  return [...byIde].map(([ide, rows]) => {
    const sum = (field: keyof typeof rows[number]) => rows.reduce(
      (total, row) => total + (typeof row[field] === 'number' ? row[field] as number : 0),
      0,
    );
    const entry: CopilotMetrics['totals_by_ide'][number] = {
      ide,
      user_initiated_interaction_count: sum('user_initiated_interaction_count'),
      code_generation_activity_count: sum('code_generation_activity_count'),
      code_acceptance_activity_count: sum('code_acceptance_activity_count'),
      loc_added_sum: sum('loc_added_sum'),
      loc_deleted_sum: sum('loc_deleted_sum'),
      loc_suggested_to_add_sum: sum('loc_suggested_to_add_sum'),
      loc_suggested_to_delete_sum: sum('loc_suggested_to_delete_sum'),
      last_known_ide_version: {
        sampled_at: `${day}T18:00:00.000Z`,
        ide_version: ide === 'jetbrains' ? '2026.3.1' : ide === 'visualstudio' ? '18.0.2' : '1.136.0',
      },
    };
    if (ide === 'vscode' || ide === 'jetbrains') {
      entry.last_known_plugin_version = {
        sampled_at: `${day}T18:00:00.000Z`,
        plugin: ide === 'vscode' ? 'copilot-chat' : 'github-copilot',
        plugin_version: ide === 'vscode' ? '0.55.0' : '1.7.0',
      };
    }
    return entry;
  });
}

function pullRequestsFor(userId: number, dayIndex: number) {
  if (userId % 4 === 0 || dayIndex % 4 === 0) return undefined;
  const created = value(userId, dayIndex, 51, 3);
  const reviewed = value(userId, dayIndex, 52, 5);
  const copilotReviews = reviewed + value(userId, dayIndex, 53, 3);
  const merged = Math.min(created, value(userId, dayIndex, 54, 3));
  const createdByCopilot = Math.min(created, value(userId, dayIndex, 55, 2));
  const mergedCreatedByCopilot = Math.min(
    merged,
    createdByCopilot,
    value(userId, dayIndex, 56, 2),
  );
  const mergedReviewedByCopilot = Math.min(
    merged,
    copilotReviews,
    value(userId, dayIndex, 57, 3),
  );
  return {
    total_created: created,
    total_created_by_copilot: createdByCopilot,
    total_merged: merged,
    total_merged_created_by_copilot: mergedCreatedByCopilot,
    total_reviewed: reviewed,
    total_reviewed_by_copilot: copilotReviews,
    total_merged_reviewed_by_copilot: mergedReviewedByCopilot,
  };
}

function makeRecord(userId: number, dayIndex: number): CopilotMetrics {
  const day = dateFor(dayIndex);
  const model = modelFor(userId);
  const featureRows = featureRowsFor(userId, dayIndex, model);
  const sum = (field: keyof typeof featureRows[number]) => featureRows.reduce(
    (total, row) => total + (typeof row[field] === 'number' ? row[field] as number : 0),
    0,
  );
  const clientTraffic = clientTrafficFor(userId, dayIndex);
  const cliClient = clientTraffic?.find(client => client.client === 'copilot_cli')
    ?? (userId === 117 ? clientTotalsFor('copilot_cli', userId, dayIndex) : undefined);
  const appClient = clientTraffic?.find(client => client.client === 'copilot_app')
    ?? ([2, 4].includes(userId % 12) || userId === 429
      ? clientTotalsFor('copilot_app', userId, dayIndex)
      : undefined);
  const hasVscodeAgent = featureRows.some(row => row.feature === 'vscode_agent');
  const hasCli = featureRows.some(row => row.feature === 'copilot_cli');
  const hasCloudAgent = userId % 6 === 0 && dayIndex % 3 === 0;
  const hasByok = userId % 10 === 0;
  const phaseVersion = userId % 3 === 1 ? 'v1' : 'v2';
  const phaseNumber = userId % 4;
  const record: CopilotMetrics = {
    report_start_day: REPORT_START_DAY,
    report_end_day: dateFor(REPORT_DAYS - 1),
    day,
    enterprise_id: ENTERPRISE_ID,
    user_id: userId,
    user_login: `sample-user-${String(userId).padStart(3, '0')}`,
    user_initiated_interaction_count: sum('user_initiated_interaction_count'),
    code_generation_activity_count: sum('code_generation_activity_count'),
    code_acceptance_activity_count: sum('code_acceptance_activity_count'),
    loc_added_sum: sum('loc_added_sum'),
    loc_deleted_sum: sum('loc_deleted_sum'),
    loc_suggested_to_add_sum: sum('loc_suggested_to_add_sum'),
    loc_suggested_to_delete_sum: sum('loc_suggested_to_delete_sum'),
    ai_credits_used: (userId + dayIndex) % 97 === 0
      ? 0
      : Number((
        sum('user_initiated_interaction_count') * 0.4
        + sum('loc_added_sum') * 0.01
        + sum('code_generation_activity_count') * 0.05
      ).toFixed(3)),
    totals_by_ide: ideTotalsFor(featureRows, day, userId),
    totals_by_feature: featureRows.map(({ language: _language, model: _model, ...row }) => row),
    totals_by_language_feature: featureRows.map(row => ({
      language: row.language,
      feature: row.feature,
      code_generation_activity_count: row.code_generation_activity_count,
      code_acceptance_activity_count: row.code_acceptance_activity_count,
      loc_added_sum: row.loc_added_sum,
      loc_deleted_sum: row.loc_deleted_sum,
      loc_suggested_to_add_sum: row.loc_suggested_to_add_sum,
      loc_suggested_to_delete_sum: row.loc_suggested_to_delete_sum,
    })),
    totals_by_language_model: featureRows.map(row => ({
      language: row.language,
      model: row.model,
      code_generation_activity_count: row.code_generation_activity_count,
      code_acceptance_activity_count: row.code_acceptance_activity_count,
      loc_added_sum: row.loc_added_sum,
      loc_deleted_sum: row.loc_deleted_sum,
      loc_suggested_to_add_sum: row.loc_suggested_to_add_sum,
      loc_suggested_to_delete_sum: row.loc_suggested_to_delete_sum,
    })),
    totals_by_model_feature: featureRows.map(({ feature, model: featureModel, language: _language, ...row }) => ({
      model: featureModel,
      feature,
      ...row,
    })),
    used_agent: featureRows.some(row => ['chat_panel_agent_mode', 'agent_edit', 'copilot_cli', 'vscode_agent'].includes(row.feature)),
    used_chat: featureRows.some(row => row.feature.startsWith('chat_')),
    used_cli: featureRows.some(row => row.feature === 'copilot_cli'),
    used_copilot_app: featureRows.some(row => row.feature === 'copilot_app'),
    used_copilot_coding_agent: hasCloudAgent,
    used_copilot_cloud_agent: hasCloudAgent,
    used_copilot_code_review_active: userId % 8 === 0 && dayIndex % 2 === 0,
    used_copilot_code_review_passive: userId % 11 === 0 && dayIndex % 3 === 0,
    used_vscode_agent: hasVscodeAgent,
    totals_by_vscode_agent: {
      session_count: hasVscodeAgent ? 1 + value(userId, dayIndex, 59, 5) : 0,
      total_user_messages: hasVscodeAgent ? 2 + value(userId, dayIndex, 60, 12) : 0,
    },
    used_local_byok: hasByok,
    totals_by_local_byok: hasByok
      ? [{
        byok_kind: 'remote_user',
        surface: userId % 2 === 0 ? 'copilot_cli' : 'copilot_app',
        session_count: 1 + value(userId, dayIndex, 61, 4),
        request_count: 2 + value(userId, dayIndex, 62, 8),
        prompt_count: 1 + value(userId, dayIndex, 63, 5),
        token_usage: {
          prompt_tokens_sum: 1200 + value(userId, dayIndex, 64, 8000),
          output_tokens_sum: 200 + value(userId, dayIndex, 65, 1500),
          avg_tokens_per_request: Number(((1200 + value(userId, dayIndex, 64, 8000) + 200 + value(userId, dayIndex, 65, 1500))
            / (2 + value(userId, dayIndex, 62, 8))).toFixed(2)),
        },
      }]
      : [],
    totals_by_client: clientTraffic,
    ...(cliClient ? {
      totals_by_cli: {
        ...copilotClientTotals(cliClient, userId, dayIndex),
        last_known_cli_version: {
          sampled_at: `${day}T18:00:00.000Z`,
          cli_version: '1.0.78',
        },
      },
    } : {}),
    ...(appClient ? { totals_by_copilot_app: copilotClientTotals(appClient, userId, dayIndex) } : {}),
    ...(userId % 3 !== 0
      ? { ai_adoption_phase: { phase_number: phaseNumber, phase: phaseNumber === 0 ? 'No Cohort' : `Phase ${phaseNumber}`, version: phaseVersion } }
      : {}),
    totals_by_3rd_party_agent: userId % 12 === 0
      ? [{ agent_id: 'sample-code-review', agent_name: 'Synthetic Code Review Agent', user_initiated_interaction_count: 1 + value(userId, dayIndex, 66, 4) }]
      : [],
    totals_by_skill: hasCli && (userId % 2 === 0 || userId === 117) ? [{ skill: userId % 4 === 0 ? 'sample-test-skill' : 'sample-refactor-skill', interaction_count: 1 + value(userId, dayIndex, 67, 5) }] : [],
    distinct_skill_use_count: hasCli && (userId % 2 === 0 || userId === 117) ? 1 : 0,
    totals_by_custom_agent: hasCli && userId % 3 === 0 ? [{ custom_agent: 'sample-planning-agent', interaction_count: 1 + value(userId, dayIndex, 68, 3) }] : [],
    distinct_custom_agent_use_count: hasCli && userId % 3 === 0 ? 1 : 0,
    totals_by_mcp: hasCli && (userId % 5 === 0 || userId === 117) ? [{ mcp: 'sample-docs-server', interaction_count: 1 + value(userId, dayIndex, 69, 4) }] : [],
    distinct_mcp_use_count: hasCli && (userId % 5 === 0 || userId === 117) ? 1 : 0,
    totals_by_slash_cmd: hasCli && (userId % 7 === 0 || userId === 117) ? [{ slash_cmd: 'tests', interaction_count: 1 + value(userId, dayIndex, 70, 3) }] : [],
    distinct_slash_cmd_use_count: hasCli && (userId % 7 === 0 || userId === 117) ? 1 : 0,
    totals_by_plugin: userId % 6 === 0 ? [{ plugin: 'sample-quality-plugin', interaction_count: 1 + value(userId, dayIndex, 71, 4) }] : [],
  };

  const pullRequests = pullRequestsFor(userId, dayIndex);
  if (pullRequests) record.pull_requests = pullRequests;
  if (userId === 314) {
    record.client_telemetry_present = dayIndex >= 18;
    record.usage_metrics_requirements = {
      met: ['vscode', 'vscode/copilot-chat'],
      unmet: dayIndex < 18 ? ['vscode/copilot-chat'] : [],
      unknown: [],
    };
  } else if ((userId + dayIndex) % 5 !== 0) {
    record.client_telemetry_present = (userId + dayIndex) % 11 !== 0;
  }
  if (userId !== 314 && (userId + dayIndex) % 4 !== 0) {
    record.usage_metrics_requirements = {
      met: ['vscode', 'vscode/copilot-chat'],
      unmet: userId % 8 === 0 ? ['vscode/copilot-chat'] : [],
      unknown: userId % 13 === 0 ? ['jetbrains/copilot-intellij'] : [],
    };
  }
  return record;
}

export function generateSampleReportRecords(): CopilotMetrics[] {
  const records: CopilotMetrics[] = [];
  for (let userId = 1; userId <= USER_COUNT; userId++) {
    for (const dayIndex of dayIndexesFor(userId)) {
      records.push(makeRecord(userId, dayIndex));
    }
  }
  return records;
}

export function serializeSampleReport(records: CopilotMetrics[]): string {
  return `${records.map(record => JSON.stringify(record)).join('\n')}\n`;
}

export async function main(): Promise<void> {
  const records = generateSampleReportRecords();
  await writeFile(SAMPLE_PATH, serializeSampleReport(records), 'utf8');
  console.log(`Generated ${records.length} synthetic records for ${USER_COUNT} users (${REPORT_START_DAY}–${dateFor(REPORT_DAYS - 1)}).`);
  console.log(`Wrote ${SAMPLE_PATH}`);
}

const entryPoint = process.argv[1];
if (entryPoint && import.meta.url === pathToFileURL(path.resolve(entryPoint)).href) {
  void main().catch((error) => {
    console.error('Sample report generation failed:', error instanceof Error ? error.message : String(error));
    process.exitCode = 1;
  });
}

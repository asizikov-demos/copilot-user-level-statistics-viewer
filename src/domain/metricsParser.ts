import type { ClientUsageTotals, CopilotMetrics } from '../types/metrics';
import type { MetricRejectionCode } from '../types/importDiagnostics';
import { StringPool, internMetricStrings } from '../utils/stringPool';
import type { NdjsonLine } from '../utils/ndjsonParser';
import { captureWorkingPatternSources, hasCopilotAppPresence } from './clientActivityEvidence';
import { resolveCopilotCloudAgentUsage } from './copilotCloudAgentUsage';
import { isCopilotAppFeature } from './featureCategories';
import { normalizeLanguage } from './languageNormalizer';

const rootLocFields = [
  'loc_added_sum',
  'loc_deleted_sum',
  'loc_suggested_to_add_sum',
  'loc_suggested_to_delete_sum',
] as const;

const coreCountFields = [
  'user_initiated_interaction_count',
  'code_generation_activity_count',
  'code_acceptance_activity_count',
  ...rootLocFields,
] as const;

const coreBreakdownFields = [
  'totals_by_ide',
  'totals_by_feature',
  'totals_by_model_feature',
  'totals_by_language_feature',
  'totals_by_language_model',
] as const;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isFiniteNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value);
}

function hasInvalidBreakdownCounts(totals: unknown): boolean {
  if (!Array.isArray(totals)) return false;
  for (const row of totals) {
    if (!isRecord(row)) continue;
    for (const field of coreCountFields) {
      const value = row[field];
      if (value !== undefined && !isFiniteNumber(value)) return true;
    }
  }
  return false;
}

function isCount(value: unknown): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= 0;
}

function isUtcIso8601Timestamp(value: unknown): value is string {
  if (typeof value !== 'string') return false;
  const match = value.match(/^(\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2})(?:\.\d+)?(?:Z|\+00:00)$/);
  if (!match || !Number.isFinite(Date.parse(value))) return false;
  return new Date(value).toISOString().startsWith(`${match[1]}.`);
}

function isCopilotAppVersion(value: unknown): boolean {
  return value == null
    || (isRecord(value)
      && typeof value.app_version === 'string'
      && isUtcIso8601Timestamp(value.sampled_at));
}

function isUsageMetricsRequirements(value: unknown): boolean {
  return isRecord(value)
    && ['met', 'unmet', 'unknown'].every(key => {
      const components = value[key];
      return Array.isArray(components)
        && components.every(component => typeof component === 'string');
    });
}

function hasValidTrafficTotals(value: Record<string, unknown>): boolean {
  const tokens = value.token_usage;
  return isCount(value.request_count)
    && isRecord(tokens)
    && isCount(tokens.output_tokens_sum)
    && isCount(tokens.prompt_tokens_sum)
    && typeof tokens.avg_tokens_per_request === 'number'
    && Number.isFinite(tokens.avg_tokens_per_request)
    && tokens.avg_tokens_per_request >= 0;
}

function isClientUsageTotals(value: unknown): value is ClientUsageTotals {
  return isRecord(value)
    && typeof value.client === 'string'
    && value.client.trim().length > 0
    && isCount(value.session_count)
    && hasValidTrafficTotals(value)
    && Array.isArray(value.totals_by_model)
    && value.totals_by_model.every(model =>
      isRecord(model)
      && typeof model.model === 'string'
      && model.model.trim().length > 0
      && typeof model.model_selection_mode === 'string'
      && model.model_selection_mode.trim().length > 0
      && hasValidTrafficTotals(model)
    );
}

function normalizeMetricLanguages(metric: CopilotMetrics): void {
  const featureTotals = Array.isArray(metric.totals_by_language_feature)
    ? metric.totals_by_language_feature
    : [];
  for (const entry of featureTotals) {
    if (typeof entry === 'object' && entry !== null && typeof entry.language === 'string') {
      entry.language = normalizeLanguage(entry.language);
    }
  }

  const modelTotals = Array.isArray(metric.totals_by_language_model)
    ? metric.totals_by_language_model
    : [];
  for (const entry of modelTotals) {
    if (typeof entry === 'object' && entry !== null && typeof entry.language === 'string') {
      entry.language = normalizeLanguage(entry.language);
    }
  }
}

function addCopilotAppClientTotal(metric: CopilotMetrics): void {
  if (!metric.used_copilot_app) return;
  const appFeatures = metric.totals_by_feature.filter(
    (entry) => isCopilotAppFeature(entry.feature)
  );
  const existingAppClient = metric.totals_by_ide.find(
    (entry) => entry.ide === 'copilot_app'
  );

  const appFeatureTotal = appFeatures.reduce(
    (total, feature) => ({
      user_initiated_interaction_count:
        total.user_initiated_interaction_count
        + feature.user_initiated_interaction_count,
      code_generation_activity_count:
        total.code_generation_activity_count
        + feature.code_generation_activity_count,
      code_acceptance_activity_count:
        total.code_acceptance_activity_count
        + feature.code_acceptance_activity_count,
      loc_added_sum: total.loc_added_sum + feature.loc_added_sum,
      loc_deleted_sum: total.loc_deleted_sum + feature.loc_deleted_sum,
      loc_suggested_to_add_sum:
        total.loc_suggested_to_add_sum + feature.loc_suggested_to_add_sum,
      loc_suggested_to_delete_sum:
        total.loc_suggested_to_delete_sum
        + feature.loc_suggested_to_delete_sum,
    }),
    {
      user_initiated_interaction_count: 0,
      code_generation_activity_count: 0,
      code_acceptance_activity_count: 0,
      loc_added_sum: 0,
      loc_deleted_sum: 0,
      loc_suggested_to_add_sum: 0,
      loc_suggested_to_delete_sum: 0,
    }
  );

  if (existingAppClient) {
    if (appFeatures.length > 0) {
      Object.assign(existingAppClient, appFeatureTotal);
    } else if (
      existingAppClient.user_initiated_interaction_count <= 0
      && metric.totals_by_copilot_app
    ) {
      existingAppClient.user_initiated_interaction_count =
        metric.totals_by_copilot_app.prompt_count;
    }
    return;
  }

  metric.totals_by_ide.push({
      ide: 'copilot_app',
      ...appFeatureTotal,
      user_initiated_interaction_count:
        appFeatures.length > 0
          ? appFeatureTotal.user_initiated_interaction_count
          : metric.totals_by_copilot_app?.prompt_count ?? 0,
    });
}

type MetricsLineResult = { metric: CopilotMetrics } | { code: MetricRejectionCode };

export function parseMetricsLineResult(line: string, pool?: StringPool): MetricsLineResult {
  let parsedRaw: unknown;
  try {
    parsedRaw = JSON.parse(line);
  } catch {
    return { code: 'invalid_json' };
  }

  try {
    if (!isRecord(parsedRaw)) {
      return { code: 'not_an_object' };
    }
    const clientTelemetryPresent = parsedRaw.client_telemetry_present;
    if (clientTelemetryPresent != null && typeof clientTelemetryPresent !== 'boolean') {
      return { code: 'invalid_client_telemetry_present' };
    }
    const usageMetricsRequirements = parsedRaw.usage_metrics_requirements;
    if (usageMetricsRequirements != null && !isUsageMetricsRequirements(usageMetricsRequirements)) {
      return { code: 'invalid_usage_metrics_requirements' };
    }
    const clientTotals = parsedRaw.totals_by_client;
    if (
      clientTotals != null
      && (!Array.isArray(clientTotals) || !clientTotals.every(isClientUsageTotals))
    ) {
      return { code: 'invalid_totals_by_client' };
    }
    const copilotAppTotals = parsedRaw.totals_by_copilot_app;
    if (
      copilotAppTotals != null
      && (!isRecord(copilotAppTotals) || !isCopilotAppVersion(copilotAppTotals.last_known_app_version))
    ) {
      return { code: 'invalid_record_shape' };
    }

    // Validation: reject old schema lines containing deprecated fields
    const hasDeprecatedRoot = 'generated_loc_sum' in parsedRaw || 'accepted_loc_sum' in parsedRaw;
    let hasDeprecatedNested = false;
    const tf = parsedRaw['totals_by_feature'];
    if (Array.isArray(tf)) {
      hasDeprecatedNested = tf.some(item => typeof item === 'object' && item !== null && ('generated_loc_sum' in (item as Record<string, unknown>) || 'accepted_loc_sum' in (item as Record<string, unknown>)));
    }
    if (hasDeprecatedRoot || hasDeprecatedNested) {
      return { code: 'deprecated_loc_fields' };
    }

    // Basic presence validation for new required fields
    if (rootLocFields.some(field => !(field in parsedRaw))) {
      return { code: 'missing_loc_fields' };
    }

    if (
      coreCountFields.some(field => !isFiniteNumber(parsedRaw[field]))
      || coreBreakdownFields.some(field => hasInvalidBreakdownCounts(parsedRaw[field]))
      // App prompts can become the core interaction count of a derived IDE row.
      || (isRecord(copilotAppTotals) && !isFiniteNumber(copilotAppTotals.prompt_count))
    ) {
      return { code: 'invalid_core_counts' };
    }

    // The remaining fields rely on upstream schema conformity.
    const metric = parsedRaw as unknown as CopilotMetrics;
    const aiCreditsUsed = parsedRaw['ai_credits_used'];
    if (aiCreditsUsed === undefined || aiCreditsUsed === null) {
      metric.ai_credits_used = 0;
    } else if (isFiniteNumber(aiCreditsUsed)) {
      metric.ai_credits_used = aiCreditsUsed;
    } else {
      return { code: 'invalid_ai_credits_used' };
    }
    metric.workingPatternSources = captureWorkingPatternSources(metric);
    metric.used_cli = metric.used_cli ?? false;
    metric.used_copilot_app = hasCopilotAppPresence(metric);
    metric.used_copilot_code_review_active = metric.used_copilot_code_review_active ?? false;
    metric.used_copilot_code_review_passive = metric.used_copilot_code_review_passive ?? false;
    const usedCopilotCloudAgent = resolveCopilotCloudAgentUsage(metric);
    metric.used_copilot_coding_agent = usedCopilotCloudAgent;
    metric.used_copilot_cloud_agent = usedCopilotCloudAgent;
    addCopilotAppClientTotal(metric);

    // Normalize language names to canonical form
    normalizeMetricLanguages(metric);

    // Apply string interning if pool is provided
    if (pool) {
      internMetricStrings(metric, pool);
    }

    return { metric };
  } catch {
    // Normalization can fail on malformed nested fields. Never forward input or exception text.
    return { code: 'invalid_record_shape' };
  }
}

export function parseMetricsLine(line: string, pool?: StringPool): CopilotMetrics | null {
  const result = parseMetricsLineResult(line, pool);
  return 'metric' in result ? result.metric : null;
}

export function appendParsedMetricsFromLines(
  lines: Iterable<Pick<NdjsonLine, 'line'>>,
  metrics: CopilotMetrics[],
  pool: StringPool
): number {
  return consumeParsedMetricsFromLines(lines, metric => metrics.push(metric), pool);
}

export function consumeParsedMetricsFromLines(
  lines: Iterable<{ line: string; lineNumber?: number }>,
  onMetric: (metric: CopilotMetrics) => void,
  pool: StringPool,
  onRejected?: (code: MetricRejectionCode, lineNumber?: number) => void
): number {
  let appendedCount = 0;

  for (const { line, lineNumber } of lines) {
    const result = parseMetricsLineResult(line, pool);
    if ('metric' in result) {
      onMetric(result.metric);
      appendedCount++;
    } else {
      onRejected?.(result.code, lineNumber);
    }
  }

  return appendedCount;
}

export function parseMetricsLines(lines: Iterable<Pick<NdjsonLine, 'line'>>): CopilotMetrics[] {
  const metrics: CopilotMetrics[] = [];
  const pool = new StringPool();

  try {
    appendParsedMetricsFromLines(lines, metrics, pool);
  } finally {
    // Pool can be cleared after parsing - interned strings in metrics remain valid
    pool.clear();
  }

  return metrics;
}

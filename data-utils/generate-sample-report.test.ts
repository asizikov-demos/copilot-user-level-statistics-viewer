import { describe, expect, it } from 'vitest';
import { generateSampleReportRecords, serializeSampleReport } from './generate-sample-report';

function sumFeatureRows<T extends object>(rows: readonly T[], field: keyof T): number {
  return rows.reduce((total, row) => {
    const fieldValue = row[field];
    return total + (typeof fieldValue === 'number' ? fieldValue : 0);
  }, 0);
}

describe('synthetic sample report', () => {
  const records = generateSampleReportRecords();

  it('keeps a full report window and enough users for the paged demo tables', () => {
    const days = [...new Set(records.map(record => record.day))].sort();
    expect(records).toHaveLength(6415);
    expect(new Set(records.map(record => record.user_id)).size).toBe(797);
    expect(days).toHaveLength(28);
    expect(days[0]).toBe('2026-11-20');
    expect(days[days.length - 1]).toBe('2026-12-17');
    expect(records.every(record => record.enterprise_id === 'synthetic-enterprise')).toBe(true);
    expect(records.every(record => record.user_login.startsWith('sample-user-'))).toBe(true);
  });

  it('covers Fusion Max, pull requests, mixed phase versions, and reporting quality', () => {
    const modelModes = new Set(
      records.flatMap(record => record.totals_by_client ?? [])
        .flatMap(client => client.totals_by_model.map(model => model.model_selection_mode)),
    );
    const phaseVersions = new Set(records.map(record => record.ai_adoption_phase?.version).filter(Boolean));
    expect([
      'user_selected',
      'auto',
      'product_selected',
      'fusion_standard',
      'fusion_high',
      'fusion_max',
    ].every(mode => modelModes.has(mode))).toBe(true);
    for (const mode of ['fusion_standard', 'fusion_high', 'fusion_max']) {
      const models = new Set(
        records.flatMap(record => record.totals_by_client ?? [])
          .flatMap(client => client.totals_by_model)
          .filter(model => model.model_selection_mode === mode)
          .map(model => model.model),
      );
      expect(models.size).toBeGreaterThan(1);
    }
    expect(records.some(record => record.pull_requests !== undefined)).toBe(true);
    expect(records.some(record => record.totals_by_model_feature.some(model => model.model === 'auto'
      && (model.user_initiated_interaction_count > 0
        || model.code_generation_activity_count > 0
        || model.code_acceptance_activity_count > 0)))).toBe(true);
    const pullRequestTotals = records.reduce((totals, record) => ({
      created: totals.created + (record.pull_requests?.total_created ?? 0),
      merged: totals.merged + (record.pull_requests?.total_merged ?? 0),
      mergedCreatedByCopilot: totals.mergedCreatedByCopilot
        + (record.pull_requests?.total_merged_created_by_copilot ?? 0),
    }), { created: 0, merged: 0, mergedCreatedByCopilot: 0 });
    expect(pullRequestTotals.created).toBeGreaterThan(pullRequestTotals.merged);
    expect(pullRequestTotals.merged).toBeGreaterThan(0);
    expect(pullRequestTotals.mergedCreatedByCopilot).toBeGreaterThan(0);
    for (const feature of ['chat_panel_ask_mode', 'chat_inline']) {
      const appliedLines = records.reduce((total, record) => total + record.totals_by_feature
        .filter(row => row.feature === feature)
        .reduce((sum, row) => sum + row.loc_added_sum, 0), 0);
      expect(appliedLines).toBeGreaterThan(0);
    }
    expect(phaseVersions).toEqual(new Set(['v1', 'v2']));
    expect(records.some(record => record.usage_metrics_requirements?.unmet.length)).toBe(true);
    expect(records.some(record => record.client_telemetry_present === false)).toBe(true);
  });

  it('keeps correlated metrics consistent across every generated user-day', () => {
    let hasCopilotReviewCountAboveTotal = false;
    for (const record of records) {
      for (const field of [
        'user_initiated_interaction_count',
        'code_generation_activity_count',
        'code_acceptance_activity_count',
        'loc_added_sum',
        'loc_deleted_sum',
        'loc_suggested_to_add_sum',
        'loc_suggested_to_delete_sum',
      ] as const) {
        expect(record[field]).toBe(sumFeatureRows(record.totals_by_feature, field));
        expect(sumFeatureRows(record.totals_by_model_feature, field)).toBe(record[field]);
        expect(sumFeatureRows(record.totals_by_ide, field)).toBe(record[field]);
      }
      for (const field of [
        'code_generation_activity_count',
        'code_acceptance_activity_count',
        'loc_added_sum',
        'loc_deleted_sum',
        'loc_suggested_to_add_sum',
        'loc_suggested_to_delete_sum',
      ] as const) {
        expect(sumFeatureRows(record.totals_by_language_feature, field)).toBe(record[field]);
        expect(sumFeatureRows(record.totals_by_language_model, field)).toBe(record[field]);
      }

      for (const client of record.totals_by_client ?? []) {
        expect(client.request_count)
          .toBe(client.totals_by_model.reduce((total, model) => total + model.request_count, 0));
        expect(client.token_usage.prompt_tokens_sum)
          .toBe(client.totals_by_model.reduce((total, model) => total + model.token_usage.prompt_tokens_sum, 0));
        expect(client.token_usage.output_tokens_sum)
          .toBe(client.totals_by_model.reduce((total, model) => total + model.token_usage.output_tokens_sum, 0));
      }

      const pullRequests = record.pull_requests;
      if (pullRequests) {
        expect(pullRequests.total_created_by_copilot ?? 0)
          .toBeLessThanOrEqual(pullRequests.total_created ?? 0);
        expect(pullRequests.total_merged_created_by_copilot ?? 0)
          .toBeLessThanOrEqual(pullRequests.total_created_by_copilot ?? 0);
        expect(pullRequests.total_merged_created_by_copilot ?? 0)
          .toBeLessThanOrEqual(pullRequests.total_merged ?? 0);
        expect(pullRequests.total_merged_reviewed_by_copilot ?? 0)
          .toBeLessThanOrEqual(pullRequests.total_reviewed_by_copilot ?? 0);
        expect(pullRequests.total_merged_reviewed_by_copilot ?? 0)
          .toBeLessThanOrEqual(pullRequests.total_merged ?? 0);
        hasCopilotReviewCountAboveTotal ||= (pullRequests.total_reviewed_by_copilot ?? 0)
          > (pullRequests.total_reviewed ?? 0);
      }
    }
    expect(hasCopilotReviewCountAboveTotal).toBe(true);
  });

  it('serializes deterministically', () => {
    expect(serializeSampleReport(records)).toBe(serializeSampleReport(generateSampleReportRecords()));
  });
});

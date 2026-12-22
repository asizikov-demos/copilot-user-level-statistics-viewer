import type { ClientUsageTotals, CopilotMetrics } from '../../types/metrics';
import { describe, it, expect, vi } from 'vitest';
import { makeMetric, makeMetricLine } from '../../__tests__/factories/metrics';
import {
  makeFeatureTotal,
  makeIdeTotal,
  makeLanguageFeatureTotal,
  makeLanguageModelTotal,
  makeModelFeatureTotal,
} from '../../__tests__/factories/metricTotals';
import {
  parseMetricsLine,
  parseMetricsLineResult,
  parseMetricsLines,
  appendParsedMetricsFromLines,
  consumeParsedMetricsFromLines,
} from '../metricsParser';
import { StringPool } from '../../utils/stringPool';
import { splitNdjsonLines } from '../../utils/ndjsonParser';

const baseParserMetricOverrides: Partial<CopilotMetrics> = {
  user_id: 123,
  user_login: 'testuser',
  user_initiated_interaction_count: 10,
  code_generation_activity_count: 5,
  code_acceptance_activity_count: 3,
  loc_added_sum: 100,
  loc_deleted_sum: 20,
  loc_suggested_to_add_sum: 150,
  loc_suggested_to_delete_sum: 30,
  used_chat: true,
};

const zeroInteractionMetrics = {
  user_initiated_interaction_count: 0,
  code_generation_activity_count: 0,
  code_acceptance_activity_count: 0,
  loc_added_sum: 0,
  loc_deleted_sum: 0,
  loc_suggested_to_add_sum: 0,
  loc_suggested_to_delete_sum: 0,
};

function makeParserMetric(overrides: Partial<CopilotMetrics> = {}): CopilotMetrics {
  return makeMetric({ ...baseParserMetricOverrides, ...overrides });
}

function makeParserMetricLine(overrides: Partial<CopilotMetrics> = {}): string {
  return makeMetricLine({ ...baseParserMetricOverrides, ...overrides });
}

function omitMetricField(metric: CopilotMetrics, field: keyof CopilotMetrics): Record<string, unknown> {
  return Object.fromEntries(Object.entries(metric).filter(([key]) => key !== field));
}

function makeClientTotal(): ClientUsageTotals {
  return {
    client: 'opencode',
    request_count: 2,
    session_count: 0,
    token_usage: {
      prompt_tokens_sum: 10,
      output_tokens_sum: 5,
      avg_tokens_per_request: 7.5,
    },
    totals_by_model: [{
      model: 'future-model',
      model_selection_mode: 'fusion_high',
      request_count: 2,
      token_usage: {
        prompt_tokens_sum: 10,
        output_tokens_sum: 5,
        avg_tokens_per_request: 7.5,
      },
    }],
  };
}

describe('metricsParser', () => {
  describe('parseMetricsLine', () => {
    it.each([undefined, null, false, true])('preserves client telemetry state: %j', (telemetry) => {
      const result = parseMetricsLine(makeParserMetricLine({ client_telemetry_present: telemetry }));

      expect(result).not.toBeNull();
      expect(result?.client_telemetry_present).toBe(telemetry);
      expect(result).not.toHaveProperty('usage_metrics_requirements');
      if (telemetry === undefined) {
        expect(result).not.toHaveProperty('client_telemetry_present');
      }
    });

    it.each([
      undefined,
      null,
      { met: [], unmet: [], unknown: [] },
      {
        met: ['vscode', 'vscode/copilot-chat'],
        unmet: ['goland/copilot-intellij'],
        unknown: ['1.138.0:', ' Future/Component: ', 'future/component', 'future/component'],
      },
    ])('preserves unavailable, empty, or open-ended requirements: %j', (requirements) => {
      const result = parseMetricsLine(
        makeParserMetricLine({ usage_metrics_requirements: requirements }),
        new StringPool(),
      );

      expect(result).not.toBeNull();
      expect(result?.usage_metrics_requirements).toEqual(requirements);
      expect(result).not.toHaveProperty('client_telemetry_present');
      if (requirements === undefined) {
        expect(result).not.toHaveProperty('usage_metrics_requirements');
      }
    });

    it.each([false, true])('keeps telemetry %j independent of unmet requirements and activity', (telemetry) => {
      const requirements = { met: [], unmet: ['vscode/copilot-chat'], unknown: [] };
      const result = parseMetricsLine(makeParserMetricLine({
        client_telemetry_present: telemetry,
        usage_metrics_requirements: requirements,
      }));

      expect(result?.client_telemetry_present).toBe(telemetry);
      expect(result?.usage_metrics_requirements).toEqual(requirements);
      expect(result?.user_initiated_interaction_count).toBe(10);
      expect(result?.used_chat).toBe(true);
    });

    it.each([0, 1, 'false', 'true', [], {}])('identifies malformed client telemetry: %j', (telemetry) => {
      expect(parseMetricsLineResult(JSON.stringify({
        ...makeParserMetric(),
        client_telemetry_present: telemetry,
      }))).toEqual({ code: 'invalid_client_telemetry_present' });
    });

    it.each([
      false,
      1,
      'not-an-object',
      [],
      {},
      { unmet: [], unknown: [] },
      { met: [], unknown: [] },
      { met: [], unmet: [] },
      ...['met', 'unmet', 'unknown'].flatMap(key =>
        [null, 'vscode', {}, [null], [1], [false], [{}], [[]], ['vscode', 1]].map(value =>
          ({ met: [], unmet: [], unknown: [], [key]: value })
        )
      ),
    ])('identifies malformed requirements: %j', (requirements) => {
      expect(parseMetricsLineResult(JSON.stringify({
        ...makeParserMetric(),
        usage_metrics_requirements: requirements,
      }))).toEqual({ code: 'invalid_usage_metrics_requirements' });
    });

    it('preserves client traffic without inferring legacy activity or adding IDE rows', () => {
      const clients = [makeClientTotal(), {
        ...makeClientTotal(),
        client: 'github_app',
        totals_by_model: [{
          ...makeClientTotal().totals_by_model[0],
          model: 'unknown',
          model_selection_mode: 'product_selected',
        }],
      }];
      const result = parseMetricsLine(makeParserMetricLine({
        ...zeroInteractionMetrics,
        used_chat: false,
        used_cli: false,
        used_copilot_app: false,
        totals_by_client: clients,
      }));

      expect(result?.totals_by_client).toEqual(clients);
      expect(result?.totals_by_ide).toEqual([]);
      expect(result?.used_cli).toBe(false);
      expect(result?.used_copilot_app).toBe(false);
      expect(result?.user_initiated_interaction_count).toBe(0);
    });

    it.each([undefined, null, []])('preserves unavailable or empty client traffic: %j', (clients) => {
      const result = parseMetricsLine(makeParserMetricLine({ totals_by_client: clients }));

      expect(result).not.toBeNull();
      expect(result?.totals_by_client).toEqual(clients);
      if (clients === undefined) {
        expect(result).not.toHaveProperty('totals_by_client');
      }
    });

    it('preserves future client names, selection modes, and zero traffic with no model rows', () => {
      const client = {
        ...makeClientTotal(),
        client: 'future_client',
        request_count: 0,
        session_count: 0,
        token_usage: { prompt_tokens_sum: 0, output_tokens_sum: 0, avg_tokens_per_request: 0 },
        totals_by_model: [],
      };
      expect(parseMetricsLine(makeParserMetricLine({ totals_by_client: [client] }))?.totals_by_client)
        .toEqual([client]);
    });

    it.each([
      'not-an-array',
      {},
      [null],
      [{ ...makeClientTotal(), client: '' }],
      [{ ...makeClientTotal(), request_count: -1 }],
      [{ ...makeClientTotal(), request_count: 1.5 }],
      [{ ...makeClientTotal(), session_count: Number.MAX_SAFE_INTEGER + 1 }],
      [{ ...makeClientTotal(), token_usage: null }],
      [{ ...makeClientTotal(), token_usage: { ...makeClientTotal().token_usage, output_tokens_sum: '5' } }],
      [{ ...makeClientTotal(), token_usage: { ...makeClientTotal().token_usage, avg_tokens_per_request: -1 } }],
      [{ ...makeClientTotal(), token_usage: { ...makeClientTotal().token_usage, avg_tokens_per_request: Number.POSITIVE_INFINITY } }],
      [{ ...makeClientTotal(), totals_by_model: null }],
      [{ ...makeClientTotal(), totals_by_model: [null] }],
      [{ ...makeClientTotal(), totals_by_model: [{ ...makeClientTotal().totals_by_model[0], model_selection_mode: 1 }] }],
      [{ ...makeClientTotal(), totals_by_model: [{ ...makeClientTotal().totals_by_model[0], request_count: -1 }] }],
    ])('identifies malformed client traffic: %j', (clients) => {
      const result = parseMetricsLineResult(JSON.stringify({ ...makeParserMetric(), totals_by_client: clients }));
      expect(result).toEqual({ code: 'invalid_totals_by_client' });
    });

    it.each([
      { app_version: '1.2.3', sampled_at: '2026-12-20T23:10:00Z' },
      { app_version: '', sampled_at: '2026-12-20T23:10:00.123Z' },
      { app_version: '1.2.3', sampled_at: '2026-12-20T23:10:00+00:00' },
    ])('accepts a valid Copilot app version observation: %j', version => {
      const result = parseMetricsLine(makeParserMetricLine({
        totals_by_copilot_app: {
          session_count: 1,
          request_count: 2,
          prompt_count: 3,
          token_usage: { output_tokens_sum: 4, prompt_tokens_sum: 5, avg_tokens_per_request: 4.5 },
          last_known_app_version: version,
        },
      }));

      expect(result?.totals_by_copilot_app?.last_known_app_version).toEqual(version);
    });

    it.each([
      { name: 'missing Copilot app totals', totals: undefined },
      { name: 'null Copilot app totals', totals: null },
      { name: 'missing version', totals: {
        session_count: 1, request_count: 2, prompt_count: 3,
        token_usage: { output_tokens_sum: 4, prompt_tokens_sum: 5, avg_tokens_per_request: 4.5 },
      } },
      { name: 'null version', totals: {
        session_count: 1, request_count: 2, prompt_count: 3,
        token_usage: { output_tokens_sum: 4, prompt_tokens_sum: 5, avg_tokens_per_request: 4.5 },
        last_known_app_version: null,
      } },
    ])('accepts older Copilot app shape with $name', ({ totals }) => {
      expect(parseMetricsLine(makeParserMetricLine({ totals_by_copilot_app: totals })))
        .not.toBeNull();
    });

    it.each([
      'not-an-object',
      [],
      {},
      { app_version: 1, sampled_at: '2026-12-20T23:10:00Z' },
      { app_version: '1.2.3' },
      { app_version: '1.2.3', sampled_at: '2026-02-30T23:10:00Z' },
      { app_version: '1.2.3', sampled_at: '2026-12-20T23:10:00+01:00' },
    ])('rejects malformed Copilot app version observations: %j', version => {
      expect(parseMetricsLineResult(JSON.stringify({
        ...makeParserMetric(),
        totals_by_copilot_app: {
          session_count: 1,
          request_count: 2,
          prompt_count: 3,
          token_usage: { output_tokens_sum: 4, prompt_tokens_sum: 5, avg_tokens_per_request: 4.5 },
          last_known_app_version: version,
        },
      }))).toEqual({ code: 'invalid_record_shape' });
    });

    it('reports malformed app versions while keeping other valid parsed rows', () => {
      const accepted: CopilotMetrics[] = [];
      const rejected: Array<{ code: string; lineNumber?: number }> = [];
      const parsed = consumeParsedMetricsFromLines([
        { line: makeParserMetricLine({ user_id: 1 }), lineNumber: 1 },
        {
          line: JSON.stringify({
            ...makeParserMetric({ user_id: 2 }),
            totals_by_copilot_app: {
              session_count: 1,
              request_count: 2,
              prompt_count: 3,
              token_usage: { output_tokens_sum: 4, prompt_tokens_sum: 5, avg_tokens_per_request: 4.5 },
              last_known_app_version: { app_version: '1.2.3', sampled_at: 'not-a-timestamp' },
            },
          }),
          lineNumber: 2,
        },
        { line: makeParserMetricLine({ user_id: 3 }), lineNumber: 3 },
      ], metric => accepted.push(metric), new StringPool(), (code, lineNumber) => {
        rejected.push({ code, lineNumber });
      });

      expect(parsed).toBe(2);
      expect(accepted.map(metric => metric.user_id)).toEqual([1, 3]);
      expect(rejected).toEqual([{ code: 'invalid_record_shape', lineNumber: 2 }]);
    });

    it('reports only safe codes for syntax, schema and normalization failures without logging input', () => {
      const warning = vi.spyOn(console, 'warn').mockImplementation(() => {});
      const metric = makeParserMetric({ user_login: 'private-login' });
      try {
        expect(parseMetricsLineResult('private-login {')).toEqual({ code: 'invalid_json' });
        expect(parseMetricsLineResult('["private-login"]')).toEqual({ code: 'not_an_object' });
        expect(parseMetricsLineResult('{}')).toEqual({ code: 'missing_loc_fields' });
        expect(parseMetricsLineResult(JSON.stringify({ ...metric, accepted_loc_sum: 1 })))
          .toEqual({ code: 'deprecated_loc_fields' });
        expect(parseMetricsLineResult(JSON.stringify({ ...metric, ai_credits_used: 'private-value' })))
          .toEqual({ code: 'invalid_ai_credits_used' });
        expect(parseMetricsLineResult(JSON.stringify({ ...metric, totals_by_ide: [null] }), new StringPool()))
          .toEqual({ code: 'invalid_record_shape' });
        expect(warning).not.toHaveBeenCalled();
      } finally {
        warning.mockRestore();
      }
    });

    it.each(Object.keys(zeroInteractionMetrics))('rejects a string in root %s', field => {
      expect(parseMetricsLineResult(JSON.stringify({ ...makeParserMetric(), [field]: '5' })))
        .toEqual({ code: 'invalid_core_counts' });
    });

    it.each([null, true, [], {}])('rejects a nonnumeric root count: %j', count => {
      expect(parseMetricsLineResult(JSON.stringify({ ...makeParserMetric(), loc_added_sum: count })))
        .toEqual({ code: 'invalid_core_counts' });
    });

    it('rejects a JSON number that overflows to infinity', () => {
      const line = makeParserMetricLine().replace('"loc_added_sum":100', '"loc_added_sum":1e309');
      expect(parseMetricsLineResult(line)).toEqual({ code: 'invalid_core_counts' });
    });

    it('rejects missing activity counts and preserves the missing root LOC diagnostic', () => {
      const metric = makeParserMetric();
      expect(parseMetricsLineResult(JSON.stringify(omitMetricField(metric, 'user_initiated_interaction_count'))))
        .toEqual({ code: 'invalid_core_counts' });
      expect(parseMetricsLineResult(JSON.stringify(omitMetricField(metric, 'loc_added_sum'))))
        .toEqual({ code: 'missing_loc_fields' });
    });

    it.each([
      ['totals_by_ide', makeIdeTotal('vscode')],
      ['totals_by_feature', makeFeatureTotal('code_completion')],
      ['totals_by_model_feature', makeModelFeatureTotal('gpt-4.1', 'chat')],
      ['totals_by_language_feature', makeLanguageFeatureTotal('ts', 'code_completion')],
      ['totals_by_language_model', makeLanguageModelTotal('ts', 'gpt-4.1')],
    ] as const)('rejects a reported null LOC count in %s', (field, row) => {
      expect(parseMetricsLineResult(JSON.stringify({
        ...makeParserMetric(), [field]: [{ ...row, loc_suggested_to_delete_sum: null }],
      }))).toEqual({ code: 'invalid_core_counts' });
    });

    it('rejects a string App prompt count before deriving App IDE interactions', () => {
      expect(parseMetricsLineResult(JSON.stringify({
        ...makeParserMetric(),
        totals_by_copilot_app: {
          session_count: 1, request_count: 2, prompt_count: '5',
          token_usage: { output_tokens_sum: 4, prompt_tokens_sum: 5, avg_tokens_per_request: 4.5 },
        },
      }))).toEqual({ code: 'invalid_core_counts' });
    });

    it('interns client, model, and selection-mode identifiers without altering traffic', () => {
      const pool = new StringPool();
      const intern = vi.spyOn(pool, 'intern');
      const clients = [makeClientTotal()];
      const line = makeParserMetricLine({ totals_by_client: clients });
      const first = parseMetricsLine(line, pool);
      const size = pool.size;
      const second = parseMetricsLine(line, pool);

      expect(first?.totals_by_client).toEqual(clients);
      expect(second?.totals_by_client).toEqual(clients);
      expect(intern).toHaveBeenCalledWith('opencode');
      expect(intern).toHaveBeenCalledWith('future-model');
      expect(intern).toHaveBeenCalledWith('fusion_high');
      expect(pool.size).toBe(size);
    });

    it.each(['v1', 'v2'])('parses required LOC fields and preserves %s adoption phases', (version) => {
      const validLine = makeParserMetricLine({
        ai_credits_used: 55.053015,
        ai_adoption_phase: {
          phase_number: 2,
          phase: 'Phase 2',
          version,
        },
      });

      const result = parseMetricsLine(validLine);

      expect(result).not.toBeNull();
      expect(result?.user_id).toBe(123);
      expect(result?.user_login).toBe('testuser');
      expect(result?.loc_added_sum).toBe(100);
      expect(result?.loc_deleted_sum).toBe(20);
      expect(result?.loc_suggested_to_add_sum).toBe(150);
      expect(result?.loc_suggested_to_delete_sum).toBe(30);
      expect(result?.ai_credits_used).toBe(55.053015);
      expect(result?.ai_adoption_phase).toEqual({
        phase_number: 2,
        phase: 'Phase 2',
        version,
      });
    });

    it('should reject deprecated schema with old LOC fields at root level', () => {
      const deprecatedLine = JSON.stringify({
        ...makeParserMetric(),
        generated_loc_sum: 150, // deprecated field
        accepted_loc_sum: 100, // deprecated field
      });

      const result = parseMetricsLine(deprecatedLine);

      expect(result).toBeNull();
    });

    it('should reject deprecated schema with old LOC fields in nested totals_by_feature', () => {
      const deprecatedNestedLine = JSON.stringify({
        ...makeParserMetric(),
        totals_by_feature: [
          {
            feature: 'code_completion',
            generated_loc_sum: 50, // deprecated field in nested structure
            accepted_loc_sum: 40,
          },
        ],
      });

      const result = parseMetricsLine(deprecatedNestedLine);

      expect(result).toBeNull();
    });

    it.each<keyof CopilotMetrics>([
      'loc_added_sum',
      'loc_deleted_sum',
      'loc_suggested_to_add_sum',
      'loc_suggested_to_delete_sum',
    ])('should reject lines missing required %s', (field) => {
      expect(parseMetricsLine(JSON.stringify(omitMetricField(makeParserMetric(), field)))).toBeNull();
    });

    it.each([
      'not json at all',
      '{incomplete json',
      '{"key": "value"',
      '[]',
      '"just a string"',
      '123',
      'null',
    ])('should return null for malformed line %j', (malformed) => {
      expect(parseMetricsLine(malformed)).toBeNull();
    });

    it('should default used_cli to false when missing', () => {
      const lineWithoutCli = JSON.stringify(omitMetricField(makeParserMetric(), 'used_cli'));

      const result = parseMetricsLine(lineWithoutCli);

      expect(result).not.toBeNull();
      expect(result?.used_cli).toBe(false);
      expect(result?.ai_credits_used).toBe(0);
    });

    it('should preserve Copilot App usage and expose it as a client', () => {
      const appResult = parseMetricsLine(makeParserMetricLine({
        used_copilot_app: true,
        totals_by_copilot_app: {
          session_count: 1,
          request_count: 119,
          prompt_count: 19,
          token_usage: {
            output_tokens_sum: 77310,
            prompt_tokens_sum: 9200984,
            avg_tokens_per_request: 77968.86,
          },
        },
        totals_by_feature: [{
          feature: 'copilot_app',
          user_initiated_interaction_count: 19,
          code_generation_activity_count: 15,
          code_acceptance_activity_count: 14,
          loc_added_sum: 126,
          loc_deleted_sum: 57,
          loc_suggested_to_add_sum: 130,
          loc_suggested_to_delete_sum: 60,
        }],
      }));

      expect(appResult?.used_copilot_app).toBe(true);
      expect(appResult?.totals_by_copilot_app?.request_count).toBe(119);
      expect(appResult?.totals_by_ide).toContainEqual({
        ide: 'copilot_app',
        user_initiated_interaction_count: 19,
        code_generation_activity_count: 15,
        code_acceptance_activity_count: 14,
        loc_added_sum: 126,
        loc_deleted_sum: 57,
        loc_suggested_to_add_sum: 130,
        loc_suggested_to_delete_sum: 60,
      });
    });

    it('should default used_copilot_app to false when missing', () => {
      const lineWithoutApp = JSON.stringify(
        omitMetricField(makeParserMetric(), 'used_copilot_app')
      );

      expect(parseMetricsLine(lineWithoutApp)?.used_copilot_app).toBe(false);
    });

    it.each([
      { name: 'missing', flags: {}, expected: undefined },
      { name: 'null', flags: { used_local_byok: null }, expected: null },
      { name: 'false', flags: { used_local_byok: false }, expected: false },
      { name: 'true', flags: { used_local_byok: true }, expected: true },
    ])('preserves used_local_byok when $name', ({ flags, expected }) => {
      const result = parseMetricsLine(makeParserMetricLine(flags));

      expect(result?.used_local_byok).toBe(expected);
    });

    it('should infer App usage and interactions from App totals only', () => {
      const result = parseMetricsLine(makeParserMetricLine({
        totals_by_copilot_app: {
          session_count: 1,
          request_count: 8,
          prompt_count: 5,
          token_usage: {
            output_tokens_sum: 20,
            prompt_tokens_sum: 30,
            avg_tokens_per_request: 6.25,
          },
        },
      }));

      expect(result?.used_copilot_app).toBe(true);
      expect(result?.totals_by_ide).toContainEqual(expect.objectContaining({
        ide: 'copilot_app',
        user_initiated_interaction_count: 5,
      }));
    });

    it('should infer App usage and interactions from App features only', () => {
      const result = parseMetricsLine(makeParserMetricLine({
        totals_by_feature: [{
          ...zeroInteractionMetrics,
          feature: 'copilot_app',
          user_initiated_interaction_count: 7,
        }],
      }));

      expect(result?.used_copilot_app).toBe(true);
      expect(result?.totals_by_ide).toContainEqual(expect.objectContaining({
        ide: 'copilot_app',
        user_initiated_interaction_count: 7,
      }));
    });

    it('should prefer App feature interactions when App totals differ', () => {
      const result = parseMetricsLine(makeParserMetricLine({
        totals_by_copilot_app: {
          session_count: 1,
          request_count: 8,
          prompt_count: 5,
          token_usage: {
            output_tokens_sum: 20,
            prompt_tokens_sum: 30,
            avg_tokens_per_request: 6.25,
          },
        },
        totals_by_feature: [{
          ...zeroInteractionMetrics,
          feature: 'copilot_app',
          user_initiated_interaction_count: 0,
        }],
      }));

      expect(result?.totals_by_ide).toContainEqual(expect.objectContaining({
        ide: 'copilot_app',
        user_initiated_interaction_count: 0,
      }));
    });

    it('should not duplicate an explicit Copilot App IDE client', () => {
      const appIde = {
        ide: 'copilot_app',
        user_initiated_interaction_count: 7,
        code_generation_activity_count: 6,
        code_acceptance_activity_count: 5,
        loc_added_sum: 4,
        loc_deleted_sum: 3,
        loc_suggested_to_add_sum: 2,
        loc_suggested_to_delete_sum: 1,
      };

      const result = parseMetricsLine(makeParserMetricLine({
        used_copilot_app: true,
        totals_by_ide: [appIde],
        totals_by_feature: [{
          ...appIde,
          feature: 'copilot_app',
        }],
      }));

      expect(
        result?.totals_by_ide.filter((entry) => entry.ide === 'copilot_app')
      ).toEqual([appIde]);
    });

    it('should replace an explicit App client interaction count with the feature total', () => {
      const result = parseMetricsLine(makeParserMetricLine({
        used_copilot_app: true,
        totals_by_ide: [{
          ...zeroInteractionMetrics,
          ide: 'copilot_app',
          user_initiated_interaction_count: 0,
        }],
        totals_by_feature: [{
          ...zeroInteractionMetrics,
          feature: 'copilot_app',
          user_initiated_interaction_count: 2,
        }],
      }));

      expect(
        result?.totals_by_ide.filter((entry) => entry.ide === 'copilot_app')
      ).toEqual([
        expect.objectContaining({
          ide: 'copilot_app',
          user_initiated_interaction_count: 2,
        }),
      ]);
    });

    it('should infer App usage from an active explicit App client', () => {
      const result = parseMetricsLine(makeParserMetricLine({
        used_copilot_app: false,
        totals_by_ide: [{
          ...zeroInteractionMetrics,
          ide: 'copilot_app',
          user_initiated_interaction_count: 2,
        }],
      }));

      expect(result?.used_copilot_app).toBe(true);
    });

    it('should infer App usage from suggested LOC in an explicit App client', () => {
      const result = parseMetricsLine(makeParserMetricLine({
        used_copilot_app: false,
        totals_by_ide: [{
          ...zeroInteractionMetrics,
          ide: 'copilot_app',
          loc_suggested_to_add_sum: 4,
        }],
      }));

      expect(result?.used_copilot_app).toBe(true);
    });

    it('should apply the prompt fallback to an existing zero-interaction App client', () => {
      const result = parseMetricsLine(makeParserMetricLine({
        totals_by_copilot_app: {
          session_count: 1,
          request_count: 8,
          prompt_count: 5,
          token_usage: {
            output_tokens_sum: 20,
            prompt_tokens_sum: 30,
            avg_tokens_per_request: 6.25,
          },
        },
        totals_by_ide: [{
          ...zeroInteractionMetrics,
          ide: 'copilot_app',
          user_initiated_interaction_count: 0,
        }],
      }));

      expect(result?.totals_by_ide).toContainEqual(expect.objectContaining({
        ide: 'copilot_app',
        user_initiated_interaction_count: 5,
      }));
    });

    it('should reject lines with invalid ai_credits_used', () => {
      const invalidCreditsLine = JSON.stringify({
        ...makeParserMetric(),
        ai_credits_used: '55.05',
      });

      expect(parseMetricsLine(invalidCreditsLine)).toBeNull();
    });

    it.each([
      { name: 'omitted', line: () => JSON.stringify(omitMetricField(makeParserMetric(), 'ai_credits_used')) },
      { name: 'null', line: () => JSON.stringify({ ...makeParserMetric(), ai_credits_used: null }) },
    ])('should default $name ai_credits_used to zero', ({ line }) => {
      expect(parseMetricsLine(line())?.ai_credits_used).toBe(0);
    });

    it.each([
      { name: 'cloud-agent flag set', flags: { used_copilot_cloud_agent: true }, expected: true },
      { name: 'cloud-agent flag false', flags: { used_copilot_cloud_agent: false }, expected: false },
      { name: 'only the retired coding-agent flag set', flags: { used_copilot_coding_agent: true }, expected: false },
      { name: 'no agent flags', flags: {}, expected: false },
    ])('should normalize both cloud-agent fields when $name', ({ flags, expected }) => {
      const base: Record<string, unknown> = { ...makeParserMetric() };
      delete base.used_copilot_coding_agent;
      delete base.used_copilot_cloud_agent;

      const result = parseMetricsLine(JSON.stringify({ ...base, ...flags }));

      expect(result).not.toBeNull();
      expect(result?.used_copilot_coding_agent).toBe(expected);
      expect(result?.used_copilot_cloud_agent).toBe(expected);
    });


    it('should normalize language names and skip malformed language totals', () => {
      const line = JSON.stringify({
        ...makeParserMetric(),
        totals_by_language_feature: [null, { language: 42 }, makeLanguageFeatureTotal('ts', 'code_completion')],
        totals_by_language_model: [makeLanguageModelTotal('puml', 'gpt-4.1')],
      });

      const result = parseMetricsLine(line);

      expect(result?.totals_by_language_feature[2]?.language).toBe('TypeScript');
      expect(result?.totals_by_language_model[0]?.language).toBe('PlantUML');
    });

    it('should tolerate non-array language totals', () => {
      const line = JSON.stringify({ ...makeParserMetric(), totals_by_language_model: 'not-an-array' });

      expect(parseMetricsLine(line)).not.toBeNull();
    });

    it('should reuse interned strings across lines, including normalized language aliases', () => {
      const pool = new StringPool();
      const lineFor = (userId: number, language: string) => makeParserMetricLine({
        user_id: userId,
        totals_by_ide: [makeIdeTotal('vscode', 5)],
        totals_by_feature: [makeFeatureTotal('code_completion', 3)],
        totals_by_language_feature: [makeLanguageFeatureTotal(language, 'code_completion')],
        totals_by_language_model: [makeLanguageModelTotal(language, 'gpt-4.1')],
        totals_by_model_feature: [],
      });

      expect(parseMetricsLine(lineFor(123, 'typescript'), pool)).not.toBeNull();
      const poolSizeAfterFirstParse = pool.size;
      expect(parseMetricsLine(lineFor(456, 'ts'), pool)).not.toBeNull();

      expect(poolSizeAfterFirstParse).toBeGreaterThan(0);
      expect(pool.size).toBe(poolSizeAfterFirstParse);
    });
  });

  describe('shared line consumption helpers', () => {
    const baseRecord = makeMetric({
      ...baseParserMetricOverrides,
      user_login: 'user1',
    });

    it('should parse mixed NDJSON line collections consistently', () => {
      const deprecatedLine = JSON.stringify({ ...baseRecord, generated_loc_sum: 100 });
      const missingLocLine = JSON.stringify(omitMetricField(baseRecord, 'loc_added_sum'));
      const secondValidLine = JSON.stringify({ ...baseRecord, user_id: 456, user_login: 'user2' });

      const lines = splitNdjsonLines(
        `${JSON.stringify(baseRecord)}\n${deprecatedLine}\n${missingLocLine}\ninvalid json\n${secondValidLine}`
      );

      const results = parseMetricsLines(lines);

      expect(results).toHaveLength(2);
      expect(results.map(metric => metric.user_id)).toEqual([123, 456]);
    });

    it('should append parsed metrics and return accepted count', () => {
      const metrics: CopilotMetrics[] = [];
      const pool = new StringPool();
      const secondValidLine = JSON.stringify({ ...baseRecord, user_id: 456, user_login: 'user2' });
      const lines = [
        { line: JSON.stringify(baseRecord) },
        { line: 'invalid json' },
        { line: secondValidLine },
      ];

      const accepted = appendParsedMetricsFromLines(lines, metrics, pool);

      expect(accepted).toBe(2);
      expect(metrics).toHaveLength(2);
      expect(metrics.map(metric => metric.user_id)).toEqual([123, 456]);
    });
  });
});

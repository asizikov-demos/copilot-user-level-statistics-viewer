import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { createChunkedFile, createFailingFile } from '../../__tests__/factories/files';
import { makeMetric } from '../../__tests__/factories/metrics';
import { makeFeatureTotal, makeIdeTotal } from '../../__tests__/factories/metricTotals';
import { selectOverviewReadModel } from '../../read-models/overview';
import { selectUserDetailsHeaderReadModel } from '../../read-models/userDetails';
import type { WorkerRequest, WorkerResponse } from '../types';

type WorkerHost = typeof globalThis & {
  onmessage: ((event: MessageEvent<WorkerRequest>) => void | Promise<void>) | null;
  postMessage?: (message: WorkerResponse) => void;
};

type ResponseOf<T extends WorkerResponse['type']> = Extract<WorkerResponse, { type: T }>;

async function loadWorker() {
  vi.resetModules();

  const host = globalThis as WorkerHost;
  const responses: WorkerResponse[] = [];
  host.postMessage = (message: WorkerResponse) => {
    responses.push(message);
  };

  await import('../metricsWorker');

  const send = async (message: WorkerRequest) => {
    expect(host.onmessage).toBeTypeOf('function');
    await host.onmessage!({ data: message } as MessageEvent<WorkerRequest>);
  };

  const find = <T extends WorkerResponse['type']>(type: T) =>
    responses.find((response): response is ResponseOf<T> => response.type === type);

  return { responses, send, find };
}

const metricFile = (name: string, ...records: Parameters<typeof makeMetric>[0][]) =>
  createChunkedFile(records.map(record => `${JSON.stringify(makeMetric(record))}\n`), name);

describe('metricsWorker protocol', () => {
  let originalPostMessage: WorkerHost['postMessage'];
  let originalOnMessage: WorkerHost['onmessage'];

  beforeEach(() => {
    const host = globalThis as WorkerHost;
    originalPostMessage = host.postMessage;
    originalOnMessage = host.onmessage;
  });

  afterEach(() => {
    const host = globalThis as WorkerHost;
    host.postMessage = originalPostMessage;
    host.onmessage = originalOnMessage;
    vi.restoreAllMocks();
  });

  describe('parseAndAggregate', () => {
    it.each([false, true])('counts duplicates once across chunks and files and unions their bounds (reverse: %s)', async reverse => {
      const { send, find, responses } = await loadWorker();
      const metric = makeMetric({
        report_start_day: '2024-01-14', report_end_day: '2024-01-15',
        user_initiated_interaction_count: 2, ai_credits_used: 1.5,
        totals_by_ide: [makeIdeTotal('vscode', 2)],
        pull_requests: { total_created: 1, total_merged: 0 },
      });
      const copy = JSON.stringify({
        ...Object.fromEntries(Object.entries(metric).reverse()),
        pull_requests: { total_merged: 0, total_created: 1 },
        enterprise_id: ' test-enterprise ',
        report_start_day: '2024-01-15', report_end_day: '2024-01-16',
      });
      const files = [
        metricFile('within.ndjson', metric, metric),
        createChunkedFile([`invalid\n${copy.slice(0, 13)}`, copy.slice(13)], 'across.ndjson'),
      ];
      await send({ type: 'parseAndAggregate', id: 'duplicates', files: reverse ? files.reverse() : files });
      expect(find('parseAndAggregateResult')).toMatchObject({
        recordCount: 1, errors: [],
        diagnostics: {
          acceptedCount: 3, rejectedCount: 1,
          examples: [{ fileName: 'across.ndjson', lineNumber: 1, code: 'invalid_json' }],
        },
        integrity: { duplicateRecords: 2, conflictingRecords: 0, conflictingUserDays: 0 },
        result: {
          overview: { stats: {
            totalRecords: 1, enterpriseId: 'test-enterprise',
            reportStartDay: '2024-01-14', reportEndDay: '2024-01-16',
          } },
          users: { userSummaries: [{ total_user_initiated_interactions: 2, total_ai_credits_used: 1.5 }] },
          ai: { creditsSummary: { totalAiCreditsUsed: 1.5 }, dailyAiCreditsData: [{ aiCreditsUsed: 1.5 }] },
          clients: { traffic: { summary: { recordCount: 1 } } },
        },
      });
      expect(responses.filter(message => message.type === 'parseProgress').at(-1)?.progress.recordsProcessed).toBe(3);
      await send({ type: 'computeUserDetails', id: 'details', userId: 1 });
      expect(find('userDetailsResult')?.result).toMatchObject({
        total_ai_credits_used: 1.5,
        days: [{ day: metric.day, user_initiated_interaction_count: 2 }],
        presentationSummary: { clientActivity: { interactions: [{ client: 'vscode', values: [0, 2, 0] }] } },
      });
    });

    it('keeps first-seen labels and order when an earlier record is uploaded again', async () => {
      const { send, find } = await loadWorker();
      const first = { user_login: 'initial_acme' };
      await send({
        type: 'parseAndAggregate', id: 'order',
        files: [metricFile('first.ndjson', first,
          { user_id: 2, user_login: 'other_example' },
          { day: '2024-01-16', user_login: 'renamed_acme' },
        ), metricFile('again.ndjson', first)],
      });
      const upload = find('parseAndAggregateResult')!;
      expect(upload).toMatchObject({ enterpriseName: 'acme', recordCount: 3, integrity: { duplicateRecords: 1 } });
      expect(upload.result.users.userSummaries.find(user => user.user_id === 1)?.user_login).toBe('initial_acme');
    });

    it('includes distinct user-days from overlapping reports and a partially readable file', async () => {
      const { send, find } = await loadWorker();
      const partial = new File([], 'partial.ndjson');
      vi.spyOn(partial, 'stream').mockImplementation(() => {
        let sent = false;
        return new ReadableStream<Uint8Array<ArrayBuffer>>({
          pull(controller) {
            if (sent) return controller.error(new Error('read failed'));
            sent = true;
            controller.enqueue(new TextEncoder().encode(`${JSON.stringify(makeMetric())}\n`));
          },
        }, { highWaterMark: 0 });
      });
      await send({
        type: 'parseAndAggregate', id: 'partial-overlap',
        files: [partial, metricFile('overlap.ndjson',
          { day: '2024-01-16', report_start_day: '2024-01-15' }, { user_id: 2 })],
      });
      expect(find('parseAndAggregateResult')).toMatchObject({
        recordCount: 3, errors: [{ fileName: 'partial.ndjson', error: 'read failed' }],
        integrity: { duplicateRecords: 0, conflictingUserDays: 0 },
        result: { overview: { stats: { totalRecords: 3, uniqueUsers: 2 } } },
      });
    });

    it.each([false, true])('excludes every copy of conflicting user-days, not other days or users (reverse: %s)', async reverse => {
      const { send, find, responses } = await loadWorker();
      const first = { user_initiated_interaction_count: 2, ai_credits_used: 9 };
      const phase = { phase_number: 2, phase: 'Agent', version: 'v1' };
      const files = [
        metricFile('one.ndjson',
          first, first,
          { user_id: 2, ai_adoption_phase: phase },
          { user_id: 3, pull_requests: {} },
          { user_id: 4, totals_by_ide: [makeIdeTotal('vscode', 1)] },
          { day: '2024-01-16', user_initiated_interaction_count: 3, ai_credits_used: 4 },
        ),
        metricFile('two.ndjson',
          { ...first, user_initiated_interaction_count: 5 },
          { user_id: 2, ai_adoption_phase: { ...phase, version: 'v2' } },
          { user_id: 3, pull_requests: { total_created: 0 } },
          { user_id: 4, totals_by_ide: [makeIdeTotal('vscode', 2)] },
          { user_id: 5, ai_adoption_phase: phase },
        ),
      ];
      await send({ type: 'parseAndAggregate', id: 'overlap', files: reverse ? files.reverse() : files });
      const upload = find('parseAndAggregateResult')!;
      expect(upload).toMatchObject({
        recordCount: 2, errors: [],
        integrity: { duplicateRecords: 0, conflictingRecords: 9, conflictingUserDays: 4 },
        result: {
          overview: { stats: { totalRecords: 2, uniqueUsers: 2 } },
          ai: { creditsSummary: { totalAiCreditsUsed: 4 }, aiAdoptionPhaseVersions: ['v1'] },
        },
      });
      expect(upload.result.users.userSummaries.find(user => user.user_id === 1)).toMatchObject({
        days_active: 1, total_user_initiated_interactions: 3,
      });
      await send({ type: 'computeUserDetails', id: 'remaining', userId: 1 });
      expect(find('userDetailsResult')?.result?.days).toMatchObject([{ day: '2024-01-16', user_initiated_interaction_count: 3 }]);
      await send({ type: 'computeUserDetails', id: 'excluded', userId: 2 });
      expect(responses.at(-1)).toMatchObject({ type: 'userDetailsResult', result: null });
    });

    it.each(['another-enterprise', '   ', undefined])('rejects invalid enterprise identity (%s) despite earlier records and read warnings', async enterprise_id => {
      const { send, find, responses } = await loadWorker();
      const files = [
        metricFile('good.ndjson', { user_id: 1 }),
        createFailingFile('unreadable.ndjson', new Error('read failure')),
        metricFile('invalid.ndjson', { user_id: 2, user_login: 'private_login', enterprise_id }),
      ];
      for (const order of [files, [...files].reverse()]) {
        responses.length = 0;
        await send({ type: 'parseAndAggregate', id: 'identity', files: order });
        expect(find('parseAndAggregateResult')).toBeUndefined();
        expect(find('error')?.error).toContain('enterprise_id');
        expect(find('error')?.error).not.toMatch(/private_login|another-enterprise|test-enterprise/);
        await send({ type: 'computeUserDetails', id: 'details', userId: 1 });
        expect(responses.at(-1)).toMatchObject({ type: 'error', id: 'details' });
      }
    });

    it('clears cached details on a conflict-only upload and starts fresh on the next upload', async () => {
      const { send, responses } = await loadWorker();
      const clean = metricFile('clean.ndjson', { ai_credits_used: 1 });
      await send({ type: 'parseAndAggregate', id: 'initial', files: [clean] });
      await send({ type: 'computeUserDetails', id: 'cached', userId: 1 });
      await send({
        type: 'parseAndAggregate', id: 'conflict',
        files: [metricFile('conflict.ndjson', { ai_credits_used: 1 }, { ai_credits_used: 2 })],
      });

      expect(responses.at(-1)).toMatchObject({ type: 'error', error: expect.stringContaining('conflicting') });
      await send({ type: 'computeUserDetails', id: 'unavailable', userId: 1 });
      expect(responses.at(-1)).toMatchObject({ type: 'error', id: 'unavailable' });
      await send({ type: 'parseAndAggregate', id: 'retry', files: [clean] });
      expect(responses.at(-1)).toMatchObject({
        type: 'parseAndAggregateResult', recordCount: 1,
        integrity: { duplicateRecords: 0, conflictingRecords: 0, conflictingUserDays: 0 },
      });
    });

    it('detects differing App IDE counts before derived feature totals mask the conflict', async () => {
      const { send, find } = await loadWorker();
      const app = (count: number) => ({
        totals_by_ide: [makeIdeTotal('copilot_app', count)],
        totals_by_feature: [makeFeatureTotal('copilot_app', 5)],
      });
      await send({
        type: 'parseAndAggregate', id: 'app-counts',
        files: [metricFile('app.ndjson', app(2), app(7), { user_id: 2 })],
      });
      expect(find('parseAndAggregateResult')).toMatchObject({
        recordCount: 1,
        integrity: { conflictingRecords: 2, conflictingUserDays: 1, duplicateRecords: 0 },
        result: { users: { userSummaries: [{ user_id: 2 }] } },
      });
    });

    it('excludes duplicate user-days that differ only by the reported Copilot app version', async () => {
      const { send, find } = await loadWorker();
      const appTotals = {
        session_count: 1,
        request_count: 2,
        prompt_count: 3,
        token_usage: { output_tokens_sum: 4, prompt_tokens_sum: 5, avg_tokens_per_request: 4.5 },
      };
      await send({
        type: 'parseAndAggregate', id: 'app-version-conflict',
        files: [metricFile('app-versions.ndjson',
          { user_id: 1, totals_by_copilot_app: appTotals },
          {
            user_id: 1,
            totals_by_copilot_app: {
              ...appTotals,
              last_known_app_version: { app_version: '1.2.3', sampled_at: '2026-12-20T23:10:00Z' },
            },
          },
          { user_id: 2 },
        )],
      });

      expect(find('parseAndAggregateResult')).toMatchObject({
        recordCount: 1,
        integrity: { duplicateRecords: 0, conflictingRecords: 2, conflictingUserDays: 1 },
        result: { overview: { stats: { uniqueUsers: 1 } } },
      });
    });

    it('fails closed when the replay cannot recover the indexed records', async () => {
      const { send, find } = await loadWorker();
      const file = new File([], 'short.ndjson');
      vi.spyOn(file, 'stream')
        .mockReturnValueOnce(metricFile('first', {}, { user_id: 2 }).stream())
        .mockReturnValueOnce(metricFile('second', {}).stream());
      await send({ type: 'parseAndAggregate', id: 'short', files: [file] });
      expect(find('error')?.error).toContain('reread');
      expect(find('parseAndAggregateResult')).toBeUndefined();
      await send({ type: 'computeUserDetails', id: 'details', userId: 1 });
      expect(find('userDetailsResult')).toBeUndefined();
    });

    it('does not restore an in-flight upload after its replacement fails', async () => {
      const { send, find, responses } = await loadWorker();
      const previous = send({ type: 'parseAndAggregate', id: 'old', files: [metricFile('old.ndjson', {})] });
      await send({ type: 'parseAndAggregate', id: 'replacement', files: [metricFile('new.ndjson', { enterprise_id: '' })] });
      await previous;
      expect(find('parseAndAggregateResult')).toBeUndefined();
      await send({ type: 'computeUserDetails', id: 'after', userId: 1 });
      expect(responses.at(-1)).toMatchObject({ type: 'error', id: 'after' });
    });

    it.each([
      ['2026-06-01', '2026-06-02'],
      ['2026-06-02', '2026-06-01'],
    ])('uses both one-day reports for the profile and overview when %s comes before %s', async (first, second) => {
      const { send, find } = await loadWorker();
      const files = [first, second].map(day => metricFile(`${day}.ndjson`, {
        day, report_start_day: day, report_end_day: day,
        user_id: 7, user_initiated_interaction_count: 1,
      }));
      await send({ type: 'parseAndAggregate', id: 'reports', files });
      await send({ type: 'computeUserDetails', id: 'profile', userId: 7 });
      const metrics = find('parseAndAggregateResult')!.result;
      const userDetails = find('userDetailsResult')!.result!;
      const userSummary = metrics.users.userSummaries[0];
      const header = selectUserDetailsHeaderReadModel({
        userDetails, userSummary, userId: 7, userLogin: userSummary.user_login,
        interactionRank: { rank: 1, totalUsers: 1 },
      });
      expect(header).toMatchObject({ daysActive: 2, reportDays: 2, activeDaysPercent: 100 });
      const dates = ['2026-06-01', '2026-06-02'];
      expect(selectOverviewReadModel(metrics).header.days.map(day => day.date)).toEqual(dates);
      expect(userDetails).toMatchObject({ reportStartDay: dates[0], reportEndDay: dates[1] });
      expect(userDetails.activityCalendar.daily.map(day => day.day)).toEqual(dates);
      expect(userDetails.presentationSummary.clientActivity.dates).toEqual(dates);
      expect(userDetails.presentationSummary.modelActivity.dates).toEqual(dates);
    });

    it('returns reporting quality through worker parsing without exposing new profile projections', async () => {
      const { send, find } = await loadWorker();
      await send({
        type: 'parseAndAggregate',
        id: 'quality',
        files: [metricFile('quality.ndjson', {
          user_id: 7,
          day: '2026-11-02',
          report_start_day: '2026-11-01',
          report_end_day: '2026-11-03',
          client_telemetry_present: false,
          usage_metrics_requirements: { met: [], unmet: ['vscode/copilot-chat'], unknown: ['1.138.0:'] },
        })],
      });
      const result = find('parseAndAggregateResult');
      expect(result?.result.clients.reportingQuality).toMatchObject({
        summary: { missingTelemetryUsers: 1, belowMinimumUsers: 1 },
        components: [
          { component: 'vscode/copilot-chat', unmetUsers: 1, unknownUsers: 0 },
          { component: '1.138.0:', unmetUsers: 0, unknownUsers: 1 },
        ],
        affectedUsers: [{ userId: 7, missingTelemetryDays: 1, belowMinimumDays: 1 }],
      });
      expect(result?.result.clients.reportingQuality.daily.map(day => day.missingTelemetryUsers)).toEqual([null, 1, null]);
      await send({ type: 'computeUserDetails', id: 'quality-details', userId: 7 });
      expect(find('userDetailsResult')?.result).not.toHaveProperty('telemetryWarnings');
      expect(find('userDetailsResult')?.result).toMatchObject({
        reportingQuality: {
          uploadedDays: 1, telemetryReportedDays: 1, serverOnlyDays: 1,
          daily: [{
            telemetryStatus: 'missing',
            requirementCounts: { met: 0, unmet: 1, unknown: 1 },
            requirements: [
              { component: 'vscode/copilot-chat', status: 'unmet' },
              { component: '1.138.0:', status: 'unknown' },
            ],
          }],
        },
        days: [{
          client_telemetry_present: false,
          usage_metrics_requirements: { met: [], unmet: ['vscode/copilot-chat'], unknown: ['1.138.0:'] },
        }],
      });
      expect(find('error')).toBeUndefined();
    });

    it('returns client traffic through aggregation and on-demand detail messages', async () => {
      const { send, find } = await loadWorker();
      await send({
        type: 'parseAndAggregate',
        id: 'traffic',
        files: [metricFile('traffic.ndjson', {
          user_id: 1,
          totals_by_client: [{
            client: 'opencode',
            request_count: 2,
            session_count: 0,
            token_usage: { prompt_tokens_sum: 20, output_tokens_sum: 10, avg_tokens_per_request: 15 },
            totals_by_model: [{
              model: 'unknown',
              model_selection_mode: 'future_mode',
              request_count: 2,
              token_usage: { prompt_tokens_sum: 20, output_tokens_sum: 10, avg_tokens_per_request: 15 },
            }],
          }],
        })],
      });
      const result = find('parseAndAggregateResult');
      expect(result?.result.clients.traffic.summary).toMatchObject({
        recordCount: 1, reportedRecords: 1, activeUsers: 1,
        clients: [{ client: 'opencode', requestCount: 2, reportedSessionCount: 0 }],
      });
      await send({ type: 'computeUserDetails', id: 'details', userId: 1 });
      expect(find('userDetailsResult')?.result?.clientTraffic).toEqual(result?.result.clients.traffic);
      expect(find('error')).toBeUndefined();
    });

    it('loads the sample report with varied credits, App usage, client traffic, and recovery stories', async () => {
      const sample = readFileSync('public/data/sample-report.ndjson', 'utf8');
      const records = sample.trimEnd().split('\n').map(line => JSON.parse(line));
      const credits = records.map(record => record.ai_credits_used as number);
      expect(credits.every(value => Number.isFinite(value) && value >= 0)).toBe(true);
      expect(credits.some(value => value === 0)).toBe(true);
      expect(credits.filter(value => value > 0).length).toBeGreaterThan(records.length / 2);
      for (const phase of [0, 1, 2, 3]) {
        expect(records.some(record =>
          record.ai_adoption_phase?.phase_number === phase && record.ai_credits_used > 0
        )).toBe(true);
      }
      const median = (values: number[]) => {
        const sorted = [...values].sort((a, b) => a - b);
        expect(sorted.length).toBeGreaterThan(0);
        return sorted[Math.floor(sorted.length / 2)];
      };
      const medianCredits = (predicate: (record: typeof records[number]) => boolean) =>
        median(records.filter(predicate).map(record => record.ai_credits_used as number));
      const lowActivity = medianCredits(record =>
        record.user_initiated_interaction_count > 0 && record.user_initiated_interaction_count < 10
      );
      const mediumActivity = medianCredits(record =>
        record.user_initiated_interaction_count >= 10 && record.user_initiated_interaction_count < 50
      );
      const highActivity = medianCredits(record => record.user_initiated_interaction_count >= 50);
      expect(mediumActivity).toBeGreaterThan(lowActivity);
      expect(highActivity).toBeGreaterThan(mediumActivity);
      expect(medianCredits(record => record.loc_added_sum >= 100))
        .toBeGreaterThan(medianCredits(record => record.loc_added_sum <= 0));

      const { send, find, responses } = await loadWorker();
      await send({
        type: 'parseAndAggregate',
        id: 'sample',
        files: [createChunkedFile([sample], 'sample-report.ndjson')],
      });

      const result = find('parseAndAggregateResult');
      expect(result).toMatchObject({ recordCount: records.length, errors: [] });
      const dailyCredits = result?.result.ai.dailyAiCreditsData ?? [];
      const reportDays = [...new Set(records.map(record => record.day))].sort();
      expect(dailyCredits).toHaveLength(28);
      expect(reportDays).toHaveLength(28);
      expect(reportDays[0]).toBe('2026-11-18');
      expect(reportDays.at(-1)).toBe('2026-12-15');
      expect(dailyCredits.every(day => day.aiCreditsUsed > 0 && day.users > 0)).toBe(true);
      expect(dailyCredits.reduce((total, day) => total + day.aiCreditsUsed, 0))
        .toBeCloseTo(credits.reduce((total, value) => total + value, 0), 5);

      const appRecords = records.filter(record => record.used_copilot_app);
      expect(new Set(appRecords.map(record => record.user_id)).size).toBeGreaterThan(50);
      expect(result?.result.copilotApp.dailyAppSessionData.reduce((total, day) =>
        total + day.sessionCount, 0
      )).toBe(appRecords.reduce((total, record) =>
        total + record.totals_by_copilot_app.session_count, 0
      ));
      expect(result?.result.clients.traffic.summary.reportedRecords)
        .toBeLessThan(records.length);
      expect(records.some(record => record.totals_by_client?.length === 0)).toBe(true);
      expect(result?.result.clients.traffic.summary.clients.length).toBeGreaterThan(10);
      expect(result?.result.models.selectionModeRequests.modes.every(mode =>
        mode.categories.some(category => category.requestCount > 0)
      )).toBe(true);
      const fusionTiers = result?.result.models.selectionModeRequests.fusionTiers ?? [];
      expect(fusionTiers.map(tier => tier.tier)).toEqual(['fusion_standard', 'fusion_high', 'fusion_max']);
      for (const { models } of fusionTiers) {
        expect(models.length).toBeGreaterThanOrEqual(5);
        const total = models.reduce((sum, model) => sum + model.requestCount, 0);
        expect(models.at(-1)?.requestCount).toBeGreaterThan(total * 0.05);
        expect(models[0].requestCount).toBeLessThan(total * 0.5);
      }
      expect(result?.result.ai.aiAdoptionPhaseVersions).toEqual(['v2']);
      expect(result?.result.impact.pullRequestSummary.mergedCreatedByCopilot).toBeGreaterThan(0);
      expect(result?.result.impact.pullRequestSummary.mergedReviewedByCopilot).toBeGreaterThan(0);
      for (const record of records) {
        for (const client of record.totals_by_client ?? []) {
          expect(client.totals_by_model.reduce((total: number, model: { request_count: number }) =>
            total + model.request_count, 0
          )).toBe(client.request_count);
          for (const model of client.totals_by_model) {
            if (model.request_count === 0) {
              expect(model.token_usage.output_tokens_sum).toBe(0);
              expect(model.token_usage.prompt_tokens_sum).toBe(0);
            }
          }
        }
      }

      await send({ type: 'computeUserDetails', id: 'app-story', userId: 429 });
      const appDetails = find('userDetailsResult')?.result;
      expect(appDetails?.dailyCopilotAppImpact.some(day => day.locAdded > 0)).toBe(true);
      expect(appDetails?.clientTraffic.summary.clients.some(client =>
        client.client === 'github_app' && client.requestCount > 0
      )).toBe(true);

      const recovery = result?.result.clients.reportingQuality.affectedUsers
        .find(user => user.userId === 314);
      expect(recovery?.missingTelemetryDays).toBeGreaterThan(0);
      expect(recovery?.lastMissingTelemetryDay
        && recovery.lastMissingTelemetryDay < '2026-11-29').toBe(true);
      expect(recovery?.lastBelowMinimumDay
        && recovery.lastBelowMinimumDay < '2026-12-03').toBe(true);

      await send({ type: 'computeUserDetails', id: 'cli-story', userId: 117 });
      await send({ type: 'computeUserDetails', id: 'multi-story', userId: 358 });
      await send({ type: 'computeUserDetails', id: 'recovery-story', userId: 314 });
      const stories = responses.filter((response): response is ResponseOf<'userDetailsResult'> =>
        response.type === 'userDetailsResult'
      );
      const cliDetails = stories.find(response => response.id === 'cli-story')?.result;
      expect(cliDetails?.cliCustomizations.every(category => category.items.length > 0)).toBe(true);
      const multiDetails = stories.find(response => response.id === 'multi-story')?.result;
      expect(multiDetails?.clientTraffic.summary.clients.length).toBeGreaterThan(4);
      const recoveryDetails = stories.find(response => response.id === 'recovery-story')?.result;
      expect(recoveryDetails?.reportingQuality.daily.some(day =>
        day.day >= '2026-12-03'
        && day.telemetryStatus === 'received'
        && day.requirementCounts?.unmet === 0
      )).toBe(true);
      expect(find('error')).toBeUndefined();
    });

    it('accepts name-only customization entries and retains unavailable counts in user details', async () => {
      const { send, find } = await loadWorker();
      await send({
        type: 'parseAndAggregate',
        id: 'name-only',
        files: [metricFile('customizations.ndjson', {
          user_id: 42,
          totals_by_custom_agent: [{ custom_agent: 'other' }],
          distinct_custom_agent_use_count: 2,
        })],
      });
      expect(find('error')).toBeUndefined();
      expect(find('parseAndAggregateResult')).toMatchObject({ recordCount: 1, errors: [] });
      await send({ type: 'computeUserDetails', id: 'details', userId: 42 });
      const details = find('userDetailsResult')?.result;
      expect(details?.cliCustomizations[1]).toMatchObject({
        summedDailyDistinctItems: 2,
        observedInteractions: null,
        legacyEntryCount: 0,
        items: [{ name: 'other', interactionCount: null, daysInvoked: null, averagePerDay: null }],
      });
      expect(details?.days[0].cliCustomizations?.[1]).toMatchObject({
        distinctItems: 2,
        observedInteractions: null,
        items: [{ name: 'other', interactionCount: null, daysInvoked: null, averagePerDay: null }],
      });
    });

    it('posts progress then an aggregated result tagged with the request id', async () => {
      const { responses, send } = await loadWorker();

      await send({
        type: 'parseAndAggregate',
        id: 'parse-1',
        files: [
          metricFile('first.ndjson', { user_id: 1, user_login: 'octocat_acme' }),
          metricFile('second.ndjson', { user_id: 2, user_login: 'hubot_acme' }),
        ],
      });

      expect(responses.map(response => response.type)).toEqual([
        'parseProgress',
        'parseProgress',
        'parseAndAggregateResult',
      ]);
      expect(responses[0]).toEqual({
        type: 'parseProgress',
        id: 'parse-1',
        progress: { currentFile: 1, totalFiles: 2, fileName: 'first.ndjson', recordsProcessed: 1 },
      });
      const result = responses[2] as ResponseOf<'parseAndAggregateResult'>;
      expect(result).toMatchObject({ id: 'parse-1', recordCount: 2, enterpriseName: 'acme', errors: [] });
      expect(result.result.overview.stats.uniqueUsers).toBe(2);
      expect(result).not.toHaveProperty('metrics');
      expect(result.result).not.toHaveProperty('rawMetrics');
    });

    it('aggregates only valid rows and reports skipped telemetry without sending the input', async () => {
      const { send, find, responses } = await loadWorker();
      const bad = { ...makeMetric(), user_login: 'private-login', client_telemetry_present: 'private-value' };
      await send({
        type: 'parseAndAggregate', id: 'mixed',
        files: [createChunkedFile([`${JSON.stringify(makeMetric())}\n${JSON.stringify(bad)}`])],
      });
      expect(find('parseAndAggregateResult')).toMatchObject({
        recordCount: 1,
        errors: [],
        diagnostics: {
          acceptedCount: 1, rejectedCount: 1,
          examples: [{
            fileIndex: 1, fileName: 'metrics.ndjson', lineNumber: 2, code: 'invalid_client_telemetry_present',
          }],
        },
      });
      expect(JSON.stringify(responses)).not.toContain('private-');
    });

    it('skips wrong-typed root and breakdown counts before aggregating valid user-days', async () => {
      const { send, find, responses } = await loadWorker();
      const first = makeMetric({ user_initiated_interaction_count: 5 });
      const second = { ...first, day: '2024-01-16' };
      const wrongCounts = {
        user_initiated_interaction_count: '5',
        code_generation_activity_count: '5',
        code_acceptance_activity_count: '5',
        loc_added_sum: '5',
        loc_deleted_sum: '5',
        loc_suggested_to_add_sum: '5',
        loc_suggested_to_delete_sum: '5',
      };
      const rows = [
        { ...first, ...wrongCounts, user_id: 2, user_login: 'private-login' },
        { ...second, ...wrongCounts, user_id: 2, user_login: 'private-login' },
        { ...first, user_id: 3, totals_by_ide: [{ ...makeIdeTotal('vscode'), loc_added_sum: 'private-value' }] },
        first,
        second,
      ];
      await send({
        type: 'parseAndAggregate', id: 'invalid-counts',
        files: [createChunkedFile(rows.map(row => `${JSON.stringify(row)}\n`))],
      });
      expect(find('parseAndAggregateResult')).toMatchObject({
        recordCount: 2,
        diagnostics: {
          acceptedCount: 2, rejectedCount: 3,
          examples: [1, 2, 3].map(lineNumber => ({
            fileIndex: 1, fileName: 'metrics.ndjson', lineNumber, code: 'invalid_core_counts',
          })),
        },
        result: { users: { userSummaries: [{ total_user_initiated_interactions: 10 }] } },
      });
      expect(JSON.stringify(responses)).not.toContain('private-');
    });

    it('retains all-invalid diagnostics even alongside a failed read, without keeping profile data', async () => {
      const { send, find, responses } = await loadWorker();
      await send({
        type: 'parseAndAggregate', id: 'invalid',
        files: [
          createFailingFile('broken.ndjson', new Error('read failed')),
          createChunkedFile(['\nprivate-syntax-error']),
        ],
      });
      expect(find('parseAndAggregateResult')).toMatchObject({
        recordCount: 0,
        errors: [{ fileIndex: 1, fileName: 'broken.ndjson', error: 'read failed' }],
        diagnostics: {
          acceptedCount: 0, rejectedCount: 1,
          examples: [{ fileIndex: 2, fileName: 'metrics.ndjson', lineNumber: 2, code: 'invalid_json' }],
        },
      });
      expect(JSON.stringify(responses)).not.toContain('private-syntax-error');
      await send({ type: 'computeUserDetails', id: 'no-data', userId: 1 });
      expect(responses.at(-1)).toMatchObject({ type: 'error', id: 'no-data' });
    });

    it('keeps aggregation exceptions fatal without exposing their input', async () => {
      const { send, find } = await loadWorker();
      const aggregator = await import('../../domain/metricsAggregator');
      vi.spyOn(aggregator, 'accumulateMetrics').mockImplementation(() => {
        throw new Error('private-input');
      });
      await send({ type: 'parseAndAggregate', id: 'fatal', files: [metricFile('good.ndjson', {})] });
      expect(find('parseAndAggregateResult')).toBeUndefined();
      expect(find('error')?.error).toContain('Could not aggregate');
      expect(find('error')?.error).not.toContain('private-input');
    });

    it('returns per-file errors alongside the result when some files fail', async () => {
      const { send, find } = await loadWorker();

      await send({
        type: 'parseAndAggregate',
        id: 'partial',
        files: [
          metricFile('good.ndjson', {}),
          createFailingFile('bad.ndjson', new Error('bad file stream')),
        ],
      });

      expect(find('parseAndAggregateResult')).toMatchObject({
        id: 'partial',
        recordCount: 1,
        errors: [{ fileIndex: 2, fileName: 'bad.ndjson', error: 'bad file stream' }],
      });
    });

    it('posts an error instead of a result when every file fails', async () => {
      const { responses, send, find } = await loadWorker();

      await send({
        type: 'parseAndAggregate',
        id: 'all-failed',
        files: [createFailingFile('bad.ndjson', new Error('bad file stream'))],
      });

      expect(find('parseAndAggregateResult')).toBeUndefined();
      expect(responses.at(-1)).toMatchObject({ type: 'error', id: 'all-failed' });
    });
  });

  describe('computeUserDetails', () => {
    it('memoizes only the last user and invalidates the response on a new upload', async () => {
      const { send, responses } = await loadWorker();
      const calculators = await import('../../domain/calculators');
      const compute = vi.spyOn(calculators, 'computeSingleUserDetailedMetrics');
      await send({
        type: 'parseAndAggregate',
        id: 'initial',
        files: [metricFile('initial.ndjson',
          { user_id: 1, ai_credits_used: 3 },
          { user_id: 2 },
        )],
      });
      await send({ type: 'computeUserDetails', id: 'first', userId: 1 });
      await send({ type: 'computeUserDetails', id: 'repeat', userId: 1 });
      expect(compute).toHaveBeenCalledTimes(1);
      await send({ type: 'computeUserDetails', id: 'other', userId: 2 });
      await send({ type: 'computeUserDetails', id: 'return', userId: 1 });
      expect(compute).toHaveBeenCalledTimes(3);

      await send({
        type: 'parseAndAggregate',
        id: 'replacement',
        files: [metricFile('replacement.ndjson', { user_id: 1, ai_credits_used: 7 })],
      });
      await send({ type: 'computeUserDetails', id: 'updated', userId: 1 });
      expect(compute).toHaveBeenCalledTimes(4);
      expect(responses.at(-1)).toMatchObject({
        type: 'userDetailsResult',
        id: 'updated',
        result: { total_ai_credits_used: 7 },
      });

      await send({
        type: 'parseAndAggregate',
        id: 'failure',
        files: [createFailingFile('failure.ndjson', new Error('unreadable'))],
      });
      await send({ type: 'computeUserDetails', id: 'after-failure', userId: 1 });
      expect(responses.at(-1)).toMatchObject({ type: 'error', id: 'after-failure' });
    });

    it('rejects requests until parse-and-aggregate has retained an accumulator', async () => {
      const { responses, send } = await loadWorker();

      await send({ type: 'computeUserDetails', id: 'details-before-aggregation', userId: 1 });

      expect(responses).toEqual([
        {
          type: 'error',
          id: 'details-before-aggregation',
          error: 'No aggregation data available. Aggregate metrics first.',
        },
      ]);
    });

    it('serves details for the requested user from the retained accumulator', async () => {
      const { responses, send } = await loadWorker();
      await send({
        type: 'parseAndAggregate',
        id: 'parse',
        files: [metricFile('metrics.ndjson',
          { user_id: 42, user_initiated_interaction_count: 12, ai_credits_used: 3.5 },
          { user_id: 7, user_initiated_interaction_count: 1 },
        )],
      });
      responses.length = 0;

      await send({ type: 'computeUserDetails', id: 'details-1', userId: 42 });

      expect(responses).toHaveLength(1);
      expect(responses[0]).toMatchObject({ type: 'userDetailsResult', id: 'details-1' });
      const details = (responses[0] as ResponseOf<'userDetailsResult'>).result;
      expect(details?.total_ai_credits_used).toBe(3.5);
      expect(details?.days.map(day => day.user_initiated_interaction_count)).toEqual([12]);
    });
  });

  describe('unknown requests', () => {
    it('answers an unknown request type carrying an id with an error', async () => {
      const { responses, send } = await loadWorker();

      await send({ type: 'unexpected', id: 'unknown-1' } as unknown as WorkerRequest);

      expect(responses).toEqual([
        { type: 'error', id: 'unknown-1', error: "Unknown request type 'unexpected'" },
      ]);
    });
  });
});

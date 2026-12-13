import { accumulateReportWindow } from '../domain/calculators/statsCalculator';
import { consumeMultipleMetricsStreams, MetricsImportError, replayMetricsStreams, type MultiFileProgress } from './metricsFileParser';
import type { CopilotMetrics, ReportWindow } from '../types/metrics';

export interface DatasetIntegrity {
  duplicateRecords: number;
  conflictingRecords: number;
  conflictingUserDays: number;
}

interface RepeatedDay extends ReportWindow {
  fingerprint?: Uint8Array;
  conflict: boolean;
  count: number;
}

function userDayKey(metric: CopilotMetrics): string {
  if (!Number.isSafeInteger(metric.user_id) || typeof metric.day !== 'string' || !metric.day.trim()) {
    throw new MetricsImportError('Cannot identify a user-day. Upload records with a numeric user_id and a day.');
  }
  return `${metric.user_id}:${metric.day}`;
}

const encoder = new TextEncoder();

async function fingerprint(acceptedLine: string): Promise<Uint8Array> {
  if (!crypto.subtle) {
    throw new MetricsImportError('Comparing repeated user-days requires HTTPS or localhost.');
  }
  // Compare reported fields of accepted rows, not derived values: parser
  // normalization can overwrite App IDE counts with feature totals.
  const payload: Record<string, unknown> = JSON.parse(acceptedLine);
  delete payload.enterprise_id;
  delete payload.report_start_day;
  delete payload.report_end_day;
  const canonical = JSON.stringify(payload, (_, value: unknown) => {
    if (!value || typeof value !== 'object' || Array.isArray(value)) return value;
    return Object.fromEntries(Object.entries(value).sort(([a], [b]) => a < b ? -1 : a > b ? 1 : 0));
  });
  return new Uint8Array(await crypto.subtle.digest('SHA-256', encoder.encode(canonical)));
}

export async function consumeDataset(
  files: File[],
  accept: (metric: CopilotMetrics) => void,
  onProgress: (progress: MultiFileProgress) => void
) {
  const fileCounts = files.map(() => 0);
  const pending = new Set<string>();
  const repeated = new Map<string, RepeatedDay>();
  let enterpriseId: string | undefined;
  const parsed = await consumeMultipleMetricsStreams(files, (metric, fileIndex) => {
    const id = typeof metric.enterprise_id === 'string' ? metric.enterprise_id.trim() : '';
    if (!id) {
      throw new MetricsImportError('A record is missing its enterprise_id. Upload reports with an enterprise ID on every record.');
    }
    if (enterpriseId && id !== enterpriseId) {
      throw new MetricsImportError('The reports contain different enterprise_id values. Upload one enterprise at a time.');
    }
    enterpriseId = id;
    const key = userDayKey(metric);
    if (pending.has(key)) {
      const group = repeated.get(key);
      if (group) group.count++;
      else repeated.set(key, { count: 2, conflict: false, reportStartDay: '', reportEndDay: '' });
    }
    pending.add(key);
    fileCounts[fileIndex]++;
  }, onProgress);

  const integrity: DatasetIntegrity = { duplicateRecords: 0, conflictingRecords: 0, conflictingUserDays: 0 };
  // Resolve repeats before emitting anything. Admitting the last copy instead
  // of the first would change first-seen logins, labels and tie ordering.
  if (repeated.size) {
    await replayMetricsStreams(files, fileCounts, async (metric, line) => {
      const group = repeated.get(userDayKey(metric));
      if (!group || group.conflict) return;
      accumulateReportWindow(group, metric);
      const digest = await fingerprint(line);
      if (!group.fingerprint) group.fingerprint = digest;
      else group.conflict = !group.fingerprint.every((byte, index) => byte === digest[index]);
    });
  }

  const changedMessage = 'The metrics changed during upload. Select the files again.';
  await replayMetricsStreams(files, fileCounts, metric => {
    if (metric.enterprise_id?.trim() !== enterpriseId) throw new MetricsImportError(changedMessage);
    const key = userDayKey(metric);
    if (!pending.delete(key)) return;
    const group = repeated.get(key);
    if (!group) {
      accept(metric);
    } else if (group.conflict) {
      integrity.conflictingRecords += group.count;
      integrity.conflictingUserDays++;
    } else {
      integrity.duplicateRecords += group.count - 1;
      accept({ ...metric, report_start_day: group.reportStartDay, report_end_day: group.reportEndDay });
    }
  });
  if (pending.size) throw new MetricsImportError(changedMessage);
  if (integrity.conflictingRecords && integrity.conflictingRecords === parsed.recordCount) {
    throw new MetricsImportError('All user-days had conflicting records. Upload one consistent record per user and day.');
  }
  return { ...parsed, integrity };
}

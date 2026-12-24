'use client';

import { useCallback } from 'react';
import type { ImportDiagnostics, MetricRejectionCode } from '../types/importDiagnostics';
import type { MultiFileProgress, ParseAndAggregateResult } from '../workers/metricsWorkerClient';
import { useMetricsWorker } from '../state/MetricsWorkerContext';
import { useMetrics } from '../components/MetricsContext';
import { useNavigation } from '../state/NavigationContext';
import { getBasePath } from '../utils/basePath';

const MAX_ERROR_DETAILS_TO_DISPLAY = 3;

const rejectionReasons: Record<MetricRejectionCode, string> = {
  invalid_json: 'Expected valid JSON on one line',
  not_an_object: 'Expected one JSON object per line',
  invalid_client_telemetry_present: 'client_telemetry_present must be true, false or null',
  invalid_usage_metrics_requirements: 'usage_metrics_requirements must contain met, unmet and unknown string arrays',
  invalid_totals_by_client: 'Check client and model entries, counts and token totals in totals_by_client',
  deprecated_loc_fields: 'Replace deprecated LOC fields with the current user-level export format',
  missing_loc_fields: 'Missing required LOC fields; use the current user-level export',
  invalid_core_counts: 'Required activity counts must be present, and activity and LOC counts must be finite numbers',
  invalid_ai_credits_used: 'ai_credits_used must be a finite number or null',
  invalid_record_shape: 'Check nested fields against the user-level export format',
};

function formatRejectedRecords({ acceptedCount, rejectedCount, examples }: ImportDiagnostics): string {
  const details = examples.map(({ fileIndex, fileName, lineNumber, code }) => {
    const location = lineNumber === undefined ? fileName : `${fileName} line ${lineNumber}`;
    return `File ${fileIndex}, ${location}: ${rejectionReasons[code]}`;
  });
  const more = rejectedCount - examples.length;
  const suffix = more > 0 ? ` (+${more} more)` : '';
  return `Records parsed successfully: ${acceptedCount}. Invalid records skipped: ${rejectedCount}. ${details.join(' • ')}${suffix}.`;
}

interface UseFileUploadReturn {
  handleFileUpload: (event: React.ChangeEvent<HTMLInputElement>) => Promise<void>;
  handleSampleLoad: () => Promise<void>;
  isLoading: boolean;
  error: string | null;
  uploadProgress: MultiFileProgress | null;
}

async function fetchSample(): Promise<File[]> {
  const response = await fetch(`${getBasePath()}/data/sample-report.ndjson`);
  if (!response.ok) throw new Error('Failed to load sample report');
  const blob = await response.blob();
  return [new File([blob], 'sample-report.ndjson', { type: 'application/x-ndjson' })];
}

export function useFileUpload(): UseFileUploadReturn {
  const metricsWorker = useMetricsWorker();
  const { isLoading, error, uploadProgress, beginUpload } = useMetrics();
  const { openReport, forgetReport } = useNavigation();

  const load = useCallback(async (source: File[] | 'sample') => {
    const upload = beginUpload();
    forgetReport();
    try {
      const files = source === 'sample' ? await fetchSample() : source;
      if (!upload.isCurrent()) return;
      const unsupported = files.find(file => !/\.(ndjson|json)$/i.test(file.name));
      if (unsupported) {
        upload.fail(`Unsupported file type: ${unsupported.name}. Please upload .ndjson or .json files.`);
        return;
      }

      const response = await metricsWorker.parseAndAggregate(files, upload.progress);
      if (!upload.isCurrent()) return;
      const reportId = upload.succeed({
        aggregatedMetrics: response.result,
        enterpriseName: response.enterpriseName,
        filename: files.length === 1 ? files[0].name : `${files.length} files`,
        recordCount: response.recordCount,
        warning: reportWarning(response),
      });
      if (reportId !== null) openReport(reportId);
    } catch (err) {
      const prefix = source === 'sample' ? 'Failed to load sample report' : 'Failed to parse files';
      upload.fail(`${prefix}: ${err instanceof Error ? err.message : 'Unknown error'}`);
    }
  }, [metricsWorker, beginUpload, openReport, forgetReport]);

  const handleFileUpload = useCallback(async (event: React.ChangeEvent<HTMLInputElement>) => {
    const fileList = event.target.files;
    if (!fileList || fileList.length === 0) return;

    const files = Array.from(fileList);
    event.target.value = '';
    return load(files);
  }, [load]);

  const handleSampleLoad = useCallback(() => load('sample'), [load]);

  return { handleFileUpload, handleSampleLoad, isLoading, error, uploadProgress };
}

function reportWarning({ recordCount, errors, diagnostics, integrity }: ParseAndAggregateResult) {
  const warnings: string[] = [];
  if (diagnostics.rejectedCount > 0) {
    warnings.push(formatRejectedRecords(diagnostics));
  }
  if (errors.length > 0) {
    const details = errors
      .slice(0, MAX_ERROR_DETAILS_TO_DISPLAY)
      .map(e => `${e.fileName}: ${e.error}`)
      .join(' • ');
    const suffix =
      errors.length > MAX_ERROR_DETAILS_TO_DISPLAY
        ? ` (+${errors.length - MAX_ERROR_DETAILS_TO_DISPLAY} more)`
        : '';
    warnings.push(`Some files failed to parse (${errors.length}): ${details}${suffix}`);
  }
  if (recordCount === 0) {
    throw new Error(warnings.length
      ? `No valid metrics found. ${warnings.join(' ')} Check the files and upload again.`
      : 'No metrics found in the uploaded files');
  }
  if (integrity.duplicateRecords) {
    const count = integrity.duplicateRecords;
    warnings.push(`Ignored ${count} duplicate record${count === 1 ? '' : 's'}.`);
  }
  if (integrity.conflictingUserDays) {
    const { conflictingRecords, conflictingUserDays } = integrity;
    warnings.push(`Excluded ${conflictingRecords} records for ${conflictingUserDays} conflicting user-day${conflictingUserDays === 1 ? '' : 's'}.`);
  }
  if (diagnostics.acceptedCount !== recordCount) {
    warnings.push(`User-days included: ${recordCount}.`);
  }
  return warnings.join(' ') || null;
}

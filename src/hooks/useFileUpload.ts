'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import type { ImportDiagnostics, MetricRejectionCode } from '../types/importDiagnostics';
import type { MultiFileProgress } from '../workers/metricsWorkerClient';
import { useMetricsWorker } from '../state/MetricsWorkerContext';
import { useMetrics } from '../components/MetricsContext';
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

export function useFileUpload(): UseFileUploadReturn {
  const [uploadProgress, setUploadProgress] = useState<MultiFileProgress | null>(null);
  const requestIdRef = useRef(0);
  const metricsWorker = useMetricsWorker();
  const {
    isLoading,
    error,
    setAggregatedMetrics,
    setEnterpriseName,
    setFilename,
    setRecordCount,
    setIsLoading,
    setError,
    setWarning,
    resetMetrics,
  } = useMetrics();

  const processFiles = useCallback(async (files: File[], requestId: number) => {
    const response = await metricsWorker.parseAndAggregate(files, (progress) => {
      if (requestIdRef.current === requestId) {
        setUploadProgress(progress);
      }
    });
    const { result, enterpriseName, recordCount, errors, diagnostics, integrity } = response;
    if (requestIdRef.current !== requestId) return;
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
    setWarning(warnings.join(' ') || null);
    setError(null);
    setEnterpriseName(enterpriseName);
    setFilename(files.length === 1 ? files[0].name : `${files.length} files`);
    setRecordCount(recordCount);
    setAggregatedMetrics(result);
  }, [metricsWorker, setAggregatedMetrics, setEnterpriseName, setFilename, setRecordCount, setUploadProgress, setError, setWarning]);

  useEffect(() => {
    return () => {
      requestIdRef.current++;
    };
  }, []);

  const handleFileUpload = useCallback(async (event: React.ChangeEvent<HTMLInputElement>) => {
    const fileList = event.target.files;
    if (!fileList || fileList.length === 0) return;

    const files = Array.from(fileList);
    event.target.value = '';
    
    for (const file of files) {
      const lowerName = file.name.toLowerCase();
      if (!lowerName.endsWith('.ndjson') && !lowerName.endsWith('.json')) {
        requestIdRef.current++;
        metricsWorker.reset();
        setIsLoading(false);
        setUploadProgress(null);
        setWarning(null);
        setError(`Unsupported file type: ${file.name}. Please upload .ndjson or .json files.`);
        return;
      }
    }

    const requestId = ++requestIdRef.current;
    metricsWorker.reset();
    resetMetrics();
    setIsLoading(true);
    setUploadProgress(null);

    try {
      await processFiles(files, requestId);
    } catch (err) {
      if (requestIdRef.current === requestId) {
        setError(`Failed to parse files: ${err instanceof Error ? err.message : 'Unknown error'}`);
      }
    } finally {
      if (requestIdRef.current === requestId) {
        setIsLoading(false);
        setUploadProgress(null);
      }
    }
  }, [metricsWorker, processFiles, resetMetrics, setIsLoading, setError, setWarning, setUploadProgress]);

  const handleSampleLoad = useCallback(async () => {
    const requestId = ++requestIdRef.current;
    metricsWorker.reset();
    resetMetrics();
    setIsLoading(true);
    setUploadProgress(null);

    try {
      const response = await fetch(`${getBasePath()}/data/sample-report.ndjson`);
      if (!response.ok) {
        throw new Error('Failed to load sample report');
      }
      
      const blob = await response.blob();
      if (requestIdRef.current !== requestId) return;

      const file = new File([blob], 'sample-report.ndjson', { type: 'application/x-ndjson' });
      
      await processFiles([file], requestId);
    } catch (err) {
      if (requestIdRef.current === requestId) {
        setError(`Failed to load sample report: ${err instanceof Error ? err.message : 'Unknown error'}`);
      }
    } finally {
      if (requestIdRef.current === requestId) {
        setIsLoading(false);
        setUploadProgress(null);
      }
    }
  }, [metricsWorker, processFiles, resetMetrics, setIsLoading, setError, setWarning, setUploadProgress]);

  return {
    handleFileUpload,
    handleSampleLoad,
    isLoading,
    error,
    uploadProgress,
  };
}

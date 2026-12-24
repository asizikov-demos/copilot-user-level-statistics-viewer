'use client';

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useMetricsWorker } from '../state/MetricsWorkerContext';
import type { AggregatedMetrics } from '../types/aggregatedMetrics';
import type { MultiFileProgress } from '../workers/metricsWorkerClient';
import { createReportId } from '../state/navigation/reportHistory';

interface ReportData {
  aggregatedMetrics: AggregatedMetrics;
  enterpriseName: string | null;
  filename: string;
  recordCount: number;
  warning: string | null;
}

interface Report extends ReportData {
  /** Random per upload, so history entries of an earlier report never match it. */
  id: number;
}

type Dataset =
  | { status: 'empty' }
  | { status: 'loading'; progress: MultiFileProgress | null }
  | { status: 'failed'; error: string }
  | { status: 'ready' | 'detailsLost'; report: Report; isWarningDismissed: boolean };

function useDataset() {
  const worker = useMetricsWorker();
  const generation = useRef(0);
  const [state, setState] = useState<Dataset>({ status: 'empty' });

  useEffect(() => {
    const unsubscribe = worker.onCrash(() => {
      generation.current++;
      setState(previous => {
        if (previous.status === 'ready') return { ...previous, status: 'detailsLost' };
        if (previous.status === 'loading') {
          return { status: 'failed', error: 'Metrics processing stopped unexpectedly. Upload the files or load the sample again.' };
        }
        return previous;
      });
    });
    return () => {
      generation.current++;
      unsubscribe();
    };
  }, [worker]);

  const resetMetrics = useCallback(() => {
    generation.current++;
    worker.reset();
    setState({ status: 'empty' });
  }, [worker]);

  const beginUpload = useCallback(() => {
    const id = ++generation.current;
    worker.reset();
    setState({ status: 'loading', progress: null });

    const isCurrent = () => generation.current === id;
    const transition = (next: Dataset) => {
      if (!isCurrent()) return;
      if (next.status !== 'loading') generation.current++;
      setState(next);
    };
    return {
      isCurrent,
      progress: (progress: MultiFileProgress) => transition({ status: 'loading', progress }),
      /** Returns the new report's ID, or null when a newer upload or reset superseded this one. */
      succeed: (report: ReportData): number | null => {
        if (!isCurrent()) return null;
        const id = createReportId();
        transition({ status: 'ready', report: { ...report, id }, isWarningDismissed: false });
        return id;
      },
      fail: (error: string) => transition({ status: 'failed', error }),
    };
  }, [worker]);

  const dismissWarning = useCallback(() => {
    setState(previous => 'report' in previous && previous.report.warning
      ? { ...previous, isWarningDismissed: true }
      : previous);
  }, []);

  return useMemo(() => {
    const report = 'report' in state ? state.report : null;
    return {
      status: state.status,
      hasData: report !== null,
      reportId: report?.id ?? null,
      aggregatedMetrics: report?.aggregatedMetrics ?? null,
      enterpriseName: report?.enterpriseName ?? null,
      filename: report?.filename ?? null,
      recordCount: report?.recordCount ?? null,
      warning: report?.warning ?? null,
      isWarningDismissed: 'report' in state && state.isWarningDismissed,
      isLoading: state.status === 'loading',
      uploadProgress: state.status === 'loading' ? state.progress : null,
      error: state.status === 'failed' ? state.error : null,
      beginUpload,
      resetMetrics,
      dismissWarning,
    };
  }, [state, beginUpload, resetMetrics, dismissWarning]);
}

const MetricsContext = createContext<ReturnType<typeof useDataset> | undefined>(undefined);

export function MetricsContextProvider({ children }: { children: ReactNode }) {
  const value = useDataset();
  return <MetricsContext.Provider value={value}>{children}</MetricsContext.Provider>;
}

export function useMetrics() {
  const ctx = useContext(MetricsContext);
  if (!ctx) {
    throw new Error('useMetrics must be used within a MetricsContextProvider');
  }
  return ctx;
}

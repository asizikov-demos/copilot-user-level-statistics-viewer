'use client';

import { useMetrics } from '../components/MetricsContext';
import { useNavigation } from '../state/NavigationContext';

/**
 * The current history entry shows the loaded report. Going Back to the uploader keeps
 * the report in memory, so this is false there even though the metrics are loaded.
 */
export function useIsReportShown(): boolean {
  const { reportId: loadedReportId } = useMetrics();
  const { reportId } = useNavigation();
  return loadedReportId !== null && loadedReportId === reportId;
}

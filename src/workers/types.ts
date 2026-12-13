import type { AggregatedMetrics, UserDetailedMetrics } from '../types/aggregatedMetrics';
import type { MultiFileProgress, MultiFileResult } from '../infra/metricsFileParser';
import type { DatasetIntegrity } from '../infra/datasetIntegrity';

export type WorkerRequest =
  | { type: 'parseAndAggregate'; id: string; files: File[] }
  | { type: 'computeUserDetails'; id: string; userId: number };

export type WorkerParseAndAggregateResult = {
  enterpriseName: string | null;
  recordCount: number;
  errors: MultiFileResult['errors'];
  diagnostics: MultiFileResult['diagnostics'];
  integrity: DatasetIntegrity;
};

export type WorkerResponse =
  | { type: 'parseProgress'; id: string; progress: MultiFileProgress }
  | ({ type: 'parseAndAggregateResult'; id: string; result: AggregatedMetrics } & WorkerParseAndAggregateResult)
  | { type: 'userDetailsResult'; id: string; result: UserDetailedMetrics | null }
  | { type: 'error'; id: string; error: string };

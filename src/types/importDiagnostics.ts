export type MetricRejectionCode =
  | 'invalid_json'
  | 'not_an_object'
  | 'invalid_client_telemetry_present'
  | 'invalid_usage_metrics_requirements'
  | 'invalid_totals_by_client'
  | 'deprecated_loc_fields'
  | 'missing_loc_fields'
  | 'invalid_core_counts'
  | 'invalid_ai_credits_used'
  | 'invalid_record_shape';

export interface ImportDiagnostics {
  acceptedCount: number;
  rejectedCount: number;
  examples: Array<{
    fileIndex: number;
    fileName: string;
    lineNumber?: number;
    code: MetricRejectionCode;
  }>;
}

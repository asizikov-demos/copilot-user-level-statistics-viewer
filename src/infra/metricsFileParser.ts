import { CopilotMetrics } from '../types/metrics';
import type { ImportDiagnostics, MetricRejectionCode } from '../types/importDiagnostics';
import { StringPool } from '../utils/stringPool';
import { consumeParsedMetricsFromLines } from '../domain/metricsParser';
import { flushNdjsonRemainder, splitNdjsonChunk, type NdjsonLine } from '../utils/ndjsonParser';

const MAX_REJECTION_EXAMPLES = 3;

async function processFileStream(
  file: File,
  onMetric: (metric: CopilotMetrics) => void,
  pool: StringPool,
  onChunkProcessed?: () => void,
  onRejected?: (code: MetricRejectionCode, lineNumber?: number) => void
): Promise<void> {
  const stream = file.stream();
  const reader = stream.getReader();
  const decoder = new TextDecoder('utf-8');
  let remainder = '';
  let nextLineNumber = 1;
  const consume = (lines: NdjsonLine[]) =>
    consumeParsedMetricsFromLines(lines, onMetric, pool, onRejected);

  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;

      const chunkResult = splitNdjsonChunk(decoder.decode(value, { stream: true }), remainder, nextLineNumber);
      remainder = chunkResult.remainder;
      nextLineNumber = chunkResult.nextLineNumber;

      consume(chunkResult.lines);
      onChunkProcessed?.();
    }

    // Flush the decoder to handle any remaining multi-byte UTF-8 sequences
    const finalChunkResult = splitNdjsonChunk(decoder.decode(), remainder, nextLineNumber);
    const flushed = consume(finalChunkResult.lines)
      + consume(flushNdjsonRemainder(finalChunkResult.remainder, finalChunkResult.nextLineNumber));
    if (flushed > 0) onChunkProcessed?.();
  } finally {
    reader.releaseLock();
  }
}

export async function parseMetricsStream(file: File, onProgress?: (count: number) => void): Promise<CopilotMetrics[]> {
  const metrics: CopilotMetrics[] = [];
  const pool = new StringPool();

  try {
    await processFileStream(file, metric => metrics.push(metric), pool, () => onProgress?.(metrics.length));
  } finally {
    pool.clear();
  }

  return metrics;
}

export interface MultiFileProgress {
  currentFile: number;
  totalFiles: number;
  fileName: string;
  recordsProcessed: number;
}

export interface MultiFileResult {
  metrics: CopilotMetrics[];
  errors: Array<{ fileIndex: number; fileName: string; error: string }>;
  diagnostics: ImportDiagnostics;
}

export async function parseMultipleMetricsStreams(
  files: File[],
  onProgress?: (progress: MultiFileProgress) => void
): Promise<MultiFileResult> {
  const allMetrics: CopilotMetrics[] = [];
  const { errors, diagnostics } = await consumeMultipleMetricsStreams(files, metric => allMetrics.push(metric), onProgress);
  return { metrics: allMetrics, errors, diagnostics };
}

class MetricConsumerError extends Error {
  constructor(readonly consumerError: unknown) {
    super('Metric consumer failed');
  }
}

export async function consumeMultipleMetricsStreams(
  files: File[],
  onMetric: (metric: CopilotMetrics) => void,
  onProgress?: (progress: MultiFileProgress) => void
): Promise<{ recordCount: number; errors: MultiFileResult['errors']; diagnostics: ImportDiagnostics }> {
  const errors: MultiFileResult['errors'] = [];
  const diagnostics: ImportDiagnostics = { acceptedCount: 0, rejectedCount: 0, examples: [] };
  const pool = new StringPool();

  try {
    for (let fileIndex = 0; fileIndex < files.length; fileIndex++) {
      const file = files[fileIndex];

      try {
        await processFileStream(
          file,
          metric => {
            try {
              onMetric(metric);
            } catch (error) {
              // Consumer failures are fatal, not recoverable file read errors.
              throw new MetricConsumerError(error);
            }
            diagnostics.acceptedCount++;
          },
          pool,
          () => onProgress?.({
            currentFile: fileIndex + 1,
            totalFiles: files.length,
            fileName: file.name,
            recordsProcessed: diagnostics.acceptedCount,
          }),
          (code, lineNumber) => {
            diagnostics.rejectedCount++;
            if (diagnostics.examples.length < MAX_REJECTION_EXAMPLES) {
              diagnostics.examples.push({ fileIndex: fileIndex + 1, fileName: file.name, lineNumber, code });
            }
          }
        );
      } catch (err) {
        if (err instanceof MetricConsumerError) throw err.consumerError;
        errors.push({
          fileIndex: fileIndex + 1,
          fileName: file.name,
          error: err instanceof Error ? err.message : 'Unknown error',
        });
      }
    }
  } finally {
    pool.clear();
  }

  return { recordCount: diagnostics.acceptedCount, errors, diagnostics };
}

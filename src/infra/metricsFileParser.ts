import { CopilotMetrics } from '../types/metrics';
import type { ImportDiagnostics, MetricRejectionCode } from '../types/importDiagnostics';
import { StringPool } from '../utils/stringPool';
import { consumeParsedMetricsFromLines, parseMetricsLine } from '../domain/metricsParser';
import { flushNdjsonRemainder, splitNdjsonChunk } from '../utils/ndjsonParser';

const MAX_REJECTION_EXAMPLES = 3;

// Only fixed, input-free import messages may cross the worker error boundary.
export class MetricsImportError extends Error {}

async function* readFileChunks(file: File) {
  const stream = file.stream();
  const reader = stream.getReader();
  const decoder = new TextDecoder('utf-8');
  let remainder = '';
  let nextLineNumber = 1;

  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;

      const chunkResult = splitNdjsonChunk(decoder.decode(value, { stream: true }), remainder, nextLineNumber);
      remainder = chunkResult.remainder;
      nextLineNumber = chunkResult.nextLineNumber;

      yield { lines: chunkResult.lines, final: false };
    }

    // Flush the decoder to handle any remaining multi-byte UTF-8 sequences
    const { lines, remainder: tail, nextLineNumber: lineNumber } =
      splitNdjsonChunk(decoder.decode(), remainder, nextLineNumber);
    lines.push(...flushNdjsonRemainder(tail, lineNumber));
    if (lines.length) yield { lines, final: true };
  } finally {
    reader.releaseLock();
  }
}

async function processFileStream(
  file: File,
  onMetric: (metric: CopilotMetrics) => void,
  pool: StringPool,
  onChunkProcessed?: () => void,
  onRejected?: (code: MetricRejectionCode, lineNumber?: number) => void
): Promise<void> {
  for await (const { lines, final } of readFileChunks(file)) {
    const count = consumeParsedMetricsFromLines(lines, onMetric, pool, onRejected);
    if (!final || count > 0) onChunkProcessed?.();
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
  onMetric: (metric: CopilotMetrics, fileIndex: number) => void,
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
              onMetric(metric, fileIndex);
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

// Replay only the parsed prefix of each immutable File, including partial reads.
// Unlike the initial scan, a short read here would invalidate the integrity index.
export async function replayMetricsStreams(
  files: File[],
  counts: readonly number[],
  onMetric: (metric: CopilotMetrics, line: string) => void | Promise<void>
): Promise<void> {
  const pool = new StringPool();
  try {
    for (const [index, file] of files.entries()) {
      let remaining = counts[index];
      if (!remaining) continue;
      chunks: for await (const { lines } of readFileChunks(file)) {
        for (const { line } of lines) {
          const metric = parseMetricsLine(line, pool);
          if (!metric) continue;
          const pending = onMetric(metric, line);
          if (pending) await pending;
          if (--remaining === 0) break chunks;
        }
      }
      if (remaining) throw new MetricsImportError('Could not reread all metrics. Select the files again.');
    }
  } finally {
    pool.clear();
  }
}

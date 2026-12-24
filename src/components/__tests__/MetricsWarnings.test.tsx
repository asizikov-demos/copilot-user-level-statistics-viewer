// @vitest-environment jsdom
import { act, fireEvent, render, screen, within } from '@testing-library/react';
import type { ChangeEvent } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { makeMetric } from '../../__tests__/factories/metrics';
import { aggregateMetrics } from '../../domain/metricsAggregator';
import { useFileUpload } from '../../hooks/useFileUpload';
import { selectExecutiveSummaryReadModel } from '../../read-models/overview';
import type { ParseAndAggregateResult } from '../../workers/metricsWorkerClient';
import { ExecutiveSummaryView } from '../features/executive-summary';
import { MetricsContextProvider, useMetrics } from '../MetricsContext';
import AppHeader from '../layout/AppHeader';
import { NavigationProvider } from '../../state/NavigationContext';

const worker = vi.hoisted(() => ({
  parseAndAggregate: vi.fn(),
  reset: vi.fn(),
  onCrash: vi.fn<(listener: () => void) => () => void>(() => vi.fn()),
}));

vi.mock('../../state/MetricsWorkerContext', () => ({
  useMetricsWorker: () => worker,
}));

const result = aggregateMetrics([makeMetric()]).aggregated;
const partialUpload: ParseAndAggregateResult = {
  result,
  enterpriseName: 'Acme',
  recordCount: 1,
  errors: [{ fileIndex: 2, fileName: 'broken.ndjson', error: 'read failed' }],
  diagnostics: {
    acceptedCount: 1, rejectedCount: 5,
    examples: [
      { fileIndex: 1, fileName: 'report.ndjson', lineNumber: 2, code: 'invalid_client_telemetry_present' },
      { fileIndex: 1, fileName: 'report.ndjson', lineNumber: 4, code: 'invalid_json' },
      { fileIndex: 1, fileName: 'report.ndjson', lineNumber: 5, code: 'missing_loc_fields' },
    ],
  },
  integrity: { duplicateRecords: 0, conflictingRecords: 0, conflictingUserDays: 0 },
};

let metrics: ReturnType<typeof useMetrics>;
let upload: ReturnType<typeof useFileUpload>;

function TestApp() {
  metrics = useMetrics();
  upload = useFileUpload();
  return (
    <>
      <AppHeader />
      {metrics.aggregatedMetrics && (
        <ExecutiveSummaryView
          model={selectExecutiveSummaryReadModel(metrics.aggregatedMetrics)}
          enterpriseName={metrics.enterpriseName}
          dataWarning={metrics.warning}
        />
      )}
    </>
  );
}

async function uploadFiles() {
  await upload.handleFileUpload({
    target: { files: [new File(['{}'], 'report.ndjson')] },
  } as unknown as ChangeEvent<HTMLInputElement>);
}

function bannerCount() {
  return document.querySelectorAll('[data-upload-warning]').length;
}

function reportLimitation() {
  return within(screen.getByRole('article')).queryByText('Upload limitation:')?.parentElement?.textContent;
}

function dismissBanner() {
  fireEvent.click(screen.getByRole('button', { name: /dismiss/i }));
}

beforeEach(async () => {
  vi.clearAllMocks();
  worker.parseAndAggregate.mockResolvedValue(partialUpload);
  render(<NavigationProvider><MetricsContextProvider><TestApp /></MetricsContextProvider></NavigationProvider>);
  await act(uploadFiles);
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('dataset transitions', () => {
  it('invalidates a pending sample fetch on reset before it can replace worker data', async () => {
    const response = Promise.withResolvers<Response>();
    vi.stubGlobal('fetch', vi.fn(() => response.promise));
    let pending!: Promise<void>;
    await act(async () => { pending = upload.handleSampleLoad(); });
    expect(metrics.status).toBe('loading');
    await act(async () => {
      metrics.resetMetrics();
      response.resolve(new Response('sample'));
      await pending;
    });
    expect(worker.parseAndAggregate).toHaveBeenCalledOnce();
    expect(metrics.status).toBe('empty');
    expect(metrics.error).toBeNull();
  });

  it('ignores late progress and failure after a sample replaces a file', async () => {
    const parse = Promise.withResolvers<ParseAndAggregateResult>();
    worker.parseAndAggregate.mockReturnValueOnce(parse.promise);
    let pending!: Promise<void>;
    await act(async () => { pending = uploadFiles(); });
    const progress = worker.parseAndAggregate.mock.calls[1][1];
    const update = { currentFile: 1, totalFiles: 1, fileName: 'report.ndjson', recordsProcessed: 7 };
    await act(async () => progress(update));
    expect(upload.uploadProgress).toEqual(update);
    vi.stubGlobal('fetch', vi.fn(async () => new Response('sample')));
    await act(upload.handleSampleLoad);
    await act(async () => {
      progress(update);
      parse.reject(new Error('late failure'));
      await pending;
    });
    expect(metrics).toMatchObject({ status: 'ready', filename: 'sample-report.ndjson', error: null, uploadProgress: null });
  });

  it('clears the previous report even when a replacement has an unsupported extension', async () => {
    const input = document.createElement('input');
    Object.defineProperty(input, 'files', { value: [new File([''], 'report.csv')] });
    await act(() => upload.handleFileUpload({ target: input } as ChangeEvent<HTMLInputElement>));
    expect(metrics).toMatchObject({
      status: 'failed', aggregatedMetrics: null, filename: null, enterpriseName: null,
      recordCount: null, warning: null, error: expect.stringContaining('Unsupported file type'),
    });
    expect(worker.parseAndAggregate).toHaveBeenCalledOnce();
  });

  it('keeps the same report and warning lifetime on idle loss until re-upload', async () => {
    dismissBanner();
    const warning = metrics.warning;
    await act(async () => worker.onCrash.mock.calls[0][0]());
    expect(metrics.status).toBe('detailsLost');
    expect(metrics.aggregatedMetrics).toBe(result);
    expect(metrics.isWarningDismissed).toBe(true);
    expect(reportLimitation()).toContain(warning);
    await act(uploadFiles);
    expect(metrics.status).toBe('ready');
    expect(bannerCount()).toBe(1);
  });

  it('fails a crashed import without surfacing worker exception text or accepting a late success', async () => {
    const parse = Promise.withResolvers<ParseAndAggregateResult>();
    worker.parseAndAggregate.mockReturnValueOnce(parse.promise);
    let pending!: Promise<void>;
    await act(async () => { pending = uploadFiles(); });
    await act(async () => {
      worker.onCrash.mock.calls[0][0]();
      parse.resolve(partialUpload);
      await pending;
    });
    expect(metrics.status).toBe('failed');
    expect(metrics.error).toContain('Upload the files');
    expect(metrics.aggregatedMetrics).toBeNull();
  });
});

describe('upload warning lifetime', () => {
  it('shows record and file issues together in the banner and printable limitation', () => {
    expect(metrics.recordCount).toBe(1);
    expect(metrics.error).toBeNull();
    const warning = metrics.warning;
    expect(warning).toContain('Records parsed successfully: 1. Invalid records skipped: 5.');
    expect(warning).toContain('report.ndjson line 2: client_telemetry_present must be true, false or null');
    expect(warning).toContain('(+2 more)');
    expect(warning).toContain('broken.ndjson: read failed');
    expect(document.querySelector('[data-upload-warning]')?.textContent).toContain(warning);
    expect(reportLimitation()).toContain(warning);
  });

  it('makes a record-only rejection visible and excludes raw parser details', async () => {
    worker.parseAndAggregate.mockResolvedValue({
      ...partialUpload, errors: [],
      diagnostics: {
        acceptedCount: 1, rejectedCount: 1,
        examples: [{
          fileIndex: 1, fileName: 'report.ndjson', lineNumber: 7, code: 'invalid_json',
          error: 'Unexpected token private-value', line: 'private-login',
        }],
      },
    });
    await act(uploadFiles);
    expect(bannerCount()).toBe(1);
    expect(reportLimitation()).toContain('report.ndjson line 7: Expected valid JSON on one line');
    expect(metrics.warning).not.toContain('private-');
  });

  it('shows actionable all-invalid feedback instead of opening an empty report', async () => {
    worker.parseAndAggregate.mockResolvedValue({
      ...partialUpload, recordCount: 0, errors: [],
      diagnostics: { ...partialUpload.diagnostics, acceptedCount: 0 },
    });
    await act(uploadFiles);
    expect(metrics.error).toContain('No valid metrics found');
    expect(metrics.error).toContain('Records parsed successfully: 0. Invalid records skipped: 5.');
    expect(metrics.error).toContain('report.ndjson line 2: client_telemetry_present');
    expect(metrics.error).toContain('upload again');
    expect(metrics.warning).toBeNull();
    expect(metrics.aggregatedMetrics).toBeNull();
    expect(metrics.isLoading).toBe(false);
  });

  it('combines integrity counts with file errors and clears the dataset on a fatal retry', async () => {
    worker.parseAndAggregate.mockResolvedValueOnce({
      ...partialUpload,
      diagnostics: { ...partialUpload.diagnostics, acceptedCount: 7 },
      integrity: { duplicateRecords: 1, conflictingRecords: 5, conflictingUserDays: 2 },
    });
    await act(uploadFiles);
    expect(metrics.warning).toContain('broken.ndjson');
    expect(metrics.warning).toContain('Records parsed successfully: 7. Invalid records skipped: 5.');
    expect(metrics.warning).toContain('User-days included: 1.');
    expect(metrics.warning).toContain('Ignored 1 duplicate record.');
    expect(metrics.warning).toContain('Excluded 5 records for 2 conflicting user-days.');
    expect(reportLimitation()).toContain(metrics.warning);
    worker.parseAndAggregate.mockRejectedValueOnce(new Error('Missing enterprise_id'));
    const input = document.createElement('input');
    input.type = 'file';
    Object.defineProperty(input, 'files', { value: [new File(['{}'], 'report.ndjson')] });
    const clear = vi.spyOn(input, 'value', 'set');
    await act(() => upload.handleFileUpload({ target: input } as ChangeEvent<HTMLInputElement>));
    expect(clear).toHaveBeenCalledWith('');
    expect(metrics.error).toContain('Missing enterprise_id');
    expect(metrics.warning).toBeNull();
    expect(metrics.aggregatedMetrics).toBeNull();
    expect(metrics.hasData).toBe(false);
  });

  it('dismisses the banner without removing the printable report limitation', async () => {
    const warning = metrics.warning;
    expect(bannerCount()).toBe(1);
    expect(reportLimitation()).toContain(warning);

    dismissBanner();

    expect(bannerCount()).toBe(0);
    expect(metrics.warning).toBe(warning);
    expect(reportLimitation()).toContain(warning);
  });

  it('clears the report warning and dismissal state on reset', async () => {
    dismissBanner();
    await act(async () => metrics.resetMetrics());

    expect(metrics.warning).toBeNull();
    expect(metrics.isWarningDismissed).toBe(false);
    expect(metrics.aggregatedMetrics).toBeNull();
    expect(bannerCount()).toBe(0);
    expect(screen.queryByRole('article')).toBeNull();
  });

  it('clears the old limitation when a new upload starts and keeps a clean report warning-free', async () => {
    dismissBanner();
    let finishUpload!: (value: typeof partialUpload) => void;
    worker.parseAndAggregate.mockReturnValue(new Promise<typeof partialUpload>(resolve => {
      finishUpload = resolve;
    }));
    let pending!: Promise<void>;
    await act(async () => {
      pending = uploadFiles();
    });

    expect(metrics.isLoading).toBe(true);
    expect(metrics.warning).toBeNull();
    expect(metrics.isWarningDismissed).toBe(false);
    expect(screen.queryByRole('article')).toBeNull();

    await act(async () => {
      finishUpload({
        ...partialUpload, errors: [], diagnostics: { acceptedCount: 1, rejectedCount: 0, examples: [] },
      });
      await pending;
    });

    expect(metrics.warning).toBeNull();
    expect(bannerCount()).toBe(0);
    expect(reportLimitation()).toBeUndefined();
  });

  it('shows the banner again when the next upload has the same warning', async () => {
    const warning = metrics.warning;
    dismissBanner();
    await act(uploadFiles);

    expect(metrics.warning).toBe(warning);
    expect(metrics.isWarningDismissed).toBe(false);
    expect(bannerCount()).toBe(1);
    expect(reportLimitation()).toContain(warning);
  });
});

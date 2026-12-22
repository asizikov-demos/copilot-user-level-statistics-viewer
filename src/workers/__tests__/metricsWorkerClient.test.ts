import { describe, expect, it, vi } from 'vitest';
import { makeMetric } from '../../__tests__/factories/metrics';
import { aggregateMetrics } from '../../domain/metricsAggregator';
import type { WorkerRequest, WorkerResponse } from '../types';
import { getMetricsWorkerUrl, MetricsWorkerClient } from '../metricsWorkerClient';

class MockWorker {
  onmessage: ((event: MessageEvent<WorkerResponse>) => void) | null = null;
  onerror: ((event: ErrorEvent) => void) | null = null;
  readonly messages: WorkerRequest[] = [];
  terminate = vi.fn();

  postMessage(message: WorkerRequest): void {
    this.messages.push(message);
  }

  respond(message: WorkerResponse): void {
    this.onmessage?.({ data: message } as MessageEvent<WorkerResponse>);
  }

  fail(event: string | Partial<ErrorEvent>): void {
    const errorEvent = typeof event === 'string'
      ? { message: event, filename: '', lineno: 0, colno: 0 }
      : { message: '', filename: '', lineno: 0, colno: 0, ...event };
    this.onerror?.(errorEvent as ErrorEvent);
  }
}

function createHarness() {
  const workers: MockWorker[] = [];
  const createWorker = vi.fn(() => {
    const worker = new MockWorker();
    workers.push(worker);
    return worker;
  });
  const client = new MetricsWorkerClient(createWorker);

  return { client, createWorker, workers };
}

function parseResult(id: string): Extract<WorkerResponse, { type: 'parseAndAggregateResult' }> {
  return {
    type: 'parseAndAggregateResult',
    id,
    result: aggregateMetrics([makeMetric()]).aggregated,
    enterpriseName: 'acme',
    recordCount: 1,
    diagnostics: {
      acceptedCount: 4, rejectedCount: 1,
      examples: [{ fileIndex: 1, fileName: 'metrics.ndjson', lineNumber: 3, code: 'invalid_json' }],
    },
    errors: [],
    integrity: { duplicateRecords: 1, conflictingRecords: 2, conflictingUserDays: 1 },
  };
}

describe('MetricsWorkerClient', () => {
  it('creates one worker lazily and reuses it across concurrent requests', async () => {
    const { client, createWorker, workers } = createHarness();

    expect(createWorker).not.toHaveBeenCalled();

    const parsePromise = client.parseAndAggregate([new File([''], 'metrics.ndjson')]);
    const detailsPromise = client.computeUserDetails(42);

    expect(createWorker).toHaveBeenCalledTimes(1);
    expect(workers[0].messages).toEqual([
      {
        type: 'parseAndAggregate',
        id: 'req-1',
        files: [expect.objectContaining({ name: 'metrics.ndjson' })],
      },
      { type: 'computeUserDetails', id: 'req-2', userId: 42 },
    ]);

    workers[0].respond(parseResult('req-1'));
    workers[0].respond({ type: 'userDetailsResult', id: 'req-2', result: null });
    await Promise.all([parsePromise, detailsPromise]);
  });

  it('correlates concurrent requests and routes parse and user-detail results', async () => {
    const { client, workers } = createHarness();
    const parsePromise = client.parseAndAggregate([new File([''], 'metrics.ndjson')]);
    const detailsPromise = client.computeUserDetails(42);

    workers[0].respond({ type: 'userDetailsResult', id: 'req-2', result: null });
    workers[0].respond(parseResult('req-1'));

    await expect(detailsPromise).resolves.toBeNull();
    await expect(parsePromise).resolves.toEqual({
      result: expect.objectContaining({ overview: expect.any(Object) }),
      enterpriseName: 'acme',
      recordCount: 1,
      diagnostics: {
        acceptedCount: 4, rejectedCount: 1,
        examples: [{ fileIndex: 1, fileName: 'metrics.ndjson', lineNumber: 3, code: 'invalid_json' }],
      },
      errors: [],
      integrity: { duplicateRecords: 1, conflictingRecords: 2, conflictingUserDays: 1 },
    });
  });

  it('routes parse progress without settling the request', async () => {
    const { client, workers } = createHarness();
    const onProgress = vi.fn();
    let settled = false;
    const request = client
      .parseAndAggregate([new File([''], 'metrics.ndjson')], onProgress)
      .finally(() => {
        settled = true;
      });
    const progress = {
      currentFile: 1,
      totalFiles: 1,
      fileName: 'metrics.ndjson',
      recordsProcessed: 12,
    };

    workers[0].respond({ type: 'parseProgress', id: 'req-1', progress });
    await Promise.resolve();

    expect(onProgress).toHaveBeenCalledWith(progress);
    expect(settled).toBe(false);

    workers[0].respond(parseResult('req-1'));
    await request;
  });

  it('rejects a request when the response kind does not match', async () => {
    const { client, workers } = createHarness();
    const request = client.computeUserDetails(42);

    workers[0].respond(parseResult('req-1'));

    await expect(request).rejects.toThrow(
      "Unexpected response type 'parseAndAggregateResult' for 'computeUserDetails' request"
    );
  });

  it('releases pending imports when startup fails with a plain event', async () => {
    const { client, workers } = createHarness();
    const crash = vi.fn();
    client.onCrash(crash);
    const parse = client.parseAndAggregate([]);
    workers[0].onerror?.(new Event('error') as ErrorEvent);
    await expect(parse).rejects.toThrow('Unknown worker error');
    expect(crash).toHaveBeenCalledOnce();
    expect(workers[0].terminate).toHaveBeenCalledOnce();
  });

  it('rejects every pending request and releases resources on worker error', async () => {
    const { client, workers } = createHarness();
    const crash = vi.fn();
    client.onCrash(crash);
    const parsePromise = client.parseAndAggregate([new File([''], 'metrics.ndjson')]);
    const detailsPromise = client.computeUserDetails(42);

    workers[0].fail('worker crashed');

    expect(crash).toHaveBeenCalledOnce();
    await expect(parsePromise).rejects.toThrow('Worker error: worker crashed');
    await expect(detailsPromise).rejects.toThrow('Worker error: worker crashed');
    expect(workers[0].terminate).toHaveBeenCalledTimes(1);
    expect(workers[0].onmessage).toBeNull();
    expect(workers[0].onerror).toBeNull();
  });

  it('signals idle loss but not profile errors, intentional releases or retired worker events', async () => {
    const { client, workers } = createHarness();
    const crash = vi.fn();
    client.onCrash(crash);
    const parse = client.parseAndAggregate([]);
    workers[0].respond(parseResult('req-1'));
    await parse;
    const profile = client.computeUserDetails(42);
    workers[0].respond({ type: 'error', id: 'req-2', error: 'Try again' });
    await expect(profile).rejects.toThrow('Try again');
    const stale = workers[0].onerror;
    client.reset();
    const replacement = client.parseAndAggregate([]);
    workers[1].respond(parseResult('req-3'));
    await replacement;
    stale?.({ message: 'retired' } as ErrorEvent);
    expect(crash).not.toHaveBeenCalled();
    workers[1].fail('idle crash');
    client.dispose();
    expect(crash).toHaveBeenCalledOnce();
  });

  const workerError = new Error('worker parse failed', { cause: new Error('root cause') });
  const crossRealmCause = new Error('cross-realm root cause');

  it.each<{ name: string; event: Partial<ErrorEvent>; expected: (error: unknown) => void }>([
    {
      name: 'rethrows the original Error from event.error',
      event: { message: 'ignored', error: workerError, filename: 'metricsWorker.js', lineno: 10, colno: 2 },
      expected: error => expect(error).toBe(workerError),
    },
    {
      name: 'rebuilds an Error-like event.error from another realm',
      event: {
        message: 'ignored',
        error: {
          name: 'TypeError',
          message: '  cross-realm worker failed  ',
          stack: 'TypeError: cross-realm worker failed\n    at metricsWorker.js:20:8',
          cause: crossRealmCause,
        },
      },
      expected: error => {
        expect(error).toBeInstanceOf(Error);
        expect(error).toMatchObject({
          name: 'TypeError',
          message: 'cross-realm worker failed',
          cause: crossRealmCause,
          stack: expect.stringContaining('metricsWorker.js:20:8'),
        });
      },
    },
    {
      name: 'uses the event message',
      event: { message: 'worker crashed' },
      expected: error => expect(error).toEqual(new Error('Worker error: worker crashed')),
    },
    {
      name: 'falls back to the event location',
      event: { filename: 'metricsWorker.js', lineno: 12, colno: 4 },
      expected: error => expect(error).toEqual(new Error('Worker error: metricsWorker.js:12:4')),
    },
    {
      name: 'falls back to a generic message',
      event: {},
      expected: error => expect(error).toEqual(new Error('Worker error: Unknown worker error')),
    },
  ])('$name when the worker fails', async ({ event, expected }) => {
    const { client, workers } = createHarness();
    const request = client.computeUserDetails(42);

    workers[0].fail(event);

    expected(await request.catch((reason: unknown) => reason));
  });

  it('rejects pending work exactly once on reset and recreates the worker', async () => {
    const { client, createWorker, workers } = createHarness();
    const onRejected = vi.fn();
    void client
      .parseAndAggregate([new File([''], 'metrics.ndjson')])
      .catch(onRejected);

    client.reset();
    client.reset();
    await Promise.resolve();

    expect(onRejected).toHaveBeenCalledTimes(1);
    expect(onRejected.mock.calls[0][0]).toEqual(new Error('Metrics worker reset'));
    expect(workers[0].terminate).toHaveBeenCalledTimes(1);

    const detailsPromise = client.computeUserDetails(42);
    expect(createWorker).toHaveBeenCalledTimes(2);
    expect(workers[1].messages[0]).toEqual({
      type: 'computeUserDetails',
      id: 'req-2',
      userId: 42,
    });

    workers[1].respond({ type: 'userDetailsResult', id: 'req-2', result: null });
    await detailsPromise;
  });

  it('permanently disposes the client and rejects pending work exactly once', async () => {
    const { client, createWorker } = createHarness();
    const onRejected = vi.fn();
    void client.computeUserDetails(42).catch(onRejected);

    client.dispose();
    client.dispose();
    await Promise.resolve();

    expect(onRejected).toHaveBeenCalledTimes(1);
    expect(onRejected.mock.calls[0][0]).toEqual(new Error('Metrics worker disposed'));
    await expect(client.computeUserDetails(7)).rejects.toThrow(
      'Metrics worker client has been disposed'
    );
    expect(createWorker).toHaveBeenCalledTimes(1);
  });

  it('ignores responses for stale or unknown request IDs', async () => {
    const { client, workers } = createHarness();
    let settled = false;
    const request = client.computeUserDetails(42).finally(() => {
      settled = true;
    });

    workers[0].respond({ type: 'userDetailsResult', id: 'unknown', result: null });
    await Promise.resolve();

    expect(settled).toBe(false);

    workers[0].respond({ type: 'userDetailsResult', id: 'req-1', result: null });
    await request;
  });
});

describe('getMetricsWorkerUrl', () => {
  it('versions the worker URL with the build-time worker hash', () => {
    expect(getMetricsWorkerUrl('abc123')).toBe('/workers/metricsWorker.js?v=abc123');
  });

  it('refuses to load a worker without a build-time version', () => {
    expect(() => getMetricsWorkerUrl('')).toThrow('Metrics worker version is missing');
  });
});

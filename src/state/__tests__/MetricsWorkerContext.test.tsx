// @vitest-environment jsdom
import { act, render } from '@testing-library/react';
import { StrictMode } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { MetricsWorkerProvider } from '../MetricsWorkerContext';
import { MetricsWorkerClient } from '../../workers/metricsWorkerClient';

async function settleMicrotasks() {
  await act(async () => {
    await Promise.resolve();
    await Promise.resolve();
  });
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe('MetricsWorkerProvider', () => {
  it('keeps the client alive during Strict Mode replay and disposes once on real unmount', async () => {
    const dispose = vi.spyOn(MetricsWorkerClient.prototype, 'dispose');

    const { unmount } = render(
      <StrictMode>
        <MetricsWorkerProvider>
          <div>ready</div>
        </MetricsWorkerProvider>
      </StrictMode>
    );
    await settleMicrotasks();

    expect(dispose).not.toHaveBeenCalled();

    unmount();
    await settleMicrotasks();

    expect(dispose).toHaveBeenCalledOnce();
  });
});

// @vitest-environment jsdom

import { Component, type ReactNode } from 'react';
import { BaseStyles, ThemeProvider } from '@primer/react';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { lazySection, SECTION_LOADING_DELAY_MS } from '../lazySection';

function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (reason: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

function Greeting({ name }: { name: string }) {
  return <p>Hello {name}</p>;
}

class OuterBoundary extends Component<{ children: ReactNode }, { message: string | null }> {
  state = { message: null as string | null };
  static getDerivedStateFromError(error: Error) {
    return { message: error.message };
  }
  render() {
    return this.state.message ? <p>Outer caught: {this.state.message}</p> : this.props.children;
  }
}

function renderInTheme(children: ReactNode) {
  return render(
    <ThemeProvider colorMode="day">
      <BaseStyles>{children}</BaseStyles>
    </ThemeProvider>,
  );
}

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe('lazySection', () => {
  it('keeps the status region empty briefly, then announces loading until the section arrives', async () => {
    const download = deferred<typeof Greeting>();
    const Section = lazySection('Greetings', () => download.promise);
    const startedAt = Date.now();

    await act(async () => { renderInTheme(<Section name="Mona" />); });
    const status = screen.getByRole('status');
    expect(status.getAttribute('aria-live')).toBe('polite');
    expect(status.textContent).toBe('');

    await screen.findByText('Loading Greetings…', undefined, { timeout: SECTION_LOADING_DELAY_MS * 3 });
    expect(Date.now() - startedAt).toBeGreaterThanOrEqual(SECTION_LOADING_DELAY_MS - 20);
    expect(screen.getByRole('status').textContent).toBe('Loading Greetings…');

    await act(async () => { download.resolve(Greeting); });
    expect(screen.getByText('Hello Mona')).toBeTruthy();
    expect(screen.queryByRole('status')).toBeNull();
  });

  it('offers Try again after a failed download and starts a new download without touching history', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const pushState = vi.spyOn(window.history, 'pushState');
    const replaceState = vi.spyOn(window.history, 'replaceState');
    const load = vi.fn<() => Promise<typeof Greeting>>()
      .mockRejectedValueOnce(new Error('ChunkLoadError'))
      .mockResolvedValueOnce(Greeting);
    const Section = lazySection('Greetings', load);

    await act(async () => { renderInTheme(<Section name="Mona" />); });
    expect(screen.getByText('Could not load Greetings')).toBeTruthy();
    expect(load).toHaveBeenCalledOnce();

    // Primer renders separate action groups for wide and narrow screens.
    await act(async () => {
      fireEvent.click(screen.getAllByRole('button', { name: 'Try again' })[0]);
    });
    expect(screen.getByText('Hello Mona')).toBeTruthy();
    expect(load).toHaveBeenCalledTimes(2);
    expect(pushState).not.toHaveBeenCalled();
    expect(replaceState).not.toHaveBeenCalled();
  });

  it('retries a failed download when the section is visited again', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const load = vi.fn<() => Promise<typeof Greeting>>()
      .mockRejectedValueOnce(new Error('ChunkLoadError'))
      .mockResolvedValueOnce(Greeting);
    const Section = lazySection('Greetings', load);

    const { unmount } = await act(async () => renderInTheme(<Section name="Mona" />));
    expect(screen.getByText('Could not load Greetings')).toBeTruthy();
    unmount();

    await act(async () => { renderInTheme(<Section name="Hubot" />); });
    expect(screen.getByText('Hello Hubot')).toBeTruthy();
    expect(load).toHaveBeenCalledTimes(2);
  });

  it('passes render errors from a loaded section to the surrounding boundary', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    function Broken(): ReactNode {
      throw new Error('Bad metrics');
    }
    const Section = lazySection('Broken section', () => Promise.resolve(Broken));

    await act(async () => {
      renderInTheme(<OuterBoundary><Section /></OuterBoundary>);
    });
    expect(screen.getByText('Outer caught: Bad metrics')).toBeTruthy();
    expect(screen.queryByText('Could not load Broken section')).toBeNull();
  });

  it('reuses a preloaded download when the section renders', async () => {
    const load = vi.fn(() => Promise.resolve(Greeting));
    const Section = lazySection('Greetings', load);

    await Section.preload();
    await Section.preload();
    renderInTheme(<Section name="Mona" />);

    expect(screen.getByText('Hello Mona')).toBeTruthy();
    expect(load).toHaveBeenCalledOnce();
  });
});

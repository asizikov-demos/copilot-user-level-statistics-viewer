// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { copyUserLogin } from '../copyUserLogin';

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe('copyUserLogin fallback', () => {
  it.each([
    ['returns false', () => false],
    ['throws', () => { throw new Error('denied'); }],
  ])('removes the temporary textarea and logs when execCommand %s', (_case, execCommand) => {
    vi.stubGlobal('navigator', {});
    Object.defineProperty(document, 'execCommand', { value: vi.fn(execCommand), configurable: true });
    const error = vi.spyOn(console, 'error').mockImplementation(() => undefined);

    copyUserLogin('octocat');

    expect(document.querySelector('textarea')).toBeNull();
    expect(error).toHaveBeenCalledWith(
      'Failed to copy username to clipboard: Clipboard API not available and fallback failed.',
      expect.any(Error),
    );
  });
});

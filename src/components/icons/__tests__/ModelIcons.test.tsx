// @vitest-environment jsdom
import { cleanup, render } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { getCustomModelIcon, getModelIcon, getVendorIcon } from '../ModelIcons';

// Model icons are decorative aria-hidden SVGs, so each mark is identified by its path data or brand fill.
const renderModelIcon = (modelName: string): Element => {
  const Icon = getModelIcon(modelName);
  return render(<Icon />).container.firstElementChild as Element;
};
const pathData = (mark: Element) => Array.from(mark.querySelectorAll('path'), path => path.getAttribute('d'));

afterEach(cleanup);

describe('getModelIcon', () => {
  it.each([
    ['an OpenAI model', 'GPT-5.6 Sol', 'path[d^="M22.2819 9.8211"]'],
    ['an Anthropic model', 'Claude Opus 5', 'path[d^="M17.3041 3.541"]'],
    ['the Fable 5.1 report spelling', 'claude-fable-5-1', 'path[d^="M17.3041 3.541"]'],
    ['a Google model', 'Gemini 3.8 Flash', 'linearGradient'],
    ['a GitHub model', 'Raptor mini', 'path[d^="M6.766 11.328"]'],
    ['a Microsoft model', 'MAI-Code-1.1-Flash', '[fill="#F25022"]'],
    ['a Moonshot AI model', 'Kimi K3', 'path[d^="m1.053 16.91"]'],
    ['an xAI model', 'Grok 4.7', 'path[d^="M14.234 10.162"]'],
    ['the Grok 4 report spelling', 'grok-4', 'path[d^="M14.234 10.162"]'],
    ['a normalized model name', '  CLAUDE_OPUS_5  ', 'path[d^="M17.3041 3.541"]'],
    ['an unknown model', 'gpt-made-up', 'path[d^="M10.628 7.25"]'],
  ])('resolves the icon for %s', (_case, modelName, expectedMark) => {
    expect(renderModelIcon(modelName).querySelector(expectedMark)).toBeTruthy();
  });

  describe('getCustomModelIcon', () => {
    it.each([
      ['claude-opus-5-5', 'claude-opus-5.5'],
      ['claude-sonnet-5-5', 'claude-sonnet-5.5'],
      ['gpt-5.5', 'gpt-5.5'],
      ['gpt-5-5', 'gpt-5.5'],
      ['  GEMINI_3_8_FLASH  ', 'gemini-3.8-flash'],
      ['mai-code-1-1-flash', 'mai-code-1.1-flash'],
      ['kimi-k3', 'kimi-k3'],
    ])('matches the vendor icon for reported spelling %s without changing catalog classification', (reported, canonical) => {
      expect(getCustomModelIcon(reported)).toBe(getModelIcon(canonical));
    });

    it.each(['smart-router', 'claude-made-up', 'gpt-99-9', 'Foundry Anthropic/claude-opus-5-5'])(
      'does not guess a vendor for %s',
      model => expect(getCustomModelIcon(model)).toBe(getVendorIcon('Unattributed')),
    );
  });

  it.each([16, 24] as const)('renders vendor marks and the unattributed fallback at %ipx', size => {
    for (const vendor of ['Anthropic', 'GitHub', 'Google', 'Microsoft', 'Moonshot AI', 'OpenAI', 'xAI', 'Unattributed'] as const) {
      const Icon = getVendorIcon(vendor);
      const mark = render(<Icon size={size} />).container.firstElementChild as Element;
      expect(mark.getAttribute('width'), vendor).toBe(`${size}`);
      expect(mark.getAttribute('height'), vendor).toBe(`${size}`);
      expect(mark.getAttribute('aria-hidden'), vendor).toBe('true');
      // A Tailwind w-5 class would override the requested size, so its absence is the behaviour.
      expect(mark.getAttribute('class') ?? '', vendor).not.toContain('w-5');
      cleanup();
    }
  });

  it('uses the same model fallback for unknown names and unattributed vendors', () => {
    const Icon = getVendorIcon('Unattributed');
    const fallback = render(<Icon />).container.firstElementChild as Element;
    const unknown = renderModelIcon('unknown');
    expect(pathData(unknown)).toEqual(pathData(fallback));
    expect(unknown.getAttribute('aria-hidden')).toBe(fallback.getAttribute('aria-hidden'));
    expect(unknown.getAttribute('width')).toBe('16');
  });
});

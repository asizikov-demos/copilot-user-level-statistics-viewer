// @vitest-environment jsdom
import { cleanup, render } from '@testing-library/react';
import { CopilotIcon, MarkGithubIcon, TerminalIcon, type Icon as OcticonIcon } from '@primer/octicons-react';
import type { ReactElement } from 'react';
import { afterEach, describe, expect, it } from 'vitest';
import { IDE_METADATA_BY_KEY } from '../../../utils/ideMetadata';
import { getIDEIcon } from '../IDEIcons';

// Client icons are decorative (aria-hidden SVGs or alt="" images), so they are inspected as rendered graphics.
const renderMark = (ui: ReactElement) => render(ui).container.firstElementChild as Element;
const pathData = (mark: Element) => Array.from(mark.querySelectorAll('path'), path => path.getAttribute('d'));

describe('client icons', () => {
  afterEach(cleanup);

  it.each([16, 24] as const)('renders all registered marks at %ipx without size overrides', size => {
    for (const client of Object.keys(IDE_METADATA_BY_KEY)) {
      const Icon = getIDEIcon(client);
      const mark = renderMark(<Icon size={size} />);
      expect(mark.getAttribute('width'), client).toBe(`${size}`);
      expect(mark.getAttribute('height'), client).toBe(`${size}`);
      // Tailwind sizing classes would override the requested size, so their absence is the behaviour.
      expect(mark.getAttribute('class') ?? '', client).not.toMatch(/\b[wh]-5\b/);
      if (mark.tagName.toLowerCase() === 'svg') {
        expect(mark.getAttribute('aria-hidden'), client).toBe('true');
      } else {
        expect(mark.tagName.toLowerCase(), client).toBe('img');
        expect(mark.getAttribute('alt'), client).toBe('');
      }
      cleanup();
    }
  });

  it.each(['jetbrains', 'intellij', 'pycharm', 'webstorm', 'rider', 'datagrip', 'goland', 'phpstorm', 'clion'])(
    'backs %s badge cutouts with white instead of the page background',
    client => {
      const Icon = getIDEIcon(client);
      const backing = renderMark(<Icon />).querySelector('rect');
      expect(backing?.getAttribute('fill')).toBe('#fff');
      expect(backing?.nextElementSibling?.tagName.toLowerCase()).toBe('path');
      expect(backing?.nextElementSibling?.getAttribute('fill')).toBe('#000');
    },
  );

  it('uses compact native Octicons for Copilot, GitHub and the generic fallback', () => {
    for (const [client, Octicon] of [
      ['copilot_cli', CopilotIcon],
      ['copilot_app', CopilotIcon],
      ['github_web', MarkGithubIcon],
      ['unknown-client', TerminalIcon],
    ] as const satisfies ReadonlyArray<readonly [string, OcticonIcon]>) {
      const Icon = getIDEIcon(client);
      const mark = renderMark(<Icon />);
      const expected = renderMark(<Octicon />);
      expect(pathData(mark), client).toEqual(pathData(expected));
      expect(mark.getAttribute('width'), client).toBe('16');
      expect(mark.getAttribute('viewBox'), client).toBe('0 0 16 16');
      cleanup();
    }
    const CliIcon = getIDEIcon('copilot_cli');
    expect(renderMark(<CliIcon />).getAttribute('fill')).toBe('#6E40C9');
  });
});

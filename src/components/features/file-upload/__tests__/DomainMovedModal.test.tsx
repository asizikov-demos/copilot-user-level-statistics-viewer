// @vitest-environment jsdom
import { BaseStyles, ThemeProvider } from '@primer/react';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { renderToString } from 'react-dom/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { isGitHubPagesBuild, isOriginalGitHubPagesDeployment } from '../../../../utils/deployment';
import { DomainMovedModal } from '../DomainMovedModal';

vi.mock(import('../../../../utils/deployment'), async importOriginal => ({
  ...await importOriginal(),
  isGitHubPagesBuild: vi.fn(),
  isOriginalGitHubPagesDeployment: vi.fn(),
}));

function renderNotice() {
  return render(
    <ThemeProvider colorMode="day">
      <BaseStyles>
        <DomainMovedModal />
      </BaseStyles>
    </ThemeProvider>,
  );
}

describe('DomainMovedModal', () => {
  beforeEach(() => {
    vi.mocked(isGitHubPagesBuild).mockReset().mockReturnValue(true);
    vi.mocked(isOriginalGitHubPagesDeployment).mockReset().mockReturnValue(true);
    window.localStorage.clear();
  });

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it('renders nothing during static rendering, even for an eligible visitor', () => {
    expect(renderToString(<DomainMovedModal />)).toBe('');
    expect(isOriginalGitHubPagesDeployment).not.toHaveBeenCalled();
  });

  it('does not show in builds other than the production Pages build', () => {
    vi.mocked(isGitHubPagesBuild).mockReturnValue(false);
    renderNotice();
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('does not show on other deployments', () => {
    vi.mocked(isOriginalGitHubPagesDeployment).mockReturnValue(false);
    renderNotice();
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it.each(['Stay here', 'Close', 'Escape'])('persists dismissal via %s', async name => {
    const { unmount } = renderNotice();
    await screen.findByRole('dialog', { name: 'This app has moved' });
    expect(screen.getByRole('button', { name: 'Take me there' })).toBeTruthy();
    expect(screen.getByRole('link', { name: 'copilot-adoption.cloud-eng.nl' }).getAttribute('href'))
      .toBe('https://copilot-adoption.cloud-eng.nl/');

    if (name === 'Escape') {
      fireEvent.keyDown(document.activeElement ?? document.body, { key: 'Escape' });
    } else {
      fireEvent.click(screen.getByRole('button', { name }));
    }
    expect(screen.queryByRole('dialog')).toBeNull();

    unmount();
    renderNotice();
    expect(screen.queryByRole('dialog')).toBeNull();
  });
});

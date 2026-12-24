import { describe, expect, it } from 'vitest';
import { isOriginalGitHubPagesDeployment } from '../deployment';

describe('isOriginalGitHubPagesDeployment', () => {
  it.each([
    ['https://asizikov-demos.github.io/copilot-user-level-statistics-viewer', true],
    ['https://asizikov-demos.github.io/copilot-user-level-statistics-viewer/', true],
    ['https://asizikov-demos.github.io/copilot-user-level-statistics-viewer/about/', true],
    ['https://asizikov-demos.github.io/copilot-user-level-statistics-viewer-preview/', false],
    ['https://asizikov-demos.github.io/copilot-premium-requests-report-viewer/', false],
    ['https://another-user.github.io/copilot-user-level-statistics-viewer/', false],
    ['https://copilot-adoption.cloud-eng.nl/', false],
    ['http://localhost:3000/copilot-user-level-statistics-viewer/', false],
  ])('matches %s: %s', (url, expected) => {
    expect(isOriginalGitHubPagesDeployment(new URL(url))).toBe(expected);
  });
});

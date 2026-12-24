export const GITHUB_PAGES_HOSTNAME = 'asizikov-demos.github.io';
export const CANONICAL_APP_URL = 'https://copilot-adoption.cloud-eng.nl/';

const GITHUB_PAGES_BASE_PATH = '/copilot-user-level-statistics-viewer';

export function isOriginalGitHubPagesDeployment({ hostname, pathname }: Pick<Location, 'hostname' | 'pathname'>): boolean {
  return hostname === GITHUB_PAGES_HOSTNAME
    && (pathname === GITHUB_PAGES_BASE_PATH || pathname.startsWith(`${GITHUB_PAGES_BASE_PATH}/`));
}

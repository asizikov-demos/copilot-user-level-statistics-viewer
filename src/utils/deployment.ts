import { getBasePath } from './basePath';

export const GITHUB_PAGES_HOSTNAME = 'asizikov-demos.github.io';
export const CANONICAL_APP_URL = 'https://copilot-adoption.cloud-eng.nl/';

const GITHUB_PAGES_BASE_PATH = '/copilot-user-level-statistics-viewer';

export function isOriginalGitHubPagesDeployment({ hostname, pathname }: Pick<Location, 'hostname' | 'pathname'>): boolean {
  return hostname === GITHUB_PAGES_HOSTNAME
    && (pathname === GITHUB_PAGES_BASE_PATH || pathname.startsWith(`${GITHUB_PAGES_BASE_PATH}/`));
}

/** Only the production GitHub Pages build is exported under the Pages base path; dev and Azure builds use the root. */
export function isGitHubPagesBuild(
  nodeEnv: string | undefined = process.env.NODE_ENV,
  basePath: string = getBasePath(),
): boolean {
  return nodeEnv === 'production' && basePath === GITHUB_PAGES_BASE_PATH;
}

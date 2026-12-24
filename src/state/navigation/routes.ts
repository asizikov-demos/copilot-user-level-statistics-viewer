import { VIEW_MODES, type ViewMode } from '../../types/navigation';

export const APP_TITLE = 'GitHub Copilot User Level Metrics Viewer';

/** A page inside a loaded report. `detail` is an opaque URL segment, never a name from the report. */
export interface ReportRoute {
  view: ViewMode;
  detail: string | null;
}

export const OVERVIEW_ROUTE: ReportRoute = { view: VIEW_MODES.OVERVIEW, detail: null };

type ListViewMode = Exclude<ViewMode, typeof VIEW_MODES.USER_DETAILS>;

const VIEW_SLUGS: Record<ListViewMode, string> = {
  [VIEW_MODES.OVERVIEW]: 'overview',
  [VIEW_MODES.USERS]: 'users',
  [VIEW_MODES.CLIENT_ANALYSIS]: 'clients',
  [VIEW_MODES.CLI_ADOPTION]: 'copilot-app-adoption',
  [VIEW_MODES.CUSTOMIZATIONS]: 'customizations',
  [VIEW_MODES.SURFACE_PRODUCTIVITY]: 'surface',
  [VIEW_MODES.COPILOT_IMPACT]: 'copilot-impact',
  [VIEW_MODES.COPILOT_ADOPTION]: 'copilot-adoption',
  [VIEW_MODES.AI_ADOPTION_PHASES]: 'ai-adoption-phases',
  [VIEW_MODES.MODEL_DETAILS]: 'model-usage',
  [VIEW_MODES.LANGUAGES]: 'languages',
  [VIEW_MODES.CLIENT_VERSIONS]: 'fleet-health',
  [VIEW_MODES.AI_CREDITS]: 'ai-credits',
  [VIEW_MODES.EXECUTIVE_SUMMARY]: 'executive-summary',
  [VIEW_MODES.ABOUT]: 'about',
};

export const VIEW_LABELS: Record<ViewMode, string> = {
  [VIEW_MODES.OVERVIEW]: 'Overview',
  [VIEW_MODES.USERS]: 'Users',
  [VIEW_MODES.USER_DETAILS]: 'User details',
  [VIEW_MODES.CLIENT_ANALYSIS]: 'Clients',
  [VIEW_MODES.CLI_ADOPTION]: 'Copilot App Adoption',
  [VIEW_MODES.CUSTOMIZATIONS]: 'Customizations',
  [VIEW_MODES.SURFACE_PRODUCTIVITY]: 'Surface',
  [VIEW_MODES.COPILOT_IMPACT]: 'Copilot Impact',
  [VIEW_MODES.COPILOT_ADOPTION]: 'Copilot Adoption',
  [VIEW_MODES.AI_ADOPTION_PHASES]: 'AI Adoption Phases',
  [VIEW_MODES.MODEL_DETAILS]: 'Model Usage',
  [VIEW_MODES.LANGUAGES]: 'Languages',
  [VIEW_MODES.CLIENT_VERSIONS]: 'Fleet Health',
  [VIEW_MODES.AI_CREDITS]: 'AI Credits',
  [VIEW_MODES.EXECUTIVE_SUMMARY]: 'Executive Summary',
  [VIEW_MODES.ABOUT]: 'About',
};

const VIEWS_BY_SLUG = new Map(
  Object.entries(VIEW_SLUGS).map(([view, slug]) => [slug, view as ListViewMode]),
);
const USER_TOKEN = /^[1-9][0-9]{0,8}$/;

/** `#/users/3` → user details; `#/users` → Users; anything unrecognised → null. */
export function parseRouteHash(hash: string): ReportRoute | null {
  const match = /^#\/([a-z-]+)(?:\/([^/]+))?\/?$/.exec(hash);
  if (!match) return null;
  const view = VIEWS_BY_SLUG.get(match[1]);
  if (!view) return null;
  const detail = match[2];
  if (detail === undefined) return { view, detail: null };
  if (view !== VIEW_MODES.USERS || !USER_TOKEN.test(detail)) return null;
  return { view: VIEW_MODES.USER_DETAILS, detail };
}

export function formatRouteHash({ view, detail }: ReportRoute): string {
  if (view === VIEW_MODES.USER_DETAILS) {
    return detail === null ? `#/${VIEW_SLUGS[VIEW_MODES.USERS]}` : `#/${VIEW_SLUGS[VIEW_MODES.USERS]}/${detail}`;
  }
  return `#/${VIEW_SLUGS[view]}`;
}

export function sameRoute(a: ReportRoute, b: ReportRoute): boolean {
  return a.view === b.view && a.detail === b.detail;
}

/** Document title for a page; names from the report never appear in it. */
export function formatPageTitle(route: ReportRoute | null): string {
  return route === null ? APP_TITLE : `${VIEW_LABELS[route.view]} · ${APP_TITLE}`;
}

export const VIEW_MODES = {
  OVERVIEW: 'overview',
  AI_CREDITS: 'aiCredits',
  EXECUTIVE_SUMMARY: 'executiveSummary',
  ABOUT: 'about',
  CLIENT_VERSIONS: 'clientVersions',
  USERS: 'users',
  USER_DETAILS: 'userDetails',
  LANGUAGES: 'languages',
  CLIENT_ANALYSIS: 'ides',
  COPILOT_IMPACT: 'copilotImpact',
  COPILOT_ADOPTION: 'copilotAdoption',
  AI_ADOPTION_PHASES: 'aiAdoptionPhases',
  MODEL_DETAILS: 'modelDetails',
  CLI_ADOPTION: 'cliAdoption',
  CUSTOMIZATIONS: 'customizations',
  SURFACE_PRODUCTIVITY: 'surfaceProductivity',
} as const;

export type ViewMode = typeof VIEW_MODES[keyof typeof VIEW_MODES];

export interface SelectedUser {
  login: string;
  id: number;
}

export interface NavigationState {
  /** Report shown by the current history entry; null shows the uploader. */
  reportId: number | null;
  currentView: ViewMode;
  selectedUser: SelectedUser | null;
}

export interface NavigateToOptions {
  /** Replace the current history entry instead of adding one, e.g. for redirects. */
  replace?: boolean;
}

export interface NavigationActions {
  navigateTo: (view: ViewMode, options?: NavigateToOptions) => void;
  selectUser: (user: SelectedUser) => void;
  /** Returns to Users: `history.back()` when Users opened the profile, otherwise replaces the entry. */
  backToUsers: () => void;
  /** Shows a newly loaded report on Overview in a new history entry. */
  openReport: (reportId: number) => void;
  /** Forgets the report without changing the page, e.g. when a replacement upload starts. */
  forgetReport: () => void;
  /** Forgets the report and shows the uploader in a new history entry. */
  resetNavigation: () => void;
}

import { VIEW_MODES, type ViewMode } from '../../types/navigation';
import { LANGUAGES_SECTIONS } from '../features/languages/languagesSections';
import { OVERVIEW_SECTIONS } from '../features/overview/overviewSections';
import { USER_DETAILS_SECTIONS } from '../features/user-details/userDetailsSections';

export interface ContextSection {
  id: string;
  label: string;
}

export const COPILOT_IMPACT_SECTIONS: ContextSection[] = [
  { id: 'impact-pull-requests', label: 'Pull Requests' },
  { id: 'impact-combined', label: 'Combined' },
  { id: 'impact-agent', label: 'Agent Mode' },
  { id: 'impact-copilot-app', label: 'Copilot App' },
  { id: 'impact-cli', label: 'CLI' },
  { id: 'impact-code-completion', label: 'Code Completion' },
  { id: 'impact-ask', label: 'Ask Mode' },
  { id: 'impact-inline', label: 'Inline Mode' },
];

export const COPILOT_APP_ADOPTION_SECTIONS: ContextSection[] = [
  { id: 'app-adoption-trend', label: 'Adoption Trend' },
  { id: 'app-daily-users', label: 'Daily Users' },
  { id: 'app-daily-sessions', label: 'Daily Sessions' },
  { id: 'app-daily-tokens', label: 'Daily Token Usage' },
  { id: 'app-models-usage', label: 'Daily Model Usage' },
];

export const SURFACE_PRODUCTIVITY_SECTIONS: ContextSection[] = [
  { id: 'surface-productivity-comparison', label: 'Surface Comparison' },
  { id: 'surface-productivity-trend', label: 'Activity Trend' },
  { id: 'surface-productivity-overlap', label: 'Overlap Context' },
  { id: 'surface-productivity-method', label: 'Method' },
];

export const CLIENT_ANALYSIS_SECTIONS: ContextSection[] = [
  { id: 'client-model-traffic', label: 'Model Traffic' },
  { id: 'client-distribution', label: 'Client Distribution' },
  { id: 'client-daily-ide-users', label: 'Daily IDE Users' },
  { id: 'client-insights', label: 'Insights' },
  { id: 'clients-by-users', label: 'Clients by Users' },
  { id: 'clients-by-engagements', label: 'Clients by Engagements' },
];

export const COPILOT_ADOPTION_SECTIONS: ContextSection[] = [
  { id: 'copilot-feature-adoption', label: 'Feature Adoption' },
  { id: 'copilot-adoption-trend', label: 'Adoption Trend' },
  { id: 'copilot-vscode-agents', label: 'VS Code Agents window' },
];

export const AI_ADOPTION_PHASE_SECTIONS: ContextSection[] = [
  { id: 'ai-adoption-phase-comparison', label: 'Phase Comparison' },
  { id: 'ai-adoption-phase-assignment', label: 'How Phases Are Assigned' },
];

export const CLIENT_VERSIONS_SECTIONS: ContextSection[] = [
  { id: 'client-reporting-quality', label: 'Reporting Quality' },
  { id: 'client-reporting-trend', label: 'Reporting Trend' },
  { id: 'client-requirements', label: 'Requirements' },
  { id: 'client-affected-users', label: 'Affected Users' },
  { id: 'client-version-health', label: 'Fleet Health' },
  { id: 'client-version-drift', label: 'Version Drift' },
  { id: 'client-version-methodology', label: 'Evaluation Method' },
];

export const MODEL_DETAILS_SECTIONS: ContextSection[] = [
  { id: 'model-usage-all', label: 'All Models' },
  { id: 'model-fusion-selection', label: 'Fusion Selection' },
  { id: 'model-fusion-adoption', label: 'Fusion Adoption' },
  { id: 'model-type-distribution', label: 'Model Types' },
  { id: 'model-selection-modes', label: 'Types by Selection Mode' },
  { id: 'models-by-category', label: 'Models by Category' },
  { id: 'model-vendor-distribution', label: 'Model Vendors' },
  { id: 'models-by-vendor', label: 'Models by Vendor' },
  { id: 'model-usage-auto', label: 'Auto Models' },
  { id: 'model-custom-providers', label: 'Custom Providers' },
  { id: 'model-local-byok', label: 'Local BYOK' },
];

export const AI_CREDITS_SECTIONS: ContextSection[] = [
  { id: 'ai-credits-daily-consumption', label: 'Daily Consumption' },
  { id: 'ai-credits-top-users', label: 'Top Users' },
  { id: 'ai-credits-usage-distribution', label: 'Usage Distribution' },
];

export const CUSTOMIZATIONS_SECTIONS: ContextSection[] = [
  { id: 'customizations-overview', label: 'Overview' },
  { id: 'customizations-top', label: 'Top Customizations' },
  { id: 'customizations-explorer', label: 'Explorer' },
];

export const CONTEXT_SECTIONS: Partial<Record<ViewMode, ContextSection[]>> = {
  [VIEW_MODES.OVERVIEW]: OVERVIEW_SECTIONS,
  [VIEW_MODES.AI_CREDITS]: AI_CREDITS_SECTIONS,
  [VIEW_MODES.CLIENT_ANALYSIS]: CLIENT_ANALYSIS_SECTIONS,
  [VIEW_MODES.COPILOT_IMPACT]: COPILOT_IMPACT_SECTIONS,
  [VIEW_MODES.COPILOT_ADOPTION]: COPILOT_ADOPTION_SECTIONS,
  [VIEW_MODES.AI_ADOPTION_PHASES]: AI_ADOPTION_PHASE_SECTIONS,
  [VIEW_MODES.CLI_ADOPTION]: COPILOT_APP_ADOPTION_SECTIONS,
  [VIEW_MODES.CUSTOMIZATIONS]: CUSTOMIZATIONS_SECTIONS,
  [VIEW_MODES.LANGUAGES]: LANGUAGES_SECTIONS,
  [VIEW_MODES.CLIENT_VERSIONS]: CLIENT_VERSIONS_SECTIONS,
  [VIEW_MODES.USER_DETAILS]: USER_DETAILS_SECTIONS,
  [VIEW_MODES.MODEL_DETAILS]: MODEL_DETAILS_SECTIONS,
  [VIEW_MODES.SURFACE_PRODUCTIVITY]: SURFACE_PRODUCTIVITY_SECTIONS,
};

import type { ComponentType } from 'react';
import { VIEW_MODES } from '../../../types/navigation';
import { lazySection } from '../../ui/lazySection';
import { NAV_ITEMS } from '../navigationItems';
import type { StandardViewMode } from './standardRouteRegistry';

function section<P extends object>(
  view: StandardViewMode,
  load: () => Promise<{ default: ComponentType<P> }>,
) {
  const label = NAV_ITEMS.find(item => item.view === view)?.label ?? view;
  return lazySection<P>(label, () => load().then(module => module.default));
}

// Each import() is its own chunk, so a section's code downloads only when it is visited or preloaded.
export const OverviewDashboard = section(
  VIEW_MODES.OVERVIEW, () => import('../../features/overview/OverviewDashboard'));
export const AboutView = section(
  VIEW_MODES.ABOUT, () => import('../../features/about/AboutView'));
export const AiCreditsView = section(
  VIEW_MODES.AI_CREDITS, () => import('../../features/ai-credits/AiCreditsView'));
export const CustomizationsView = section(
  VIEW_MODES.CUSTOMIZATIONS, () => import('../../features/customizations/CustomizationsView'));
export const ClientsView = section(
  VIEW_MODES.CLIENT_ANALYSIS, () => import('../../features/clients/ClientsView'));
export const ExecutiveSummaryView = section(
  VIEW_MODES.EXECUTIVE_SUMMARY, () => import('../../features/executive-summary/ExecutiveSummaryView'));
export const ModelDetailsView = section(
  VIEW_MODES.MODEL_DETAILS, () => import('../../features/models/ModelDetailsView'));
export const AiAdoptionPhaseView = section(
  VIEW_MODES.AI_ADOPTION_PHASES, () => import('../../features/ai-adoption-phases/AiAdoptionPhaseView'));
export const CopilotAdoptionView = section(
  VIEW_MODES.COPILOT_ADOPTION, () => import('../../features/adoption/CopilotAdoptionView'));
export const CopilotAppAdoptionView = section(
  VIEW_MODES.CLI_ADOPTION, () => import('../../features/adoption/CopilotAppAdoptionView'));
export const FleetHealthView = section(
  VIEW_MODES.CLIENT_VERSIONS, () => import('../../features/client-versions/FleetHealthView'));
export const CopilotImpactView = section(
  VIEW_MODES.COPILOT_IMPACT, () => import('../../features/impact/CopilotImpactView'));
export const LanguagesView = section(
  VIEW_MODES.LANGUAGES, () => import('../../features/languages/LanguagesView'));
export const UsersView = section(
  VIEW_MODES.USERS, () => import('../../features/users/UsersView'));
export const SurfaceProductivityView = section(
  VIEW_MODES.SURFACE_PRODUCTIVITY, () => import('../../features/surface-productivity/SurfaceProductivityView'));

export const SECTION_VIEWS = {
  [VIEW_MODES.OVERVIEW]: OverviewDashboard,
  [VIEW_MODES.AI_CREDITS]: AiCreditsView,
  [VIEW_MODES.EXECUTIVE_SUMMARY]: ExecutiveSummaryView,
  [VIEW_MODES.ABOUT]: AboutView,
  [VIEW_MODES.CLIENT_VERSIONS]: FleetHealthView,
  [VIEW_MODES.USERS]: UsersView,
  [VIEW_MODES.LANGUAGES]: LanguagesView,
  [VIEW_MODES.CLIENT_ANALYSIS]: ClientsView,
  [VIEW_MODES.COPILOT_IMPACT]: CopilotImpactView,
  [VIEW_MODES.COPILOT_ADOPTION]: CopilotAdoptionView,
  [VIEW_MODES.AI_ADOPTION_PHASES]: AiAdoptionPhaseView,
  [VIEW_MODES.MODEL_DETAILS]: ModelDetailsView,
  [VIEW_MODES.CLI_ADOPTION]: CopilotAppAdoptionView,
  [VIEW_MODES.CUSTOMIZATIONS]: CustomizationsView,
  [VIEW_MODES.SURFACE_PRODUCTIVITY]: SurfaceProductivityView,
} satisfies Record<StandardViewMode, { preload: () => Promise<void> }>;

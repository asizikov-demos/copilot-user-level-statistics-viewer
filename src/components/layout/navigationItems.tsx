import {
  CodeIcon,
  CopilotIcon,
  AiModelIcon,
  CreditCardIcon,
  DeviceDesktopIcon,
  FileIcon,
  GraphIcon,
  HomeIcon,
  InfoIcon,
  MilestoneIcon,
  PackageIcon,
  PeopleIcon,
  StackIcon,
  VersionsIcon,
} from '@primer/octicons-react';
import type { Icon } from '@primer/octicons-react';
import { VIEW_MODES } from '../../types/navigation';
import type { ViewMode } from '../../types/navigation';
import { VIEW_LABELS } from '../../state/navigation/routes';

export interface NavItem {
  label: string;
  view: ViewMode;
  activeViews?: ViewMode[];
  icon: Icon;
}

export const NAV_ITEMS: NavItem[] = [
  { label: VIEW_LABELS[VIEW_MODES.OVERVIEW], view: VIEW_MODES.OVERVIEW, icon: HomeIcon },
  {
    label: VIEW_LABELS[VIEW_MODES.USERS],
    view: VIEW_MODES.USERS,
    activeViews: [VIEW_MODES.USERS, VIEW_MODES.USER_DETAILS],
    icon: PeopleIcon,
  },
  { label: VIEW_LABELS[VIEW_MODES.CLIENT_ANALYSIS], view: VIEW_MODES.CLIENT_ANALYSIS, icon: DeviceDesktopIcon },
  { label: VIEW_LABELS[VIEW_MODES.CLI_ADOPTION], view: VIEW_MODES.CLI_ADOPTION, icon: CopilotIcon },
  { label: VIEW_LABELS[VIEW_MODES.CUSTOMIZATIONS], view: VIEW_MODES.CUSTOMIZATIONS, icon: PackageIcon },
  { label: VIEW_LABELS[VIEW_MODES.SURFACE_PRODUCTIVITY], view: VIEW_MODES.SURFACE_PRODUCTIVITY, icon: StackIcon },
  { label: VIEW_LABELS[VIEW_MODES.COPILOT_IMPACT], view: VIEW_MODES.COPILOT_IMPACT, icon: GraphIcon },
  { label: VIEW_LABELS[VIEW_MODES.COPILOT_ADOPTION], view: VIEW_MODES.COPILOT_ADOPTION, icon: CopilotIcon },
  { label: VIEW_LABELS[VIEW_MODES.AI_ADOPTION_PHASES], view: VIEW_MODES.AI_ADOPTION_PHASES, icon: MilestoneIcon },
  { label: VIEW_LABELS[VIEW_MODES.MODEL_DETAILS], view: VIEW_MODES.MODEL_DETAILS, icon: AiModelIcon },
  { label: VIEW_LABELS[VIEW_MODES.LANGUAGES], view: VIEW_MODES.LANGUAGES, icon: CodeIcon },
  { label: VIEW_LABELS[VIEW_MODES.CLIENT_VERSIONS], view: VIEW_MODES.CLIENT_VERSIONS, icon: VersionsIcon },
  { label: VIEW_LABELS[VIEW_MODES.AI_CREDITS], view: VIEW_MODES.AI_CREDITS, icon: CreditCardIcon },
  { label: VIEW_LABELS[VIEW_MODES.EXECUTIVE_SUMMARY], view: VIEW_MODES.EXECUTIVE_SUMMARY, icon: FileIcon },
  { label: VIEW_LABELS[VIEW_MODES.ABOUT], view: VIEW_MODES.ABOUT, icon: InfoIcon },
];

export function isNavItemActive({ view, activeViews }: NavItem, currentView: ViewMode): boolean {
  return (activeViews ?? [view]).includes(currentView);
}

export function getActiveNavItem(currentView: ViewMode): NavItem | undefined {
  return NAV_ITEMS.find(item => isNavItemActive(item, currentView));
}

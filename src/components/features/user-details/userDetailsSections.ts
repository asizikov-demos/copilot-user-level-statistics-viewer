import type { ContextSection } from '../../layout/contextSections';

export const USER_DETAILS_SECTION = {
  overview: { id: 'user-details-overview', label: 'Activity Overview' },
  summary: { id: 'user-details-summary', label: 'Usage Summary' },
  aiCredits: { id: 'user-details-ai-credits', label: 'AI Credits' },
  customizations: { id: 'user-details-cli-customizations', label: 'Customizations' },
  pullRequests: { id: 'user-details-pull-requests', label: 'Pull Requests' },
  combinedImpact: { id: 'user-details-combined-impact', label: 'Combined Impact' },
  impactBreakdown: { id: 'user-details-impact-breakdown', label: 'Impact Breakdown' },
  agentActivity: { id: 'user-details-agent-activity', label: 'Agent-native activity' },
  thirdPartyAgentActivity: { id: 'user-details-third-party-agent-activity', label: 'Third-party Agent Activity' },
  clientActivity: { id: 'user-details-client-activity', label: 'Client Activity' },
  featureActivity: { id: 'user-details-feature-activity', label: 'Activity by Feature' },
  languageActivity: { id: 'user-details-language-activity', label: 'Language Activity' },
  modelActivity: { id: 'user-details-model-activity', label: 'Model Activity' },
} as const satisfies Record<string, ContextSection>;

export type UserDetailsSectionName = keyof typeof USER_DETAILS_SECTION;

// Navigation order. Unknown names fail `satisfies`; the check below fails when a name is left out.
const USER_DETAILS_SECTION_ORDER = [
  'overview',
  'summary',
  'aiCredits',
  'customizations',
  'pullRequests',
  'combinedImpact',
  'impactBreakdown',
  'agentActivity',
  'thirdPartyAgentActivity',
  'clientActivity',
  'featureActivity',
  'languageActivity',
  'modelActivity',
] as const satisfies readonly UserDetailsSectionName[];

type MissingSectionNames = Exclude<UserDetailsSectionName, (typeof USER_DETAILS_SECTION_ORDER)[number]>;
const allSectionsOrdered: [MissingSectionNames] extends [never] ? true : MissingSectionNames = true;
void allSectionsOrdered;

export const USER_DETAILS_SECTIONS: ContextSection[] = USER_DETAILS_SECTION_ORDER.map(
  (name) => USER_DETAILS_SECTION[name]
);

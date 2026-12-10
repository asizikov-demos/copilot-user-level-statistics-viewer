import type { ContextSection } from '../../layout/contextSections';

export const USER_DETAILS_SECTIONS: ContextSection[] = [
  { id: 'user-details-overview', label: 'Activity Overview' },
  { id: 'user-details-summary', label: 'Usage Summary' },
  { id: 'user-details-ai-credits', label: 'AI Credits' },
  { id: 'user-details-cli-customizations', label: 'Customizations' },
  { id: 'user-details-pull-requests', label: 'Pull Requests' },
  { id: 'user-details-combined-impact', label: 'Combined Impact' },
  { id: 'user-details-impact-breakdown', label: 'Impact Breakdown' },
  { id: 'user-details-agent-activity', label: 'Agent-native activity' },
  { id: 'user-details-third-party-agent-activity', label: 'Third-party Agent Activity' },
  { id: 'user-details-client-activity', label: 'Client Activity' },
  { id: 'user-details-feature-activity', label: 'Activity by Feature' },
  { id: 'user-details-language-activity', label: 'Language Activity' },
  { id: 'user-details-model-activity', label: 'Model Activity' },
];

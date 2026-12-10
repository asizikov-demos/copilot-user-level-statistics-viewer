"use client";

import React from 'react';
import { ViewPanel } from '../../ui';
import { COPILOT_IMPACT_SECTIONS } from '../../layout/contextSections';
import type { CopilotImpactReadModel } from '../../../read-models/impact';
import { IMPACT_MODE_CONFIGS } from './impactModeConfigs';
import { ImpactModeSection } from './sections/ImpactModeSection';
import { PullRequestSummarySection } from './sections/PullRequestSummarySection';

interface CopilotImpactViewProps {
  model: CopilotImpactReadModel;
}

export default function CopilotImpactView({ model }: CopilotImpactViewProps) {
  const {
    agentImpactData,
    codeCompletionImpactData,
    inlineModeImpactData,
    askModeImpactData,
    copilotAppImpactData,
    cliImpactData,
    joinedImpactData,
    pullRequestSummary,
  } = model;
  const impactDataByMode = {
    combined: joinedImpactData,
    agent: agentImpactData,
    copilotApp: copilotAppImpactData,
    cli: cliImpactData,
    codeCompletion: codeCompletionImpactData,
    ask: askModeImpactData,
    inline: inlineModeImpactData,
  } as const;

  return (
    <ViewPanel
      headerProps={{
        title: 'Copilot Impact Analysis',
        description:
          'Analyze the impact and productivity gains from Copilot features, including code completion, agent mode, and inline mode contributions to your codebase.',
      }}
      contentClassName="space-y-8"
    >
      <PullRequestSummarySection sectionId={COPILOT_IMPACT_SECTIONS[0].id} summary={pullRequestSummary} />
      {IMPACT_MODE_CONFIGS.map((config, index) => (
        <ImpactModeSection
          key={config.mode}
          sectionId={COPILOT_IMPACT_SECTIONS[index + 1].id}
          data={impactDataByMode[config.mode] || []}
          config={config}
        />
      ))}
    </ViewPanel>
  );
}

'use client';

import { useTheme } from '@primer/react';
import { useState, useMemo } from 'react';
import {
  selectUserDetailsActivity,
  selectUserDetailsHeaderReadModel,
  selectUserDetailsImpact,
  type UserDetailsViewModel,
} from '../../../read-models/userDetails';
import { GraphIcon } from '@primer/octicons-react';
import { formatIDEName } from '../../icons/IDEIcons';
import { formatModelDisplayName } from '../../../utils/formatters';
import ClientActivityChart from './charts/ClientActivityChart';
import CloudAgentsUsageChart from './charts/CloudAgentsUsageChart';
import AiCreditsChart from '../../charts/AiCreditsChart';
import ThirdPartyAgentActivityChart from '../../charts/ThirdPartyAgentActivityChart';
import EmptyState from '../../ui/EmptyState';
import ModeImpactChart from '../../charts/ModeImpactChart';
import UserSummaryChart from './charts/UserSummaryChart';
import UserActivityByLanguageAndFeatureChart from './charts/UserActivityByLanguageAndFeatureChart';
import UserActivityByModelAndFeatureChart from './charts/UserActivityByModelAndFeatureChart';
import DayDetailsModal from './day-details/DayDetailsModal';
import UserDetailsAgentUsageSection from './sections/UserDetailsAgentUsageSection';
import UserDetailsCustomizationsSection from './sections/UserDetailsCustomizationsSection';
import UserDetailsFeatureActivitySection from './sections/UserDetailsFeatureActivitySection';
import UserDetailsHeader from './sections/UserDetailsHeader';
import UserDetailsImpactBreakdownSection from './sections/UserDetailsImpactBreakdownSection';
import UserDetailsOverviewSection from './sections/UserDetailsOverviewSection';
import UserDetailsPullRequestsSection from './sections/UserDetailsPullRequestsSection';
import { ViewPanel } from '../../ui';
import { VIEW_MODES } from '../../../types/navigation';
import { useNavigation } from '../../../state/NavigationContext';
import { registerChartJS } from '../../charts/utils/chartSetup';
import {
  getIdeColor,
  getLanguageColor,
  getSequentialColor,
} from '../../charts/utils/chartColors';
import type { CompositionEntry } from '../../charts/utils/compositionChart';
import { USER_DETAILS_SECTION } from './userDetailsSections';
import { copyUserLogin } from './copyUserLogin';
import { useUserDayDialog } from './day-details/useUserDayDialog';

registerChartJS();

interface UserDetailsViewProps {
  model: UserDetailsViewModel;
}

export default function UserDetailsView({ model }: UserDetailsViewProps) {
  const { colorScheme } = useTheme();
  const { userDetails, userSummary, userLogin, userId } = model;
  const { navigateTo } = useNavigation();
  const { onDayClick, modalProps } = useUserDayDialog(userId, userDetails);
  const [isImpactBreakdownExpanded, setIsImpactBreakdownExpanded] = useState(false);
  const impact = useMemo(() => selectUserDetailsImpact(userDetails), [userDetails]);
  const activity = useMemo(() => selectUserDetailsActivity(userDetails, userSummary), [userDetails, userSummary]);

  const { presentationSummary } = userDetails;
  const headerSummary = useMemo(() => selectUserDetailsHeaderReadModel(model), [model]);
  const usedAgent = userSummary.used_agent;
  const usedChat = userSummary.used_chat;
  const usedCli = userSummary.used_cli;
  const usedCodingAgent = userSummary.used_copilot_coding_agent;
  const usedLocalByok = userSummary.used_local_byok === true;

  const { featureAggregates, languageFeatureAggregates, modelFeatureAggregates } = userDetails;

  // Client identities keep their colors when ranks change.
  const { ideDistribution, clientRequestDistribution } = useMemo(() => {
    const toDistribution = (clients: typeof presentationSummary.clientInteractions): CompositionEntry[] =>
      clients.map(({ key, value }) => ({
        clientKey: key, label: formatIDEName(key), value, color: getIdeColor(key),
      }));
    return {
      ideDistribution: toDistribution(presentationSummary.clientInteractions),
      clientRequestDistribution: toDistribution(presentationSummary.clientRequests),
    };
  }, [presentationSummary, colorScheme]);

  const languageDistribution = useMemo<CompositionEntry[]>(() => {
    return presentationSummary.languageGenerations.map(({ key: language, value }, rank) => ({
      label: language,
      value,
      color: getLanguageColor(language, rank),
    }));
  }, [presentationSummary, colorScheme]);

  const { modelDistribution, modelRequestDistribution } = useMemo(() => {
    const toDistribution = (totals: typeof presentationSummary.modelInteractions): CompositionEntry[] =>
      totals.map(({ key: model, value }, rank) => ({
        label: formatModelDisplayName(model),
        value,
        color: getSequentialColor(rank),
      }));
    return {
      modelDistribution: toDistribution(presentationSummary.modelInteractions),
      modelRequestDistribution: toDistribution(presentationSummary.modelRequests),
    };
  }, [presentationSummary, colorScheme]);

  const dailyAiCreditsData = presentationSummary.dailyAiCredits;
  const {
    overview: overviewSection,
    summary: summarySection,
    aiCredits: aiCreditsSection,
    customizations: customizationsSection,
    pullRequests: pullRequestsSection,
    combinedImpact: combinedImpactSection,
    impactBreakdown: impactBreakdownSection,
    agentActivity: agentActivitySection,
    thirdPartyAgentActivity: thirdPartyAgentActivitySection,
    clientActivity: clientActivitySection,
    featureActivity: featureActivitySection,
    languageActivity: languageActivitySection,
    modelActivity: modelActivitySection,
  } = USER_DETAILS_SECTION;

  return (
    <ViewPanel
      header={(
        <UserDetailsHeader
          userLogin={userLogin}
          userId={userId}
          aiAdoptionPhase={userSummary.ai_adoption_phase}
          summary={headerSummary}
          onBackToUsers={() => navigateTo(VIEW_MODES.USERS)}
          onCopyUserLogin={() => copyUserLogin(userLogin)}
        />
      )}
      contentClassName="space-y-8"
    >
      <UserDetailsOverviewSection
        key={userId}
        sectionId={overviewSection.id}
        days={userDetails.days}
        reportStartDay={userDetails.reportStartDay}
        reportEndDay={userDetails.reportEndDay}
        activityCalendar={userDetails.activityCalendar}
        reportingQuality={userDetails.reportingQuality}
        onDayClick={onDayClick}
        clientRequests={presentationSummary.clientRequests}
        hasReportedClientTraffic={userDetails.clientTraffic.summary.reportedRecords > 0}
        agentModeInteractions={presentationSummary.featureInteractions.chat_panel_agent_mode ?? 0}
        completionInteractions={presentationSummary.featureInteractions.code_completion ?? 0}
      />

      <div id={summarySection.id} className="scroll-mt-28">
        <UserSummaryChart
          key={userId}
          usedChat={usedChat}
          usedAgent={usedAgent}
          usedCli={usedCli}
          usedCopilotApp={userSummary.used_copilot_app}
          usedCodingAgent={usedCodingAgent}
          usedCodeReview={activity.usedCodeReview}
          usedAutoMode={activity.usedAutoMode}
          usedCustomModelProvider={userSummary.used_custom_model_provider === true}
          usedLocalByok={usedLocalByok}
          ideDistribution={ideDistribution}
          clientRequestDistribution={clientRequestDistribution}
          languageDistribution={languageDistribution}
          modelDistribution={modelDistribution}
          modelRequestDistribution={modelRequestDistribution}
        />
      </div>

      <div id={aiCreditsSection.id} className="scroll-mt-28">
        <AiCreditsChart
          data={dailyAiCreditsData}
          reportStartDay={userDetails.reportStartDay}
          reportEndDay={userDetails.reportEndDay}
          description="AI credits consumed by this user each day during the reporting period"
          showUsers={false}
        />
      </div>

      <UserDetailsCustomizationsSection
        key={`${customizationsSection.id}-${userId}`}
        sectionId={customizationsSection.id}
        summaries={userDetails.cliCustomizations}
      />

      <UserDetailsPullRequestsSection
        sectionId={pullRequestsSection.id}
        summary={userDetails.pullRequestSummary}
        dailyPullRequests={userDetails.dailyPullRequests}
        reportStartDay={userDetails.reportStartDay}
        reportEndDay={userDetails.reportEndDay}
      />

      <div id={combinedImpactSection.id} className="scroll-mt-28">
        {impact.hasCombinedImpactData ? (
          <ModeImpactChart
            data={impact.combined}
            title="Combined Copilot Impact"
            description="Daily lines of code added and deleted across Code Completion, Ask Mode, Agent Mode, Edit Mode, Inline Mode, Copilot App, and CLI activities."
          />
        ) : (
          <div className="bg-default border border-default rounded-md h-[400px] flex items-center justify-center p-6 overflow-auto">
            <div className="w-full max-w-md">
              <EmptyState
                icon={GraphIcon}
                heading="No Copilot impact data"
                description="No lines of code were added or deleted by Copilot for this user in the selected period. Make sure client-side telemetry is enabled in the IDE, CLI, and Copilot App this user works with, then check back after new activity."
                data-testid="combined-impact-empty-state"
              />
            </div>
          </div>
        )}
      </div>

      <UserDetailsImpactBreakdownSection
        sectionId={impactBreakdownSection.id}
        isExpanded={isImpactBreakdownExpanded}
        onToggle={() => setIsImpactBreakdownExpanded(!isImpactBreakdownExpanded)}
        agentImpact={impact.agent}
        askModeImpact={impact.ask}
        completionImpact={impact.completion}
        copilotAppImpact={impact.copilotApp}
        cliImpact={impact.cli}
      />

      <UserDetailsAgentUsageSection
        key={`${agentActivitySection.id}-${userId}`}
        sectionId={agentActivitySection.id}
        activity={userDetails.agentActivity}
        reportStartDay={userDetails.reportStartDay}
        reportEndDay={userDetails.reportEndDay}
      />

      {userDetails.thirdPartyAgentActivity?.agents.length ? (
        <div id={thirdPartyAgentActivitySection.id} className="scroll-mt-28">
          <ThirdPartyAgentActivityChart
            data={userDetails.thirdPartyAgentActivity}
            reportStartDay={userDetails.reportStartDay}
            reportEndDay={userDetails.reportEndDay}
          />
        </div>
      ) : null}

      {activity.showCloudAgentsUsage && (
        <CloudAgentsUsageChart data={activity.cloudAgentsUsageData} />
      )}

      {!activity.hasDetailedActivity && (
        <EmptyState
          border
          icon={GraphIcon}
          heading="No detailed activity data"
          description="This user has no client, feature, language, or model activity in the selected report to break down."
          data-testid="user-details-empty-state"
        />
      )}

      {activity.hasClientActivity && (
        <div id={clientActivitySection.id} className="scroll-mt-28">
          <ClientActivityChart
            key={userId}
            traffic={userDetails.clientTraffic}
            activity={presentationSummary.clientActivity}
            reportStartDay={userDetails.reportStartDay}
            reportEndDay={userDetails.reportEndDay}
            pluginVersions={userDetails.pluginVersions}
            cliVersions={userDetails.cliVersions}
            appVersions={activity.copilotAppVersions}
          />
        </div>
      )}

      {featureAggregates.length > 0 && (
        <UserDetailsFeatureActivitySection
          sectionId={featureActivitySection.id}
          featureAggregates={featureAggregates}
        />
      )}

      {languageFeatureAggregates.length > 0 && (
        <div id={languageActivitySection.id} className="scroll-mt-28">
          <UserActivityByLanguageAndFeatureChart
            languageFeatureAggregates={languageFeatureAggregates}
            days={userDetails.days}
            reportStartDay={userDetails.reportStartDay}
            reportEndDay={userDetails.reportEndDay}
          />
        </div>
      )}

      {(modelFeatureAggregates.length > 0 || presentationSummary.modelActivity.rows.length > 0) && (
        <div id={modelActivitySection.id} className="scroll-mt-28">
          <UserActivityByModelAndFeatureChart
            key={userId}
            modelFeatureAggregates={modelFeatureAggregates}
            modelActivity={presentationSummary.modelActivity}
            days={userDetails.days}
            reportStartDay={userDetails.reportStartDay}
            reportEndDay={userDetails.reportEndDay}
          />
        </div>
      )}

      <DayDetailsModal {...modalProps} userLogin={userLogin} />
    </ViewPanel>
  );
}

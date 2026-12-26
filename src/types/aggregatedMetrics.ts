import type {
  DailyLanguageChartData,
  DailyPullRequestCounts,
  IDEStatsData,
  LanguageFeatureImpactData,
  LocalByokUsageData,
  MetricsStats,
  ModelBreakdownData,
  ModelSelectionRequests,
  PluginVersionAnalysisData,
  PullRequestSummary,
  ReportWindow,
  UserDayData,
  UserSummary,
} from './metrics';
import type {
  DailyModelUsageData,
  DailyEngagementData,
  DailyAdoptionTrend,
  DailyChatUsersData,
  DailyChatRequestsData,
  LanguageStats,
  FeatureAdoptionData,
  AgentImpactData,
  CodeCompletionImpactData,
  ModeImpactData,
  DailyCliSessionData,
  DailyCliTokenData,
  DailyCliAdoptionTrend,
  DailyCloudAgentAdoptionData,
  DailyCodeReviewAdoptionData,
  AiAdoptionPhaseData,
  UsageDistributionBucket,
  DailyAiCreditsData,
  DailyIdeUsersData,
} from '../domain/calculators';
import type { SurfaceProductivityMetrics } from './surfaceProductivity';
import type { VSCodeAgentUsage } from './vscodeAgent';
import type { CliCustomizationSummary } from './cliCustomizations';
import type { CustomizationsMetricsSlice } from './customizationsOverview';
import type { AgentActivity, ThirdPartyAgentActivity } from './agentActivity';
import type { ExecutiveSummaryMetrics } from '../domain/calculators/executiveSummaryCalculator';
import type { ClientTelemetryWarning } from '../domain/calculators/clientTelemetryCalculator';
import type { ClientTrafficMetrics } from './clientTraffic';
import type { ReportingQualityMetrics, UserReportingQuality } from './reportingQuality';
import type { ActivityCalendarData } from '../domain/calculators/activityCalendarCalculator';
import type { ClientReach } from '../domain/calculators/clientReachCalculator';
import type { WorkingPatternsSummary } from '../domain/calculators/workingPatternsCalculator';
import type { AiCreditsSummary } from '../domain/calculators/aiCreditsCalculator';
import type { RepeatUsage } from '../domain/calculators/repeatUsageCalculator';
import type { UserPresentationSummary } from '../domain/calculators/userPresentationCalculator';

export interface OverviewMetricsSlice {
  stats: MetricsStats;
  engagementData: DailyEngagementData[];
  chatUsersData: DailyChatUsersData[];
  chatRequestsData: DailyChatRequestsData[];
  executiveSummary: ExecutiveSummaryMetrics;
  clientReachData: ClientReach[];
  workingPatterns: WorkingPatternsSummary;
}

export interface UsersMetricsSlice {
  userSummaries: UserSummary[];
}

export interface AdoptionMetricsSlice {
  vscodeAgentUsage: VSCodeAgentUsage;
  featureAdoptionData: FeatureAdoptionData;
  dailyAdoptionTrend: DailyAdoptionTrend[];
  dailyCloudAgentAdoptionData: DailyCloudAgentAdoptionData[];
  dailyCodeReviewAdoptionData: DailyCodeReviewAdoptionData[];
}

export interface ImpactMetricsSlice {
  agentImpactData: AgentImpactData[];
  codeCompletionImpactData: CodeCompletionImpactData[];
  editModeImpactData: ModeImpactData[];
  inlineModeImpactData: ModeImpactData[];
  askModeImpactData: ModeImpactData[];
  copilotAppImpactData: ModeImpactData[];
  cliImpactData: ModeImpactData[];
  joinedImpactData: ModeImpactData[];
  pullRequestSummary: PullRequestSummary;
}

export interface LanguagesMetricsSlice {
  languageStats: LanguageStats[];
  languageFeatureImpactData: LanguageFeatureImpactData;
  dailyLanguageGenerationsData: DailyLanguageChartData;
  dailyLanguageLocData: DailyLanguageChartData;
}

export interface ClientsMetricsSlice {
  reportingQuality: ReportingQualityMetrics;
  traffic: ClientTrafficMetrics;
  telemetryWarnings: ClientTelemetryWarning[];
  ideStats: IDEStatsData[];
  multiIDEUsersCount: number;
  totalUniqueIDEUsers: number;
  pluginVersionData: PluginVersionAnalysisData;
  dailyIdeUsersData: DailyIdeUsersData;
}

export interface ModelsMetricsSlice {
  modelUsageData: DailyModelUsageData[];
  modelBreakdownData: ModelBreakdownData;
  localByokUsage: LocalByokUsageData;
  selectionModeRequests: ModelSelectionRequests;
}

export interface CliMetricsSlice {
  dailyCliSessionData: DailyCliSessionData[];
  dailyCliTokenData: DailyCliTokenData[];
  dailyCliAdoptionTrend: DailyCliAdoptionTrend[];
}

export interface CopilotAppMetricsSlice {
  dailyAppSessionData: DailyCliSessionData[];
  dailyAppTokenData: DailyCliTokenData[];
  dailyAppAdoptionTrend: DailyCliAdoptionTrend[];
  appRepeatUsage: RepeatUsage;
}

export interface AiMetricsSlice {
  creditsSummary: AiCreditsSummary;
  aiAdoptionPhaseData: AiAdoptionPhaseData[];
  aiAdoptionPhaseVersions: string[];
  usageDistributionData: UsageDistributionBucket[];
  dailyAiCreditsData: DailyAiCreditsData[];
}

export interface AggregatedMetrics {
  overview: OverviewMetricsSlice;
  users: UsersMetricsSlice;
  adoption: AdoptionMetricsSlice;
  impact: ImpactMetricsSlice;
  languages: LanguagesMetricsSlice;
  clients: ClientsMetricsSlice;
  models: ModelsMetricsSlice;
  cli: CliMetricsSlice;
  copilotApp: CopilotAppMetricsSlice;
  customizations: CustomizationsMetricsSlice;
  ai: AiMetricsSlice;
  productivity: SurfaceProductivityMetrics;
}

export interface UserDetailedMetrics extends ReportWindow {
  presentationSummary: UserPresentationSummary;
  reportingQuality: UserReportingQuality;
  activityCalendar: ActivityCalendarData;
  pullRequestSummary: PullRequestSummary;
  dailyPullRequests: DailyPullRequestCounts[];
  clientTraffic: ClientTrafficMetrics;
  agentActivity: AgentActivity;
  thirdPartyAgentActivity?: ThirdPartyAgentActivity;
  cliCustomizations: CliCustomizationSummary[];
  vscodeAgentUsage: VSCodeAgentUsage;
  totalModelRequests: number;
  total_ai_credits_used: number;
  featureAggregates: Array<{
    feature: string;
    user_initiated_interaction_count: number;
    assumed_user_initiated_interaction_count: number;
    code_generation_activity_count: number;
    code_acceptance_activity_count: number;
    loc_added_sum: number;
    loc_deleted_sum: number;
    loc_suggested_to_add_sum: number;
    loc_suggested_to_delete_sum: number;
  }>;
  ideAggregates: Array<{
    ide: string;
    user_initiated_interaction_count: number;
    assumed_user_initiated_interaction_count: number;
    code_generation_activity_count: number;
    code_acceptance_activity_count: number;
    loc_added_sum: number;
    loc_deleted_sum: number;
    loc_suggested_to_add_sum: number;
    loc_suggested_to_delete_sum: number;
  }>;
  languageFeatureAggregates: Array<{
    language: string;
    feature: string;
    code_generation_activity_count: number;
    code_acceptance_activity_count: number;
    loc_added_sum: number;
    loc_deleted_sum: number;
    loc_suggested_to_add_sum: number;
    loc_suggested_to_delete_sum: number;
  }>;
  modelFeatureAggregates: Array<{
    model: string;
    feature: string;
    user_initiated_interaction_count: number;
    assumed_user_initiated_interaction_count: number;
    code_generation_activity_count: number;
    code_acceptance_activity_count: number;
    loc_added_sum: number;
    loc_deleted_sum: number;
    loc_suggested_to_add_sum: number;
    loc_suggested_to_delete_sum: number;
  }>;
  pluginVersions: Array<{
    plugin: string;
    plugin_version: string;
    sampled_at: string;
  }>;
  cliVersions: Array<{
    cli_version: string;
    sampled_at: string;
  }>;
  dailyCombinedImpact: ModeImpactData[];
  dailyModelUsage: DailyModelUsageData[];
  dailyAgentImpact: AgentImpactData[];
  dailyAskModeImpact: ModeImpactData[];
  dailyCompletionImpact: CodeCompletionImpactData[];
  dailyCopilotAppImpact: ModeImpactData[];
  dailyCliImpact: ModeImpactData[];
  days: UserDayData[];
}

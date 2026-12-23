import type { AggregatedMetrics, UserDetailedMetrics } from '../types/aggregatedMetrics';
import type { UserSummary } from '../types/metrics';
import type { SelectedUser } from '../types/navigation';
import type { DailyCliTokenData, ModeImpactData } from '../domain/calculators/metricCalculators';
import { isActiveAutoModeFeature } from '../domain/autoMode';
import { isCliFeature } from '../domain/featureCategories';
import { mapReportRangeData, padSeriesWithDefaults } from '../utils/timeSeries';
import { generateDateRange } from '../utils/formatters';
import { normalizeIDEKey } from '../utils/ideMetadata';
import type { DayReportingQuality } from '../types/reportingQuality';

export function selectDayReportingQuality(userDetails: UserDetailedMetrics, day: string): DayReportingQuality {
  return userDetails.reportingQuality.daily.find(entry => entry.day === day)
    ?? { day, telemetryStatus: 'unreported', requirements: null, requirementCounts: null };
}

export interface UserInteractionRank {
  rank: number;
  totalUsers: number;
}

export type UserDetailsRouteReadModel =
  | { status: 'missing-selection' }
  | { status: 'pending'; selectedUser: SelectedUser }
  | { status: 'missing-summary'; selectedUser: SelectedUser }
  | {
      status: 'resolved';
      selectedUser: SelectedUser;
      userSummary: UserSummary;
      interactionRank: UserInteractionRank;
      datasetKey: object;
    };

export type ResolvedUserDetailsReadModel = Extract<
  UserDetailsRouteReadModel,
  { status: 'resolved' }
>;

export interface UserDetailsViewModel {
  userDetails: UserDetailedMetrics;
  userSummary: UserSummary;
  interactionRank: UserInteractionRank;
  userLogin: string;
  userId: number;
}

export function selectUserDetailsImpact(userDetails: UserDetailedMetrics) {
  const reportDays = generateDateRange(userDetails.reportStartDay, userDetails.reportEndDay);
  function pad(data: ModeImpactData[]): ModeImpactData[] {
    if (data.length === 0) return [];
    const totalUniqueUsers = data[0]?.totalUniqueUsers ?? 0;
    return padSeriesWithDefaults(reportDays, new Map(data.map(entry => [entry.date, entry])), date => ({
      date, locAdded: 0, locDeleted: 0, netChange: 0, userCount: 0, totalUniqueUsers,
    }));
  }

  const combined = pad(userDetails.dailyCombinedImpact);
  return {
    combined,
    hasCombinedImpactData: combined.some(entry => entry.locAdded !== 0 || entry.locDeleted !== 0),
    agent: pad(userDetails.dailyAgentImpact),
    ask: pad(userDetails.dailyAskModeImpact),
    completion: pad(userDetails.dailyCompletionImpact),
    copilotApp: pad(userDetails.dailyCopilotAppImpact),
    cli: pad(userDetails.dailyCliImpact),
  };
}

export function selectUserDetailsActivity(userDetails: UserDetailedMetrics, userSummary: UserSummary) {
  const { days, featureAggregates, ideAggregates, languageFeatureAggregates, modelFeatureAggregates } = userDetails;
  const usedCodeReview = userSummary.used_copilot_code_review_active || userSummary.used_copilot_code_review_passive;
  const copilotAppVersions = days.flatMap(day => {
    const version = day.totals_by_copilot_app?.last_known_app_version;
    return version && version.app_version.length > 0 ? [{ ...version }] : [];
  });
  const hasClientActivity = ideAggregates.length > 0
    || userDetails.clientTraffic.summary.reportedRecords > 0
    || days.some(day => day.totals_by_cli != null)
    || featureAggregates.some(feature => isCliFeature(feature.feature))
    || copilotAppVersions.length > 0;

  return {
    usedCodeReview,
    usedAutoMode: userSummary.used_auto_mode ?? modelFeatureAggregates.some(isActiveAutoModeFeature),
    copilotAppVersions,
    hasClientActivity,
    hasDetailedActivity: hasClientActivity
      || featureAggregates.length > 0
      || languageFeatureAggregates.length > 0
      || modelFeatureAggregates.length > 0
      || userDetails.presentationSummary.modelActivity.rows.length > 0,
    showCloudAgentsUsage: userSummary.used_copilot_coding_agent || usedCodeReview,
    cloudAgentsUsageData: mapReportRangeData(
      days, userDetails.reportStartDay, userDetails.reportEndDay, day => day.day,
      (date, day) => ({
        date,
        cloudAgent: day?.used_copilot_coding_agent ? 1 : 0,
        codeReviewActive: day?.used_copilot_code_review_active ? 1 : 0,
        codeReviewPassive: day?.used_copilot_code_review_passive ? 1 : 0,
      }),
    ),
  };
}

export interface UserDetailsHeaderReadModel {
  daysActive: number;
  reportDays: number;
  activeDaysPercent: number;
  interactions: number;
  interactionRank: UserInteractionRank;
  topPercent: number;
  locAdded: number;
  locDeleted: number;
  netLoc: number;
  aiCreditsUsed: number;
  primaryClient: string | null;
  surfacesUsed: number;
  daysSinceLastActive: number | null;
}

export interface CopilotCliAndAppUsageReadModel {
  dailyCliTokenData: DailyCliTokenData[];
  dailyAppTokenData: DailyCliTokenData[];
  hasActivity: boolean;
  hasAppActivity: boolean;
}

function selectDailyClientUsage<T>(
  userDetails: UserDetailedMetrics,
  getTotals: (day: UserDetailedMetrics['days'][number]) =>
    | NonNullable<UserDetailedMetrics['days'][number]['totals_by_copilot_app']>
    | NonNullable<UserDetailedMetrics['days'][number]['totals_by_cli']>
    | undefined,
  mapTotals: (
    date: string,
    totals:
      | NonNullable<UserDetailedMetrics['days'][number]['totals_by_copilot_app']>
      | NonNullable<UserDetailedMetrics['days'][number]['totals_by_cli']>
      | undefined
  ) => T,
): T[] {
  return mapReportRangeData(
    userDetails.days,
    userDetails.reportStartDay,
    userDetails.reportEndDay,
    day => day.day,
    (date, day) => mapTotals(date, day ? getTotals(day) : undefined),
  );
}

export function selectCopilotCliAndAppUsageReadModel(
  userDetails: UserDetailedMetrics
): CopilotCliAndAppUsageReadModel {
  const toTokenData = (
    date: string,
    totals: NonNullable<UserDetailedMetrics['days'][number]['totals_by_copilot_app']>
      | NonNullable<UserDetailedMetrics['days'][number]['totals_by_cli']>
      | undefined
  ): DailyCliTokenData => ({
    date,
    outputTokens: totals?.token_usage.output_tokens_sum ?? 0,
    promptTokens: totals?.token_usage.prompt_tokens_sum ?? 0,
    requestCount: totals?.request_count ?? 0,
  });
  const getCliTotals = (day: UserDetailedMetrics['days'][number]) => day.totals_by_cli;
  const getAppTotals = (day: UserDetailedMetrics['days'][number]) => day.totals_by_copilot_app ?? undefined;
  const hasActivity = userDetails.days.some(
    day => getCliTotals(day) !== undefined || getAppTotals(day) !== undefined
  );
  if (!hasActivity) {
    return {
      dailyCliTokenData: [],
      dailyAppTokenData: [],
      hasActivity: false,
      hasAppActivity: false,
    };
  }

  const dailyCliTokenData = selectDailyClientUsage(userDetails, getCliTotals, toTokenData);
  const dailyAppTokenData = selectDailyClientUsage(userDetails, getAppTotals, toTokenData);

  return {
    dailyCliTokenData,
    dailyAppTokenData,
    hasActivity: true,
    hasAppActivity: userDetails.days.some(day => getAppTotals(day) != null),
  };
}

export function selectUserDetailsRouteReadModel(
  metrics: AggregatedMetrics | null,
  selectedUser: SelectedUser | null
): UserDetailsRouteReadModel {
  if (!selectedUser) {
    return { status: 'missing-selection' };
  }
  if (!metrics) {
    return { status: 'pending', selectedUser };
  }

  const userSummary = metrics.users.userSummaries.find(
    (summary) => summary.user_id === selectedUser.id
  );
  if (!userSummary) {
    return { status: 'missing-summary', selectedUser };
  }

  const interactions = userSummary.total_user_initiated_interactions;
  const interactionRank: UserInteractionRank = {
    rank: metrics.users.userSummaries.reduce(
      (rank, summary) => rank + Number(summary.total_user_initiated_interactions > interactions),
      1,
    ),
    totalUsers: metrics.users.userSummaries.length,
  };

  return {
    status: 'resolved',
    selectedUser,
    userSummary,
    interactionRank,
    datasetKey: metrics,
  };
}

export function selectUserDetailsViewModel(
  routeModel: ResolvedUserDetailsReadModel,
  userDetails: UserDetailedMetrics
): UserDetailsViewModel {
  return {
    userDetails,
    userSummary: routeModel.userSummary,
    interactionRank: routeModel.interactionRank,
    userLogin: routeModel.selectedUser.login,
    userId: routeModel.selectedUser.id,
  };
}

const DAY_MS = 86_400_000;

export function selectUserDetailsHeaderReadModel(
  model: UserDetailsViewModel
): UserDetailsHeaderReadModel {
  const { userDetails, userSummary, interactionRank } = model;
  const reportDays = generateDateRange(userDetails.reportStartDay, userDetails.reportEndDay).length;
  const lastActiveDay = userDetails.days.reduce<string | null>(
    (latest, day) => (latest === null || day.day > latest ? day.day : latest),
    null
  );
  const daysSinceLastActive = lastActiveDay === null
    ? null
    : Math.max(0, Math.round(
      (Date.parse(`${userDetails.reportEndDay}T00:00:00Z`) - Date.parse(`${lastActiveDay}T00:00:00Z`)) / DAY_MS
    ));
  const surfaces = new Set(userSummary.clients_used.map(normalizeIDEKey));
  if (userSummary.cloud_agent_days > 0) surfaces.add('cloud_agent');
  if (userSummary.code_review_days > 0) surfaces.add('code_review');
  const surfacesUsed = surfaces.size;

  return {
    daysActive: userSummary.days_active,
    reportDays,
    activeDaysPercent: reportDays > 0 ? Math.round((userSummary.days_active / reportDays) * 100) : 0,
    interactions: userSummary.total_user_initiated_interactions,
    interactionRank,
    topPercent: interactionRank.totalUsers > 0
      ? Math.max(1, Math.ceil((interactionRank.rank / interactionRank.totalUsers) * 100))
      : 0,
    locAdded: userSummary.total_loc_added,
    locDeleted: userSummary.total_loc_deleted,
    netLoc: userSummary.total_loc_added - userSummary.total_loc_deleted,
    aiCreditsUsed: userDetails.total_ai_credits_used,
    primaryClient: userSummary.top_client,
    surfacesUsed,
    daysSinceLastActive,
  };
}

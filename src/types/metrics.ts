import type { VSCodeAgentTotals } from './vscodeAgent';
import type { CliCustomizationDaySummary, CliCustomizationFields } from './cliCustomizations';

export interface AIAdoptionPhase {
  phase_number: number;
  phase: string;
  version: string;
}

export interface ClientTokenUsage {
  output_tokens_sum: number;
  prompt_tokens_sum: number;
  avg_tokens_per_request: number;
}

export interface ClientModelUsageTotals {
  model: string;
  // Preserve future selection modes, including product-specific modes.
  model_selection_mode: string;
  // Absent in older reports.
  is_custom_enterprise_model?: boolean | null;
  request_count: number;
  token_usage: ClientTokenUsage;
}

export interface ClientUsageTotals {
  client: string;
  request_count: number;
  session_count: number;
  token_usage: ClientTokenUsage;
  totals_by_model: ClientModelUsageTotals[];
}

export type ModelSelectionMode = 'user_selected' | 'auto' | 'product_selected';

export type FusionTier = 'fusion_standard' | 'fusion_high' | 'fusion_max';

export interface ModelSelectionRequests {
  recordCount: number;
  reportedRecords: number;
  // Requests whose selection mode is neither a tracked mode nor a Fusion tier.
  excludedRequestCount: number;
  modes: Array<{
    mode: ModelSelectionMode;
    categories: Array<{ category: ModelUsageCategory | 'Code Review Model'; requestCount: number }>;
  }>;
  fusionTiers: Array<{
    tier: FusionTier;
    // Sorted by request count, descending.
    models: Array<{ model: string; requestCount: number }>;
  }>;
}

export interface CopilotClientUsageTotals {
  session_count: number;
  request_count: number;
  prompt_count: number;
  token_usage: {
    output_tokens_sum: number;
    prompt_tokens_sum: number;
    avg_tokens_per_request: number;
  };
}

export interface CopilotAppUsageTotals extends CopilotClientUsageTotals {
  last_known_app_version?: {
    app_version: string;
    sampled_at: string;
  } | null;
}

export interface LocalByokUsageTotals extends CopilotClientUsageTotals {
  byok_kind: string;
  surface: string;
}

export interface PullRequestTotals {
  total_created?: number | null;
  total_created_by_copilot?: number | null;
  total_merged?: number | null;
  total_merged_created_by_copilot?: number | null;
  total_reviewed?: number | null;
  total_reviewed_by_copilot?: number | null;
  total_merged_reviewed_by_copilot?: number | null;
}

export interface PullRequestCounts {
  created: number;
  createdByCopilot: number;
  merged: number;
  mergedCreatedByCopilot: number;
  reviewed: number;
  reviewedByCopilot: number;
  mergedReviewedByCopilot: number;
}

export interface DailyPullRequestCounts extends PullRequestCounts {
  date: string;
}

export interface PullRequestSummary extends PullRequestCounts {
  reportedRecords: number;
  reportedUsers: number;
  reportedDays: string[];
  usersWithCopilotReviews: number;
}

export interface CopilotMetrics extends CliCustomizationFields {
  // Internal parser provenance, captured before optional flags are normalized.
  workingPatternSources?: {
    cloudAgent: boolean;
    codeReview: boolean;
    appFlag: boolean | null;
    appIdeActivity: boolean;
    vscodeAgents: boolean;
    clientTraffic: boolean;
  };
  client_telemetry_present?: boolean | null;
  usage_metrics_requirements?: {
    met: string[];
    unmet: string[];
    unknown: string[];
  } | null;
  totals_by_3rd_party_agent?: Array<{
    agent_id: string;
    agent_name: string;
    user_initiated_interaction_count: number;
  }> | null;
  // Server-counted model traffic, independent of editor interactions and LOC.
  totals_by_client?: ClientUsageTotals[] | null;
  totals_by_plugin?: Array<{ plugin: string; interaction_count?: number | null }> | null;
  pull_requests?: PullRequestTotals | null;
  report_start_day: string;
  report_end_day: string;
  day: string;
  enterprise_id: string;
  user_id: number;
  user_login: string;
  user_initiated_interaction_count: number;
  code_generation_activity_count: number;
  code_acceptance_activity_count: number;
  // New LOC metrics (replacing generated_loc_sum & accepted_loc_sum)
  // loc_added_sum + loc_deleted_sum correspond to previously "accepted" (accepted showed net changes)
  // loc_suggested_to_add_sum + loc_suggested_to_delete_sum correspond to previously "generated" suggestions
  loc_added_sum: number;
  loc_deleted_sum: number;
  loc_suggested_to_add_sum: number;
  loc_suggested_to_delete_sum: number;
  ai_credits_used: number;
  totals_by_ide: Array<{
    ide: string;
    user_initiated_interaction_count: number;
    code_generation_activity_count: number;
    code_acceptance_activity_count: number;
    loc_added_sum: number;
    loc_deleted_sum: number;
    loc_suggested_to_add_sum: number;
    loc_suggested_to_delete_sum: number;
    last_known_ide_version?: {
      sampled_at: string;
      ide_version: string;
    };
    last_known_plugin_version?: {
      sampled_at: string;
      plugin: string;
      plugin_version: string;
    };
  }>;
  totals_by_feature: Array<{
    feature: string;
    user_initiated_interaction_count: number;
    code_generation_activity_count: number;
    code_acceptance_activity_count: number;
    loc_added_sum: number;
    loc_deleted_sum: number;
    loc_suggested_to_add_sum: number;
    loc_suggested_to_delete_sum: number;
  }>;
  totals_by_language_feature: Array<{
    language: string;
    feature: string;
    code_generation_activity_count: number;
    code_acceptance_activity_count: number;
    loc_added_sum: number;
    loc_deleted_sum: number;
    loc_suggested_to_add_sum: number;
    loc_suggested_to_delete_sum: number;
  }>;
  totals_by_language_model: Array<{
    language: string;
    model: string;
    code_generation_activity_count: number;
    code_acceptance_activity_count: number;
    loc_added_sum: number;
    loc_deleted_sum: number;
    loc_suggested_to_add_sum: number;
    loc_suggested_to_delete_sum: number;
  }>;
  totals_by_model_feature: Array<{
    model: string;
    feature: string;
    user_initiated_interaction_count: number;
    code_generation_activity_count: number;
    code_acceptance_activity_count: number;
    loc_added_sum: number;
    loc_deleted_sum: number;
    loc_suggested_to_add_sum: number;
    loc_suggested_to_delete_sum: number;
  }>;
  used_agent: boolean;
  used_vscode_agent?: boolean | null;
  totals_by_vscode_agent?: VSCodeAgentTotals | null;
  used_chat: boolean;
  used_cli: boolean;
  used_copilot_app?: boolean;
  used_copilot_coding_agent: boolean;
  used_copilot_cloud_agent?: boolean;
  used_copilot_code_review_active?: boolean | null;
  used_copilot_code_review_passive?: boolean | null;
  used_local_byok?: boolean | null;
  totals_by_local_byok?: LocalByokUsageTotals[] | null;
  ai_adoption_phase?: AIAdoptionPhase;
  totals_by_copilot_app?: CopilotAppUsageTotals | null;
  totals_by_cli?: CopilotClientUsageTotals & {
    last_known_cli_version?: {
      sampled_at: string;
      cli_version: string;
    };
  };
}

export interface ReportWindow {
  reportStartDay: string;
  reportEndDay: string;
}

export interface MetricsStats extends ReportWindow {
  uniqueUsers: number;
  chatUsers: number;
  agentUsers: number;
  cliUsers: number;
  codingAgentUsers: number;
  completionOnlyUsers: number;
  enterpriseId: string | null;
  totalRecords: number;
  topLanguage: { name: string; engagements: number };
  topIde: { name: string; entries: number };
  topModel: { name: string; engagements: number };
}

export interface UserSummary {
  user_login: string;
  user_id: number;
  total_user_initiated_interactions: number;
  total_code_acceptance_activities: number;
  total_loc_added: number;
  total_loc_deleted: number;
  total_loc_suggested_to_add: number;
  total_loc_suggested_to_delete: number;
  total_ai_credits_used: number;
  net_loc_contribution: number;
  days_active: number;
  cloud_agent_days: number;
  code_review_days: number;
  top_client: string | null;
  clients_used: string[];
  used_code_completion: boolean;
  used_agent: boolean;
  used_vscode_agent?: boolean | null;
  used_chat: boolean;
  used_cli: boolean;
  used_copilot_app: boolean;
  used_copilot_coding_agent: boolean;
  used_copilot_code_review_active: boolean;
  used_copilot_code_review_passive: boolean;
  used_local_byok?: boolean | null;
  used_auto_mode?: boolean;
  used_custom_model_provider?: boolean;
  has_server_side_only_telemetry?: boolean;
  ai_adoption_phase?: AIAdoptionPhase;
}

// ==========================================
// Global aggregated types (pre-computed from raw metrics)
// ==========================================

export interface IDEStatsData {
  ide: string;
  uniqueUsers: number;
  cliOverlapUsers: number;
  totalEngagements: number;
  totalGenerations: number;
  totalAcceptances: number;
  locAdded: number;
  locDeleted: number;
  locSuggestedToAdd: number;
  locSuggestedToDelete: number;
}

export interface PluginVersionEntry {
  version: string;
  userCount: number;
  usernames: string[];
}

export interface PluginVersionAnalysisData {
  jetbrains: PluginVersionEntry[];
  vscode: PluginVersionEntry[];
  totalUniqueIntellijUsers: number;
  totalUniqueVsCodeUsers: number;
}

export interface LanguageFeatureImpactRow {
  language: string;
  total: number;
  features: Record<string, number>;
}

export interface LanguageFeatureImpactData {
  rows: LanguageFeatureImpactRow[];
  features: string[];
}

export interface DailyLanguageChartData {
  dates: string[];
  languages: string[];
  data: Record<string, Record<string, number>>;
  totals: Record<string, number>;
}

export interface ModelDailyUsageEntry {
  model: string;
  total: number;
  dailyData: Record<string, number>;
  users: number;
}

export type ModelUsageCategory = import('../domain/modelConfig').ModelCategory | 'Uncategorized';

export interface ModelCategoryUsageEntry {
  category: ModelUsageCategory;
  total: number;
  dailyData: Record<string, number>;
  users: number;
}

export interface ModelVendorUsageEntry {
  vendor: import('../domain/modelConfig').ModelVendorGroup;
  total: number;
  dailyData: Record<string, number>;
  users: number;
}

export interface CustomModelUsageEntry {
  model: string;
  interactions: number;
  users: number;
}

export interface CustomModelProviderUsage {
  provider: string;
  interactions: number;
  users: number;
  models: CustomModelUsageEntry[];
}

export interface ModelCategoryDetailRow {
  model: string;
  displayName: string;
  interactions: number;
  sharePercentage: number;
  users: number;
}

export interface FusionAdoptionTrendEntry {
  date: string;
  newUsers: number;
  returningUsers: number;
  totalActiveUsers: number;
  cumulativeUsers: number;
}

export interface DailyLocalByokSessionsEntry {
  date: string;
  sessionsBySurface: Record<string, number>;
}

export interface LocalByokUsageData {
  /** Surfaces ordered by total sessions, descending. */
  surfaces: string[];
  daily: DailyLocalByokSessionsEntry[];
  totalSessions: number;
  totalRequests: number;
  totalUsers: number;
}

export interface ModelBreakdownData {
  allModels: ModelDailyUsageEntry[];
  modelCategories: ModelCategoryUsageEntry[];
  modelVendors: ModelVendorUsageEntry[];
  customModelProviders: CustomModelProviderUsage[];
  autoModels?: ModelDailyUsageEntry[];
  cliModels?: ModelDailyUsageEntry[];
  appModels?: ModelDailyUsageEntry[];
  fusionAdoptionTrend: FusionAdoptionTrendEntry[];
  dates: string[];
  modelTotal: number;
  cliTotal?: number;
  appTotal?: number;
  unknownTotal: number;
}

// ==========================================
// Per-user detailed aggregated types
// ==========================================

export interface UserDayData extends Pick<CopilotMetrics, 'client_telemetry_present' | 'usage_metrics_requirements' | 'pull_requests'> {
  totals_by_client?: ClientUsageTotals[] | null;
  day: string;
  cliCustomizations?: CliCustomizationDaySummary[];
  used_vscode_agent?: boolean | null;
  totals_by_vscode_agent?: VSCodeAgentTotals | null;
  user_initiated_interaction_count: number;
  code_generation_activity_count: number;
  code_acceptance_activity_count: number;
  loc_added_sum: number;
  loc_deleted_sum: number;
  loc_suggested_to_add_sum: number;
  loc_suggested_to_delete_sum: number;
  ai_credits_used: number;
  used_copilot_app?: boolean;
  used_copilot_coding_agent: boolean;
  used_copilot_code_review_active: boolean;
  used_copilot_code_review_passive: boolean;
  used_local_byok?: boolean | null;
  totals_by_feature: Array<{
    feature: string;
    user_initiated_interaction_count: number;
    assumed_user_initiated_interaction_count?: number;
    code_generation_activity_count: number;
    code_acceptance_activity_count: number;
    loc_added_sum: number;
    loc_deleted_sum: number;
    loc_suggested_to_add_sum: number;
    loc_suggested_to_delete_sum: number;
  }>;
  totals_by_ide: Array<{
    ide: string;
    user_initiated_interaction_count: number;
    assumed_user_initiated_interaction_count?: number;
    code_generation_activity_count: number;
    code_acceptance_activity_count: number;
    loc_added_sum: number;
    loc_deleted_sum: number;
    loc_suggested_to_add_sum: number;
    loc_suggested_to_delete_sum: number;
    last_known_plugin_version?: {
      sampled_at: string;
      plugin: string;
      plugin_version: string;
    };
  }>;
  totals_by_language_feature: Array<{
    language: string;
    feature: string;
    code_generation_activity_count: number;
    code_acceptance_activity_count: number;
    loc_added_sum: number;
    loc_deleted_sum: number;
    loc_suggested_to_add_sum: number;
    loc_suggested_to_delete_sum: number;
  }>;
  totals_by_language_model: Array<{
    language: string;
    model: string;
    code_generation_activity_count: number;
    code_acceptance_activity_count: number;
    loc_added_sum: number;
    loc_deleted_sum: number;
    loc_suggested_to_add_sum: number;
    loc_suggested_to_delete_sum: number;
  }>;
  totals_by_model_feature: Array<{
    model: string;
    feature: string;
    user_initiated_interaction_count: number;
    assumed_user_initiated_interaction_count?: number;
    code_generation_activity_count: number;
    code_acceptance_activity_count: number;
    loc_added_sum: number;
    loc_deleted_sum: number;
    loc_suggested_to_add_sum: number;
    loc_suggested_to_delete_sum: number;
  }>;
  totals_by_copilot_app?: CopilotAppUsageTotals | null;
  totals_by_cli?: {
    session_count: number;
    request_count: number;
    prompt_count: number;
    token_usage: {
      output_tokens_sum: number;
      prompt_tokens_sum: number;
      avg_tokens_per_request: number;
    };
    last_known_cli_version?: {
      sampled_at: string;
      cli_version: string;
    };
  };
}

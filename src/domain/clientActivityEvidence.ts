import type { ClientUsageTotals, CopilotClientUsageTotals, CopilotMetrics, UserDayData } from '../types/metrics';
import { getCanonicalUserInitiatedInteractionCount, getTotalUserInitiatedInteractionCount } from './assumedInteractions';
import { isCopilotAppFeature } from './featureCategories';

type EditorRow = CopilotMetrics['totals_by_ide'][number] | CopilotMetrics['totals_by_feature'][number];
type TrafficCounts = Pick<ClientUsageTotals, 'request_count' | 'session_count' | 'token_usage'>;
type CountTest = (value: number) => boolean;

const positive = (value: number) => value > 0;
const nonZero = (value: number) => value !== 0;

function hasEditorCounts(row: EditorRow, matches: CountTest, interactions = row.user_initiated_interaction_count): boolean {
  return matches(interactions)
    || matches(row.code_generation_activity_count)
    || matches(row.code_acceptance_activity_count);
}

function hasLoc(row: EditorRow, matches: CountTest): boolean {
  return matches(row.loc_added_sum)
    || matches(row.loc_deleted_sum)
    || matches(row.loc_suggested_to_add_sum)
    || matches(row.loc_suggested_to_delete_sum);
}

export function hasNonZeroEditorActivity(row: EditorRow): boolean {
  return hasEditorCounts(row, nonZero) || hasLoc(row, nonZero);
}

export function hasWorkingPatternActivity(row: EditorRow): boolean {
  const interactions = 'feature' in row
    ? getCanonicalUserInitiatedInteractionCount(row)
    : row.user_initiated_interaction_count;
  return hasEditorCounts(row, positive, interactions) || hasLoc(row, nonZero);
}

function hasTrafficCounts(row: TrafficCounts, matches: CountTest): boolean {
  return matches(row.request_count)
    || matches(row.session_count)
    || matches(row.token_usage.prompt_tokens_sum)
    || matches(row.token_usage.output_tokens_sum);
}

export function hasPositiveClientTraffic(row: ClientUsageTotals): boolean {
  return hasTrafficCounts(row, positive);
}

export function hasPositiveClientTotals(totals: CopilotClientUsageTotals | undefined): boolean {
  return Boolean(totals && (totals.prompt_count > 0 || hasTrafficCounts(totals, positive)));
}

export function hasNonZeroClientTotals(totals: CopilotClientUsageTotals | undefined): boolean {
  return Boolean(totals && (totals.prompt_count !== 0 || hasTrafficCounts(totals, nonZero)));
}

// Capture before flag defaults and before feature totals can replace a reported App IDE row.
export function captureWorkingPatternSources(metric: CopilotMetrics): NonNullable<CopilotMetrics['workingPatternSources']> {
  return {
    cloudAgent: metric.used_copilot_cloud_agent != null,
    codeReview: metric.used_copilot_code_review_active != null || metric.used_copilot_code_review_passive != null,
    appFlag: metric.used_copilot_app ?? null,
    appIdeActivity: metric.totals_by_ide.some(row =>
      row.ide === 'copilot_app' && (hasEditorCounts(row, positive) || hasLoc(row, positive))
    ),
    vscodeAgents: metric.used_vscode_agent != null || metric.totals_by_vscode_agent != null,
    clientTraffic: metric.totals_by_client != null,
  };
}

// Adoption accepts a reported totals object or feature row even when all counters are zero.
export function hasCopilotAppPresence(metric: CopilotMetrics): boolean {
  return Boolean(metric.used_copilot_app
    || metric.workingPatternSources?.appIdeActivity
    || metric.totals_by_copilot_app
    || metric.totals_by_feature.some(row => isCopilotAppFeature(row.feature)));
}

// Reach and working patterns also inspect their own editor rows and client identities.
export function hasReportedAppActivity(metric: CopilotMetrics): boolean {
  const sources = metric.workingPatternSources;
  const reportedUsage = sources ? sources.appFlag === true || sources.appIdeActivity : metric.used_copilot_app;
  return Boolean(reportedUsage) || hasPositiveClientTotals(metric.totals_by_copilot_app ?? undefined);
}

export function hasCopilotAppDayActivity(day: UserDayData): boolean {
  return Boolean(day.used_copilot_app)
    || hasPositiveClientTotals(day.totals_by_copilot_app ?? undefined)
    || day.totals_by_feature.some(row => isCopilotAppFeature(row.feature) && hasEditorCounts(row, positive))
    || day.totals_by_ide.some(row => row.ide === 'copilot_app' && getTotalUserInitiatedInteractionCount(row) > 0);
}

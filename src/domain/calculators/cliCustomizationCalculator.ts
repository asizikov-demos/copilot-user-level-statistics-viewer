import {
  CLI_CUSTOMIZATION_CATEGORIES,
  type CliCustomizationCategory,
  type CliCustomizationCounts,
  type CliCustomizationDaySummary,
  type CliCustomizationFields,
  type CliCustomizationSummary,
} from '../../types/cliCustomizations';

interface CategoryAccumulator {
  recordCount: number;
  entriesReportedRecords: number;
  distinctReportedRecords: number;
  activeRecords: number;
  distinctSum: number;
  observedInteractions: number;
  legacyEntryCount: number;
  hasMissingCount: boolean;
  items: Map<string, { interactionCount: number; activeDays: Set<string>; hasMissingCount: boolean }>;
}

export type CliCustomizationAccumulator = Record<CliCustomizationCategory, CategoryAccumulator>;

function createCategoryAccumulator(): CategoryAccumulator {
  return {
    recordCount: 0,
    entriesReportedRecords: 0,
    distinctReportedRecords: 0,
    activeRecords: 0,
    distinctSum: 0,
    observedInteractions: 0,
    legacyEntryCount: 0,
    hasMissingCount: false,
    items: new Map(),
  };
}

export function createCliCustomizationAccumulator(): CliCustomizationAccumulator {
  return {
    skill: createCategoryAccumulator(),
    custom_agent: createCategoryAccumulator(),
    mcp: createCategoryAccumulator(),
    slash_cmd: createCategoryAccumulator(),
  };
}

function requireCount(value: number | null | undefined): number {
  if (value == null || !Number.isSafeInteger(value) || value < 0) {
    throw new Error('Invalid CLI customization count: expected a nonnegative integer.');
  }
  return value;
}

function optionalCount(value: number | null | undefined) {
  return value == null ? null : requireCount(value);
}

function interactionCounts(entry: CliCustomizationCounts): CliCustomizationCounts {
  // A modern zero supersedes the legacy alias, even when the alias is invalid.
  return entry.interaction_count == null
    ? { user_initiated_interaction_count: optionalCount(entry.user_initiated_interaction_count) }
    : { interaction_count: requireCount(entry.interaction_count) };
}

/** Validate at upload, but retain only the inputs needed to build both profile summaries. */
export function snapshotCliCustomizations(metric: CliCustomizationFields & { day: string }): CliCustomizationFields {
  let checkSorting = false;
  function name(value: string) {
    if (typeof value !== 'string') checkSorting = true;
    return value;
  }
  function snapshot<T>(entries: Iterable<T> | null | undefined, copy: (entry: T) => T) {
    if (entries == null) return;
    return (Array.isArray(entries) ? entries : [...entries]).map(copy);
  }
  const fields = {
    distinct_skill_use_count: optionalCount(metric.distinct_skill_use_count),
    distinct_custom_agent_use_count: optionalCount(metric.distinct_custom_agent_use_count),
    distinct_mcp_use_count: optionalCount(metric.distinct_mcp_use_count),
    distinct_slash_cmd_use_count: optionalCount(metric.distinct_slash_cmd_use_count),
    totals_by_skill: snapshot(metric.totals_by_skill, entry => ({ skill: name(entry.skill), ...interactionCounts(entry) })),
    totals_by_custom_agent: snapshot(metric.totals_by_custom_agent, entry => ({
      custom_agent: name(entry.custom_agent), ...interactionCounts(entry),
    })),
    totals_by_mcp: snapshot(metric.totals_by_mcp, entry => ({ mcp: name(entry.mcp), ...interactionCounts(entry) })),
    totals_by_slash_cmd: snapshot(metric.totals_by_slash_cmd, entry => ({
      slash_cmd: name(entry.slash_cmd), ...interactionCounts(entry),
    })),
  };
  // Non-string names can fail during tie sorting. Keep that failure at upload.
  if (checkSorting) computeDailyCliCustomizations(metric);
  return fields;
}

function accumulateCategory<Entry extends CliCustomizationCounts>(
  accumulator: CategoryAccumulator,
  entries: Entry[] | null | undefined,
  distinctCount: number | null | undefined,
  day: string,
  getName: (entry: Entry) => string,
): void {
  accumulator.recordCount++;
  if (distinctCount != null) {
    const count = requireCount(distinctCount);
    accumulator.distinctReportedRecords++;
    accumulator.distinctSum += count;
    if (count > 0) accumulator.activeRecords++;
  }
  if (entries == null) return;

  accumulator.entriesReportedRecords++;
  for (const entry of entries) {
    // Older exports used this alias; a reported modern zero must take precedence.
    const reportedCount = entry.interaction_count ?? entry.user_initiated_interaction_count;
    const count = optionalCount(reportedCount);
    if (entry.interaction_count == null && entry.user_initiated_interaction_count != null) {
      accumulator.legacyEntryCount++;
    }
    const name = getName(entry);
    let item = accumulator.items.get(name);
    if (!item) {
      item = { interactionCount: 0, activeDays: new Set(), hasMissingCount: false };
      accumulator.items.set(name, item);
    }
    if (count === null) {
      accumulator.hasMissingCount = true;
      item.hasMissingCount = true;
      continue;
    }
    item.interactionCount += count;
    if (count > 0) item.activeDays.add(day);
    accumulator.observedInteractions += count;
  }
}

export function accumulateCliCustomizations(
  accumulator: CliCustomizationAccumulator,
  metric: CliCustomizationFields & { day: string },
): void {
  accumulateCategory(accumulator.skill, metric.totals_by_skill, metric.distinct_skill_use_count, metric.day, entry => entry.skill);
  accumulateCategory(accumulator.custom_agent, metric.totals_by_custom_agent, metric.distinct_custom_agent_use_count, metric.day, entry => entry.custom_agent);
  accumulateCategory(accumulator.mcp, metric.totals_by_mcp, metric.distinct_mcp_use_count, metric.day, entry => entry.mcp);
  accumulateCategory(accumulator.slash_cmd, metric.totals_by_slash_cmd, metric.distinct_slash_cmd_use_count, metric.day, entry => entry.slash_cmd);
}

export function computeCliCustomizations(
  accumulator: CliCustomizationAccumulator,
): CliCustomizationSummary[] {
  return CLI_CUSTOMIZATION_CATEGORIES.map(category => {
    const state = accumulator[category];
    return {
      category,
      recordCount: state.recordCount,
      entriesReportedRecords: state.entriesReportedRecords,
      distinctReportedRecords: state.distinctReportedRecords,
      activeRecords: state.distinctReportedRecords > 0 ? state.activeRecords : null,
      summedDailyDistinctItems: state.distinctReportedRecords > 0 ? state.distinctSum : null,
      averageDistinctItems: state.distinctReportedRecords > 0
        ? state.distinctSum / state.distinctReportedRecords
        : null,
      observedInteractions: state.entriesReportedRecords > 0 && !state.hasMissingCount
        ? state.observedInteractions
        : null,
      legacyEntryCount: state.legacyEntryCount,
      items: Array.from(state.items, ([name, item]) => ({
        name,
        interactionCount: item.hasMissingCount ? null : item.interactionCount,
        daysInvoked: item.hasMissingCount ? null : item.activeDays.size,
        averagePerDay: !item.hasMissingCount && item.activeDays.size > 0
          ? item.interactionCount / item.activeDays.size
          : null,
      }))
        .sort((a, b) => (b.interactionCount ?? -1) - (a.interactionCount ?? -1) || a.name.localeCompare(b.name)),
    };
  });
}

export function computeDailyCliCustomizations(
  metric: CliCustomizationFields & { day: string },
): CliCustomizationDaySummary[] {
  const accumulator = createCliCustomizationAccumulator();
  accumulateCliCustomizations(accumulator, metric);
  return computeCliCustomizations(accumulator).map(summary => ({
    category: summary.category,
    observedInteractions: summary.observedInteractions,
    distinctItems: summary.averageDistinctItems,
    legacyEntryCount: summary.legacyEntryCount,
    items: summary.items,
  }));
}

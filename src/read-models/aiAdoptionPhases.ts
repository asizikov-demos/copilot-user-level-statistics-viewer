import type { AggregatedMetrics } from '../types/aggregatedMetrics';

export interface AiAdoptionPhaseReadModel {
  aiAdoptionPhaseData: AggregatedMetrics['ai']['aiAdoptionPhaseData'];
  aiAdoptionPhaseVersions: string[];
}

export function selectAiAdoptionPhaseReadModel(
  metrics: AggregatedMetrics
): AiAdoptionPhaseReadModel {
  return {
    aiAdoptionPhaseData: metrics.ai.aiAdoptionPhaseData,
    aiAdoptionPhaseVersions: metrics.ai.aiAdoptionPhaseVersions,
  };
}

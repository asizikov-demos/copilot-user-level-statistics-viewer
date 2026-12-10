'use client';

import { useMemo } from 'react';
import { useTheme } from '@primer/react';
import type { FusionTier, ModelSelectionRequests } from '../../types/metrics';
import { isUnknownModelName } from '../../domain/modelConfig';
import CompositionChartCard from './CompositionChartCard';
import { chartColors, getSequentialColor } from './utils/chartColors';

const TIER_LABELS: Record<FusionTier, string> = {
  fusion_standard: 'Fusion Standard',
  fusion_high: 'Fusion High',
  fusion_max: 'Fusion Max',
};

interface FusionModelSelectionChartsProps {
  data: Pick<ModelSelectionRequests, 'reportedRecords' | 'fusionTiers'>;
}

export default function FusionModelSelectionCharts({ data }: FusionModelSelectionChartsProps) {
  const { colorScheme } = useTheme();

  const tiers = useMemo(() => {
    // Rank models across all tiers so each model keeps one color on every card.
    const totals = new Map<string, number>();
    for (const { models } of data.fusionTiers) {
      for (const { model, requestCount } of models) {
        totals.set(model, (totals.get(model) ?? 0) + requestCount);
      }
    }
    const colorIndex = new Map(
      [...totals]
        .filter(([model]) => !isUnknownModelName(model))
        .sort(([a, aCount], [b, bCount]) => bCount - aCount || a.localeCompare(b))
        .map(([model], index) => [model, index]),
    );

    return data.fusionTiers.map(({ tier, models }) => ({
      tier,
      label: TIER_LABELS[tier],
      total: models.reduce((sum, entry) => sum + entry.requestCount, 0),
      entries: models.map(({ model, requestCount }) => {
        const index = colorIndex.get(model);
        return {
          label: model,
          value: requestCount,
          color: index === undefined ? chartColors.gray.solid : getSequentialColor(index),
        };
      }),
    }));
  }, [data.fusionTiers, colorScheme]);

  const fusionTotal = tiers.reduce((sum, tier) => sum + tier.total, 0);

  return (
    <div className="space-y-4">
      <p className="text-sm text-muted">
        Models chosen by Fusion routing, using successful model requests across all clients.
        {' '}{fusionTotal.toLocaleString()} requests were routed by Fusion. Each chart shows which models
        received a tier&apos;s requests; requests are model calls, not prompts or user interactions.
      </p>
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        {tiers.map(({ tier, label, entries }) => (
          <CompositionChartCard
            key={tier}
            title={label}
            description="Models selected by request count."
            emptyState={data.reportedRecords === 0
              ? 'Client model traffic not reported'
              : `No ${label} requests reported`}
            entries={entries}
            unit="requests"
            label={`${label} model selection`}
          />
        ))}
      </div>
    </div>
  );
}

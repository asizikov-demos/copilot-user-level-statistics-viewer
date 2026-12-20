import { describe, expect, it } from 'vitest';
import { makeAggregatedMetrics } from '../../__tests__/factories/aggregatedMetrics';
import type { ClientTelemetryWarning } from '../../domain/calculators/clientTelemetryCalculator';
import { selectClientVersionsReadModel } from '../clients';

const warnings: ClientTelemetryWarning[] = [
  {
    ide: 'vscode',
    version: '1.98.0',
    versionKind: 'ide',
    userCount: 3,
    action: 'upgrade',
    recommendation: 'Upgrade VS Code',
  },
  {
    ide: 'jetbrains',
    version: '1.5.0',
    versionKind: 'plugin',
    userCount: 1,
    action: 'verify',
    recommendation: 'Verify plugin telemetry',
  },
];

function makeMetricsWithWarnings() {
  const defaults = makeAggregatedMetrics();
  return makeAggregatedMetrics({
    clients: { ...defaults.clients, telemetryWarnings: warnings },
  });
}

describe('telemetry warnings pass-through', () => {
  it('exposes aggregate client telemetry warnings unchanged for Fleet Health', () => {
    expect(selectClientVersionsReadModel(makeMetricsWithWarnings()).telemetryWarnings).toEqual(warnings);
  });
});

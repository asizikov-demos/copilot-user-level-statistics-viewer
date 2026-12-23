import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { makeUserDay } from '../../../../../__tests__/factories/metrics';
import { makeFeatureTotal, makeIdeTotal } from '../../../../../__tests__/factories/metricTotals';
import ClientActivityChart from './helpers/PreparedClientActivityChart';

describe('ClientActivityChart', () => {
  it.each([false, true])('sorts clients by displayed interactions with CLI present: %s', (includeCli) => {
    const ideAggregates = [
      makeIdeTotal('copilot_app'),
      makeIdeTotal('intellij', 20),
      makeIdeTotal('vscode', 10, { assumed_user_initiated_interaction_count: 40 }),
    ];
    const originalAggregates = structuredClone(ideAggregates);
    const day = makeUserDay({
      used_copilot_app: true,
      totals_by_ide: ideAggregates,
      totals_by_feature: includeCli ? [makeFeatureTotal('copilot_cli', 30)] : [],
    });
    const markup = renderToStaticMarkup(
      <ClientActivityChart
        ideAggregates={ideAggregates}
        days={[day]}
        reportStartDay={day.day}
        reportEndDay={day.day}
      />,
    );
    const table = markup.match(/<table\b[\s\S]*?<\/table>/)?.[0] ?? '';
    const names = [...table.matchAll(/<span>([^<]+)<\/span>/g)].map(match => match[1]);

    expect(table).toContain('>Client</th>');
    expect(table).not.toContain('>IDE</th>');
    expect(names).toEqual(includeCli
      ? ['VS Code', 'Copilot CLI', 'JetBrains', 'Copilot App']
      : ['VS Code', 'JetBrains', 'Copilot App']);
    expect(ideAggregates).toEqual(originalAggregates);
  });
});

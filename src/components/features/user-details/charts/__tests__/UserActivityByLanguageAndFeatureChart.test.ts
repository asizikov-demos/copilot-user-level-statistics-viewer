// @vitest-environment jsdom
import { createElement } from 'react';
import { cleanup, render } from '@testing-library/react';
import { afterEach, describe, it, expect, vi } from 'vitest';
import type { ChartOptions, TooltipItem } from 'chart.js';
import UserActivityByLanguageAndFeatureChart, { buildLanguageBarChartData } from '../UserActivityByLanguageAndFeatureChart';
import { getLanguageColor } from '../../../../charts/utils/chartColors';
import { formatShortDate } from '../../../../../utils/formatters';
import { makeUserDay } from '../../../../../__tests__/factories/metrics';
import { makeLanguageFeatureTotal } from '../../../../../__tests__/factories/metricTotals';

const captureOptions = vi.hoisted(() => vi.fn());
vi.mock('../../../../charts/ActivityBreakdownChart', () => ({
  default: ({ barChartOptions }: { barChartOptions: ChartOptions<'bar'> }) => {
    captureOptions(barChartOptions);
    return null;
  },
}));

afterEach(cleanup);

describe('UserActivityByLanguageAndFeatureChart data construction', () => {
  it('filters zero values from the tooltip without hiding nonzero values', () => {
    render(createElement(UserActivityByLanguageAndFeatureChart, {
      languageFeatureAggregates: [],
      days: [],
      reportStartDay: '2024-01-01',
      reportEndDay: '2024-01-03',
    }));

    const options: ChartOptions<'bar'> = captureOptions.mock.lastCall![0];
    const filter = options.plugins?.tooltip?.filter;
    expect(filter).toBeDefined();
    const item = (value: number) => ({ parsed: { x: 0, y: value } }) as TooltipItem<'bar'>;
    const data = { labels: [], datasets: [] };
    expect(filter!(item(0), 0, [], data)).toBe(false);
    expect(filter!(item(4), 0, [], data)).toBe(true);
    expect(filter!(item(-1), 0, [], data)).toBe(true);
  });

  it('pads the full report range with zero-generation days for missing dates', () => {
    const days = [
      makeUserDay({ day: '2024-01-01', totals_by_language_feature: [makeLanguageFeatureTotal('typescript', 'code_completion', { code_generation_activity_count: 5 })] }),
      makeUserDay({ day: '2024-01-03', totals_by_language_feature: [makeLanguageFeatureTotal('typescript', 'code_completion', { code_generation_activity_count: 3 })] }),
    ];

    const result = buildLanguageBarChartData(days, '2024-01-01', '2024-01-03');

    expect(result.labels).toHaveLength(3);
    expect(result.labels[1]).toBe(formatShortDate('2024-01-02'));
    expect(result.datasets).toHaveLength(1);
    expect(result.datasets[0].label).toBe('typescript');
    expect(result.datasets[0].data).toEqual([5, 0, 3]);
  });

  it('excludes "unknown" and empty-string languages', () => {
    const days = [
      makeUserDay({
        day: '2024-01-01',
        totals_by_language_feature: [
          makeLanguageFeatureTotal('typescript', 'code_completion', { code_generation_activity_count: 5 }),
          makeLanguageFeatureTotal('unknown', 'code_completion', { code_generation_activity_count: 10 }),
          makeLanguageFeatureTotal('', 'code_completion', { code_generation_activity_count: 2 }),
        ],
      }),
    ];

    const result = buildLanguageBarChartData(days, '2024-01-01', '2024-01-01');

    expect(result.datasets.map(d => d.label)).toEqual(['typescript']);
  });

  it('filters out datasets where every day has zero generations', () => {
    const days = [
      makeUserDay({ day: '2024-01-01', totals_by_language_feature: [makeLanguageFeatureTotal('typescript', 'code_completion', { code_generation_activity_count: 5 })] }),
    ];

    const result = buildLanguageBarChartData(days, '2024-01-01', '2024-01-02');

    expect(result.datasets).toHaveLength(1);
    expect(result.datasets[0].label).toBe('typescript');
  });

  it('uses shared language colors from chartColors', () => {
    const days = [
      makeUserDay({
        day: '2024-01-01',
        totals_by_language_feature: [
          makeLanguageFeatureTotal('go', 'code_completion', { code_generation_activity_count: 1 }),
          makeLanguageFeatureTotal('rust', 'code_completion', { code_generation_activity_count: 2 }),
        ],
      }),
    ];

    const result = buildLanguageBarChartData(days, '2024-01-01', '2024-01-01');

    // Languages are sorted alphabetically: go (index 0), rust (index 1)
    expect(result.datasets[0].backgroundColor).toBe(getLanguageColor('go', 0));
    expect(result.datasets[1].backgroundColor).toBe(getLanguageColor('rust', 1));
  });

  it('keeps more than eight active language series distinguishable', () => {
    const languages = [
      'assembly',
      'bash',
      'c',
      'cpp',
      'csharp',
      'go',
      'java',
      'javascript',
      'python',
      'typescript',
    ];
    const days = [
      makeUserDay({
        day: '2024-01-01',
        totals_by_language_feature: languages.map((language, index) =>
          makeLanguageFeatureTotal(language, 'code_completion', { code_generation_activity_count: index + 1 })
        ),
      }),
    ];

    const result = buildLanguageBarChartData(days, '2024-01-01', '2024-01-01');
    const colors = result.datasets.map(dataset => dataset.backgroundColor);

    expect(result.datasets).toHaveLength(languages.length);
    expect(new Set(colors).size).toBe(languages.length);
  });

  it('covers the full report range with correct label count even when no days are provided', () => {
    const result = buildLanguageBarChartData([], '2024-01-01', '2024-01-03');

    expect(result.labels).toHaveLength(3);
    expect(result.datasets).toHaveLength(0);
  });
});

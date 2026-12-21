'use client';

import type { ChartDataset } from 'chart.js';
import { readChartToken, toRgbColor, withAlpha } from './chartTheme';

type LineDataset = Omit<ChartDataset<'line', (number | null)[]>, 'tooltip'>;

/**
 * Centralized dataset styling presets for Chart.js charts.
 * Reduces duplication across chart components.
 */

/**
 * Default styling for line chart datasets
 */
export const lineDatasetDefaults = {
  borderWidth: 2,
  fill: false,
  tension: 0.1,
  pointBorderColor: 'white',
  pointBorderWidth: 2,
  pointRadius: 4,
  pointHoverRadius: 6,
};

/**
 * Default styling for filled area line charts
 */
export const filledLineDatasetDefaults = {
  ...lineDatasetDefaults,
  fill: true,
};

/**
 * Default styling for bar chart datasets
 */
export const barDatasetDefaults = {
  borderWidth: 1,
};

/**
 * Creates a line dataset with consistent styling
 * @param color - RGB or hex color string (e.g., `chartColors.green.solid`)
 * @param label - Dataset label
 * @param data - Array of data points
 * @param options - Additional options to override defaults
 */
export function createLineDataset(
  color: string,
  label: string,
  data: (number | null)[],
  options: Partial<LineDataset> = {}
): LineDataset {
  const alphaColor = withAlpha(color, 0.1);

  return {
    ...lineDatasetDefaults,
    label,
    data,
    borderColor: color,
    backgroundColor: alphaColor,
    pointBackgroundColor: color,
    ...options,
  };
}

/**
 * Creates a filled area line dataset with consistent styling
 * @param color - RGB or hex color string (e.g., `chartColors.blue.solid`)
 * @param label - Dataset label
 * @param data - Array of data points
 * @param options - Additional options to override defaults
 */
export function createFilledLineDataset(
  color: string,
  label: string,
  data: (number | null)[],
  options: Partial<LineDataset> = {}
): LineDataset {
  return createLineDataset(color, label, data, { fill: true, ...options });
}

/**
 * Creates a bar dataset with consistent styling
 * @param color - RGB or HSL color string
 * @param label - Dataset label
 * @param data - Array of data points
 * @param options - Additional options to override defaults
 */
export function createBarDataset<T extends number | null>(
  color: string,
  label: string,
  data: T[],
  options: Record<string, unknown> = {}
) {
  return {
    ...barDatasetDefaults,
    label,
    data,
    backgroundColor: color,
    borderColor: color,
    ...options,
  };
}

/**
 * Default styling for radar chart datasets
 */
export const radarDatasetDefaults = {
  borderWidth: 2,
  pointBorderWidth: 2,
  pointRadius: 5,
};

/**
 * Creates a radar chart dataset with consistent styling.
 * Background fill is derived from the border color at 0.2 opacity; points are outlined
 * with the Primer default background color.
 * @param color - RGB or hex color string (e.g., `chartColors.indigo.solid`)
 * @param label - Dataset label
 * @param data - Array of data points
 * @param options - Additional options to override defaults
 */
export function createRadarDataset(
  color: string,
  label: string,
  data: Array<number | null>,
  options: Record<string, unknown> = {}
) {
  return {
    ...radarDatasetDefaults,
    label,
    data,
    backgroundColor: withAlpha(color, 0.2),
    borderColor: color,
    pointBackgroundColor: color,
    pointBorderColor: toRgbColor(readChartToken('bgColor-default')),
    ...options,
  };
}

/**
 * Default styling for doughnut/pie chart datasets
 */
export const doughnutDatasetDefaults = {
  borderWidth: 1,
};

/**
 * Creates a doughnut (or pie) chart dataset with consistent styling. Segments are separated
 * with the Primer default background color; pass `borderColor` to match another surface.
 * @param dataValues - Array of numeric values for each segment
 * @param backgroundColors - Array of colors for each segment (one per data value)
 * @param options - Additional options to override defaults
 */
export function createDoughnutDataset(
  dataValues: number[],
  backgroundColors: string[],
  options: Record<string, unknown> = {}
) {
  return {
    ...doughnutDatasetDefaults,
    borderColor: toRgbColor(readChartToken('bgColor-default')),
    data: dataValues,
    backgroundColor: backgroundColors,
    ...options,
  };
}

export function computeRetentionRates(
  data: Array<{ returningUsers: number; totalActiveUsers: number }>
): (number | null)[] {
  return data.map(d =>
    d.totalActiveUsers > 0 ? Math.round((d.returningUsers / d.totalActiveUsers) * 1000) / 10 : null
  );
}

export function computeAverageRetention(
  data: Array<{ returningUsers: number; totalActiveUsers: number }>
): number {
  const totalReturning = data.reduce((sum, d) => sum + d.returningUsers, 0);
  const totalActive = data.reduce((sum, d) => sum + d.totalActiveUsers, 0);
  if (totalActive === 0) return 0;
  return Math.round((totalReturning / totalActive) * 1000) / 10;
}

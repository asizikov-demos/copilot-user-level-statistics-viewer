'use client';

import {
  Chart as ChartJS,
  CategoryScale,
  LinearScale,
  RadialLinearScale,
  PointElement,
  LineElement,
  BarElement,
  ArcElement,
  RadarController,
  Title,
  Tooltip,
  Legend,
  Filler,
} from 'chart.js';
import { onChartThemeRefresh, resolveChartTheme } from './chartTheme';

let isRegistered = false;

/**
 * Applies Primer tokens (font stack, text and grid colors) to Chart.js defaults.
 */
export function applyChartTheme(): void {
  const theme = resolveChartTheme();
  ChartJS.defaults.font.family = theme.fontFamily;
  ChartJS.defaults.color = theme.textColor;
  ChartJS.defaults.borderColor = theme.gridColor;
}

/**
 * Registers all Chart.js components once. Safe to call multiple times.
 * Import and call this function in any component that uses Chart.js.
 */
export function registerChartJS(): void {
  if (isRegistered) return;

  ChartJS.register(
    CategoryScale,
    LinearScale,
    RadialLinearScale,
    PointElement,
    LineElement,
    BarElement,
    ArcElement,
    RadarController,
    Title,
    Tooltip,
    Legend,
    Filler
  );
  applyChartTheme();

  isRegistered = true;
}

onChartThemeRefresh(applyChartTheme);

export { ChartJS };

import { afterEach, describe, expect, it, vi } from 'vitest';
import { applyChartTheme, ChartJS, registerChartJS } from './chartSetup';
import { LIGHT_THEME_TOKEN_FALLBACKS, refreshChartTheme, resetChartThemeCache } from './chartTheme';

function stubMutedForeground(color: string) {
  vi.stubGlobal('document', { documentElement: {} });
  vi.stubGlobal('getComputedStyle', () => ({
    getPropertyValue: (name: string) => (name === '--fgColor-muted' ? color : ''),
  }));
}

afterEach(() => {
  vi.unstubAllGlobals();
  resetChartThemeCache();
  applyChartTheme();
});

describe('registerChartJS', () => {
  it('registers cartesian, arc and radar components and applies Primer defaults', () => {
    registerChartJS();

    expect(ChartJS.registry.getElement('bar')).toBeDefined();
    expect(ChartJS.registry.getElement('line')).toBeDefined();
    expect(ChartJS.registry.getElement('arc')).toBeDefined();
    expect(ChartJS.registry.getScale('radialLinear')).toBeDefined();
    expect(ChartJS.registry.getController('radar')).toBeDefined();
    expect(ChartJS.defaults.font.family).toBe(LIGHT_THEME_TOKEN_FALLBACKS['fontStack-system']);
    expect(ChartJS.defaults.color).toBe('rgb(89, 99, 110)');
    expect(ChartJS.defaults.borderColor).toBe('rgba(209, 217, 224, 0.7)');
  });
});

describe('chart theme refresh', () => {
  it('re-themes loaded Chart.js defaults when the document theme changes', () => {
    applyChartTheme();
    stubMutedForeground('#010203');

    refreshChartTheme();

    expect(ChartJS.defaults.color).toBe('rgb(1, 2, 3)');
  });

  it('themes Chart.js loaded after a theme switch and keeps following later switches', async () => {
    vi.resetModules();
    const theme = await import('./chartTheme');
    stubMutedForeground('#040506');
    theme.refreshChartTheme();

    const setup = await import('./chartSetup');
    setup.registerChartJS();
    expect(setup.ChartJS.defaults.color).toBe('rgb(4, 5, 6)');

    stubMutedForeground('#070809');
    theme.refreshChartTheme();
    expect(setup.ChartJS.defaults.color).toBe('rgb(7, 8, 9)');
  });
});

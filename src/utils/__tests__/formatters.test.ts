import { describe, expect, it } from 'vitest';
import { KNOWN_MODELS } from '../../domain/modelConfig';
import { formatCompactNumber, formatDeletedLines, formatModelDisplayName, formatNumber } from '../formatters';

describe('formatModelDisplayName', () => {
  it('uses the catalog display name for every known model', () => {
    for (const model of KNOWN_MODELS) {
      expect(formatModelDisplayName(model.name)).toBe(model.displayName);
    }
  });

  it('falls back to capitalized, space-separated names for unrecognized models', () => {
    expect(formatModelDisplayName('some-new-model')).toBe('Some new model');
  });

  it.each(['', 'unknown'])('labels %j as Unknown Model', modelName => {
    expect(formatModelDisplayName(modelName)).toBe('Unknown Model');
  });
});

describe('formatDeletedLines', () => {
  const oneDecimal = (value: number) => formatNumber(value, 1);

  it('shows zero without a sign for every formatter and minus character', () => {
    expect(formatDeletedLines(0)).toBe('0');
    expect(formatDeletedLines(-0)).toBe('0');
    expect(formatDeletedLines(0, formatCompactNumber, '−')).toBe('0');
    expect(formatDeletedLines(0, value => value.toFixed(1))).toBe('0.0');
  });

  it('drops the sign only when the average rounds to zero', () => {
    expect(formatDeletedLines(0.04, oneDecimal)).toBe('0');
    expect(formatDeletedLines(0.05, oneDecimal)).toBe('-0.1');
  });

  it('keeps the formatting and minus character of nonzero values', () => {
    expect(formatDeletedLines(1234)).toBe(`-${(1234).toLocaleString()}`);
    expect(formatDeletedLines(1234, formatCompactNumber, '−')).toBe('−1.2K');
  });
});

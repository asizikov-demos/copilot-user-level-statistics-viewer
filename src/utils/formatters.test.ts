import { describe, it, expect } from 'vitest';
import {
  formatAiAdoptionPhase,
  formatAiAdoptionPhaseName,
  formatAiCreditCost,
  formatDate,
  formatLongDate,
  formatShortDate,
  generateDateRange,
} from './formatters';

describe('formatters', () => {
  describe('date formatting', () => {
    it.each(['UTC', 'America/Los_Angeles', 'Asia/Tokyo'])(
      'formats report date keys consistently in %s',
      timezone => {
        const originalTimezone = process.env.TZ;
        process.env.TZ = timezone;

        try {
          expect(formatShortDate('2024-01-15')).toBe('Jan 15');
          expect(formatDate('2024-01-15')).toBe('Jan 15, 2024');
          expect(formatLongDate('2024-01-15')).toBe('January 15, 2024');
          expect(formatDate('2024-01-15', {
            month: 'short',
            day: 'numeric',
            timeZone: 'America/Los_Angeles',
          })).toBe('Jan 15');
        } finally {
          if (originalTimezone === undefined) {
            delete process.env.TZ;
          } else {
            process.env.TZ = originalTimezone;
          }
        }
      },
    );

    it.each(['not-a-date', '2024-02-30'])(
      'preserves invalid input instead of rendering an invalid date label: %s',
      invalidDate => {
        expect(formatDate(invalidDate)).toBe(invalidDate);
      },
    );
  });

  describe('generateDateRange', () => {
    it('returns a single date when start equals end', () => {
      expect(generateDateRange('2024-01-15', '2024-01-15')).toEqual(['2024-01-15']);
    });

    it('returns all dates inclusive for a multi-day range', () => {
      expect(generateDateRange('2024-01-13', '2024-01-15')).toEqual([
        '2024-01-13',
        '2024-01-14',
        '2024-01-15',
      ]);
    });

    it('returns an empty array when start is after end', () => {
      expect(generateDateRange('2024-01-15', '2024-01-13')).toEqual([]);
    });

    it('correctly crosses a month boundary', () => {
      const result = generateDateRange('2024-01-30', '2024-02-02');
      expect(result).toEqual(['2024-01-30', '2024-01-31', '2024-02-01', '2024-02-02']);
    });

    it('correctly crosses a year boundary', () => {
      const result = generateDateRange('2024-12-30', '2025-01-02');
      expect(result).toEqual(['2024-12-30', '2024-12-31', '2025-01-01', '2025-01-02']);
    });
  });

  describe('AI adoption phase formatters', () => {
    it('formats known phase numbers using GitHub adoption labels', () => {
      expect(formatAiAdoptionPhase({ phase_number: 0, phase: 'No Cohort', version: 'v1' })).toBe('Phase 0 — Chat-first users');
      expect(formatAiAdoptionPhase({ phase_number: 1, phase: 'Phase 1', version: 'v1' })).toBe('Phase 1 — Code first');
      expect(formatAiAdoptionPhase({ phase_number: 2, phase: 'Phase 2', version: 'v1' })).toBe('Phase 2 — Agent first');
      expect(formatAiAdoptionPhase({ phase_number: 3, phase: 'Phase 3', version: 'v1' })).toBe('Phase 3 — Multi-agent');
    });

    it('formats phase names without phase numbers for compact header display', () => {
      expect(formatAiAdoptionPhaseName({ phase_number: 0, phase: 'No Cohort', version: 'v1' })).toBe('Chat-first users');
      expect(formatAiAdoptionPhaseName({ phase_number: 2, phase: 'Phase 2', version: 'v1' })).toBe('Agent first');
    });

    it('falls back to API-provided values for unknown phases', () => {
      expect(formatAiAdoptionPhase({ phase_number: 2, phase: 'Experimental', version: 'v3' })).toBe('Experimental');
      expect(formatAiAdoptionPhaseName({ phase_number: 4, phase: 'Experimental', version: 'v2' })).toBe('Experimental');
    });

    it('uses the reported version for the two agent phases', () => {
      expect(formatAiAdoptionPhase({ phase_number: 2, phase: 'Phase 2', version: 'v2' })).toBe('Phase 2 — Agent use');
      expect(formatAiAdoptionPhaseName({ phase_number: 3, phase: 'Phase 3', version: 'v2' })).toBe('Agent first');
    });

    it('formats missing phase data as not available', () => {
      expect(formatAiAdoptionPhase()).toBe('N/A');
      expect(formatAiAdoptionPhaseName()).toBe('N/A');
    });
  });

  describe('formatAiCreditCost', () => {
    it('formats AI credits as USD cost at one cent per credit', () => {
      expect(formatAiCreditCost(55.053015)).toBe('$0.55');
      expect(formatAiCreditCost(60)).toBe('$0.60');
    });
  });
});

/**
 * Centralized formatting utilities for consistent display across the application.
 */
import type { AIAdoptionPhase } from '../types/metrics';
import { phaseDefinition } from '../domain/aiAdoptionPhases';
import { getModelDisplayName } from '../domain/modelConfig';

const ISO_DATE_ONLY_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/;

function parseIsoDateOnly(dateString: string): Date | null {
  const match = ISO_DATE_ONLY_PATTERN.exec(dateString);
  if (!match) return null;

  const date = new Date(`${dateString}T00:00:00Z`);
  const [, year, month, day] = match;
  if (
    Number.isNaN(date.getTime())
    || date.getUTCFullYear() !== Number(year)
    || date.getUTCMonth() + 1 !== Number(month)
    || date.getUTCDate() !== Number(day)
  ) {
    return null;
  }

  return date;
}

/**
 * Format a date string for display.
 * @param dateString - ISO date string (YYYY-MM-DD)
 * @param options - Intl.DateTimeFormatOptions for customization
 * @returns Formatted date string
 */
export function formatDate(
  dateString: string,
  options: Intl.DateTimeFormatOptions = {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  }
): string {
  if (!dateString) return '';
  try {
    const isDateOnly = ISO_DATE_ONLY_PATTERN.test(dateString);
    const date = isDateOnly ? parseIsoDateOnly(dateString) : new Date(dateString);
    if (date === null) return dateString;
    if (Number.isNaN(date.getTime())) return dateString;

    return date.toLocaleDateString(
      'en-US',
      isDateOnly ? { ...options, timeZone: 'UTC' } : options,
    );
  } catch {
    return dateString;
  }
}

/**
 * Format a date for short display (e.g., "Jan 15").
 */
export function formatShortDate(dateString: string): string {
  return formatDate(dateString, { month: 'short', day: 'numeric' });
}

/**
 * Format a date with full month name.
 */
export function formatLongDate(dateString: string): string {
  return formatDate(dateString, { month: 'long', day: 'numeric', year: 'numeric' });
}

/**
 * Format a number with locale-appropriate separators.
 * @param value - Number to format
 * @param maximumFractionDigits - Maximum decimal places (default: 0)
 * @returns Formatted number string
 */
export function formatNumber(
  value: number,
  maximumFractionDigits: number = 0
): string {
  if (value === null || value === undefined || isNaN(value)) return '0';
  return value.toLocaleString('en-US', { maximumFractionDigits });
}

/**
 * Format a number as a percentage.
 * @param value - Number representing percentage (e.g., 75.5 for 75.5%)
 * @param decimals - Number of decimal places (default: 1)
 * @returns Formatted percentage string with % symbol
 */
export function formatPercentage(value: number, decimals: number = 1): string {
  if (value === null || value === undefined || isNaN(value)) return '0%';
  return `${value.toFixed(decimals)}%`;
}

/**
 * Format a decimal as a percentage (multiply by 100 first).
 * @param value - Decimal value (e.g., 0.755 for 75.5%)
 * @param decimals - Number of decimal places (default: 1)
 * @returns Formatted percentage string with % symbol
 */
export function formatDecimalAsPercentage(value: number, decimals: number = 1): string {
  return formatPercentage(value * 100, decimals);
}

/**
 * Format a currency value.
 * @param value - Number to format
 * @param currency - Currency code (default: 'USD')
 * @returns Formatted currency string
 */
export function formatCurrency(
  value: number,
  currency: string = 'USD'
): string {
  if (value === null || value === undefined || isNaN(value)) return '$0.00';
  return value.toLocaleString('en-US', {
    style: 'currency',
    currency,
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

const AI_CREDIT_COST_USD = 0.01;

export function formatAiCreditCost(aiCreditsUsed: number): string {
  return formatCurrency(aiCreditsUsed * AI_CREDIT_COST_USD);
}

/**
 * Format a large number with compact notation (e.g., 1.2K, 3.5M).
 * @param value - Number to format
 * @returns Compact formatted string
 */
export function formatCompactNumber(value: number): string {
  if (value === null || value === undefined || isNaN(value)) return '0';
  if (Math.abs(value) < 1000) return value.toString();
  return value.toLocaleString('en-US', {
    notation: 'compact',
    maximumFractionDigits: 1,
  });
}

/**
 * Format a number with a sign prefix (+ or -).
 * @param value - Number to format
 * @returns String with appropriate sign prefix
 */
export function formatSignedNumber(value: number): string {
  if (value === null || value === undefined || isNaN(value)) return '0';
  const formatted = formatNumber(Math.abs(value));
  if (value > 0) return `+${formatted}`;
  if (value < 0) return `-${formatted}`;
  return formatted;
}

/**
 * Format a deleted-lines count with a leading minus sign, omitting the sign when it displays as zero.
 * @param value - Number of deleted lines
 * @param format - Formatter for the unsigned value (default: locale string)
 * @param minusSign - Minus character to prepend (default: '-')
 * @returns Formatted string, unsigned if the value is zero or rounds to zero
 */
export function formatDeletedLines(
  value: number,
  format: (value: number) => string = (count) => count.toLocaleString(),
  minusSign: '-' | '−' = '-',
): string {
  const formatted = format(Math.abs(value));
  return formatted === format(0) ? formatted : `${minusSign}${formatted}`;
}

/**
 * Round a number to specified decimal places.
 * @param value - Number to round
 * @param decimals - Number of decimal places (default: 2)
 * @returns Rounded number
 */
export function roundTo(value: number, decimals: number = 2): number {
  const factor = Math.pow(10, decimals);
  return Math.round(value * factor) / factor;
}

/**
 * Truncate a string to a maximum length with ellipsis.
 * @param str - String to truncate
 * @param maxLength - Maximum length before truncation
 * @returns Truncated string with ellipsis if needed
 */
export function truncateString(str: string, maxLength: number): string {
  if (!str || str.length <= maxLength) return str;
  return `${str.substring(0, maxLength - 3)}...`;
}

/**
 * Format a model name for display, preferring the canonical name of known models.
 * Unknown models are capitalized with dashes replaced by spaces.
 * @param modelName - Raw model name
 * @returns Formatted display name
 */
export function formatModelDisplayName(modelName: string): string {
  if (!modelName || modelName === 'unknown') return 'Unknown Model';
  const knownDisplayName = getModelDisplayName(modelName);
  if (knownDisplayName) return knownDisplayName;
  return modelName.charAt(0).toUpperCase() + modelName.slice(1).replace(/-/g, ' ');
}

export function formatAiAdoptionPhaseName(aiAdoptionPhase?: AIAdoptionPhase): string {
  if (!aiAdoptionPhase) return 'N/A';
  return phaseDefinition(aiAdoptionPhase)?.name
    ?? (aiAdoptionPhase.phase || `Phase ${aiAdoptionPhase.phase_number}`);
}

export function formatAiAdoptionPhase(aiAdoptionPhase?: AIAdoptionPhase): string {
  if (!aiAdoptionPhase) return 'N/A';
  const phaseName = phaseDefinition(aiAdoptionPhase)?.name;
  return phaseName
    ? `Phase ${aiAdoptionPhase.phase_number} — ${phaseName}`
    : aiAdoptionPhase.phase || `Phase ${aiAdoptionPhase.phase_number}`;
}

export function generateDateRange(startDay: string, endDay: string): string[] {
  const start = new Date(startDay + 'T00:00:00Z');
  const end = new Date(endDay + 'T00:00:00Z');
  const dates: string[] = [];
  for (const cur = new Date(start); cur <= end; cur.setUTCDate(cur.getUTCDate() + 1)) {
    dates.push(cur.toISOString().split('T')[0]);
  }
  return dates;
}

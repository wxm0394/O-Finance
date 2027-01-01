import { CurrencyCode } from '../../types';

/**
 * Deterministic Simulated FX Rates (Base = USD)
 * Explicitly marked as SIMULATED FX DATA as of 2026-11-02
 */
export const SIMULATED_FX_RATES_TO_USD: Record<CurrencyCode, number> = {
  USD: 1.0,
  GBP: 1.285, // 1 GBP = 1.285 USD (SIMULATED FX DATA)
  EUR: 1.092, // 1 EUR = 1.092 USD (SIMULATED FX DATA)
  CNY: 0.14,  // 1 CNY = 0.140 USD (SIMULATED FX DATA: 1 USD ≈ 7.1429 CNY)
};

export const FX_LAST_UPDATED = '2026-11-02 14:30:00 UTC (SIMULATED FX)';

export function round2(val: number): number {
  return Math.round((val + Number.EPSILON) * 100) / 100;
}

/**
 * Convert an amount from `fromCurrency` to `toCurrency` deterministically.
 */
export function convertCurrency(
  amount: number,
  fromCurrency: CurrencyCode,
  toCurrency: CurrencyCode,
  ratesToUsd: Record<CurrencyCode, number> = SIMULATED_FX_RATES_TO_USD
): number {
  if (fromCurrency === toCurrency) {
    return round2(amount);
  }
  const amountInUsd = amount * ratesToUsd[fromCurrency];
  const converted = amountInUsd / ratesToUsd[toCurrency];
  return round2(converted);
}

/**
 * Format a numeric value as a currency string with deterministic symbols.
 */
export function formatCurrency(
  amount: number,
  currency: CurrencyCode = 'USD',
  options?: { compact?: boolean; showSign?: boolean }
): string {
  const symbols: Record<CurrencyCode, string> = {
    USD: '$',
    GBP: '£',
    EUR: '€',
    CNY: '¥',
  };
  const symbol = symbols[currency] || '$';
  const absVal = Math.abs(amount);
  const sign = amount < 0 ? '-' : options?.showSign && amount > 0 ? '+' : '';

  if (options?.compact && absVal >= 1_000_000) {
    return `${sign}${symbol}${(absVal / 1_000_000).toFixed(2)}M`;
  }
  if (options?.compact && absVal >= 10_000) {
    return `${sign}${symbol}${(absVal / 1_000).toFixed(1)}K`;
  }

  return `${sign}${symbol}${absVal.toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

export function formatPercent(pct: number, showSign = true): string {
  const sign = pct > 0 && showSign ? '+' : '';
  return `${sign}${pct.toFixed(2)}%`;
}

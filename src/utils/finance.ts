/**
 * Compatibility facade for O-Finance financial computation utilities.
 * Domain modules live under `./finance/*`.
 */
export {
  SIMULATED_FX_RATES_TO_USD,
  FX_LAST_UPDATED,
  round2,
  convertCurrency,
  formatCurrency,
  formatPercent,
} from './finance/currency';

export {
  type AggregatedWealthSummary,
  calculateWealthSummary,
  calculateCashFlowTotals,
} from './finance/wealth';

export { runDeterministicBacktest } from './finance/backtest';

export {
  type TrialBalanceAccountRow,
  type CurrencyTrialBalanceSummary,
  type EntryBalanceAudit,
  type TrialBalanceResult,
  calculateTrialBalance,
} from './finance/trialBalance';

export {
  solveXIRR,
  calculatePortfolioAttributionAndTLH,
} from './finance/attribution';

export { optimizePortfolioAllocationLocal } from './finance/optimizer';

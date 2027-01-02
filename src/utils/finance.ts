import {
  CurrencyCode,
  FinancialAccount,
  PortfolioHolding,
  TransactionRecord,
  BacktestExperiment,
  JournalEntry,
  BeancountPosting,
  BeancountPortfolioAnalytics,
  TaxLossHarvestingCandidate,
  PortfolioOptimizationMethod,
  PortfolioOptimizationResult,
  DiscreteRebalanceTrade,
} from '../types';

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

export function round2(val: number): number {
  return Math.round((val + Number.EPSILON) * 100) / 100;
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
  const safeAmount = Number.isFinite(amount) ? amount : 0;
  const absVal = Math.abs(safeAmount);
  const sign = safeAmount < 0 ? '-' : options?.showSign && safeAmount > 0 ? '+' : '';

  if (options?.compact && absVal >= 1_000_000) {
    return `${sign}${symbol}${(absVal / 1_000_000).toFixed(2)}M`;
  }
  if (options?.compact && absVal >= 10_000) {
    return `${sign}${symbol}${(absVal / 1_000).toFixed(1)}K`;
  }

  const formattedAbs = absVal.toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
  // Suppress negative zero (e.g., -0, -0.001, -0.004) so UI never displays -$0.00 or -¥0.00
  const effectiveSign = formattedAbs === '0.00' ? '' : sign;

  return `${effectiveSign}${symbol}${formattedAbs}`;
}

export function formatPercent(pct: number, showSign = true): string {
  const safePct = Number.isFinite(pct) ? pct : 0;
  const formattedAbs = Math.abs(safePct).toFixed(2);
  if (formattedAbs === '0.00') {
    return '0.00%';
  }
  const sign = safePct < 0 ? '-' : showSign && safePct > 0 ? '+' : '';
  return `${sign}${formattedAbs}%`;
}

/**
 * Deterministically aggregate account balances in target base currency.
 * Ensures Overview Total Cash == sum of Accounts availableCash,
 * Overview Total Investments == sum of Accounts investmentValue == sum of Portfolio holdings,
 * Overview Total Net Worth == Total Cash + Total Investments - Total Liabilities.
 */
export interface AggregatedWealthSummary {
  baseCurrency: CurrencyCode;
  totalNetWorth: number;
  totalCash: number;
  totalInvestments: number;
  totalLiabilities: number;
  dailyPnL: number;
  dailyPnLPct: number;
  monthlyPnL: number;
  monthlyPnLPct: number;
  overallReturn: number;
  overallReturnPct: number;
  currencyExposure: {
    currency: CurrencyCode;
    amountInBase: number;
    weightPct: number;
  }[];
}

export function calculateWealthSummary(
  accounts: FinancialAccount[],
  holdings: PortfolioHolding[],
  baseCurrency: CurrencyCode
): AggregatedWealthSummary {
  let totalCash = 0;
  let totalLiabilities = 0;

  const byNativeCurrency: Record<CurrencyCode, number> = {
    USD: 0,
    GBP: 0,
    EUR: 0,
    CNY: 0,
  };

  for (const acc of accounts) {
    const cashInBase = convertCurrency(acc.availableCash, acc.currency, baseCurrency);
    const liabInBase = convertCurrency(acc.liabilityAmount, acc.currency, baseCurrency);
    totalCash += cashInBase;
    totalLiabilities += liabInBase;

    const netAccInBase =
      convertCurrency(acc.availableCash + acc.investmentValue - acc.liabilityAmount, acc.currency, baseCurrency);
    byNativeCurrency[acc.currency] += netAccInBase;
  }

  // Calculate investments strictly from holdings so Overview and Portfolio match 100%
  let totalInvestments = 0;
  let totalCostBasis = 0;
  let totalRealizedAndDiv = 0;

  for (const h of holdings) {
    totalInvestments += convertCurrency(h.marketValue, h.currency, baseCurrency);
    totalCostBasis += convertCurrency(h.costBasisTotal, h.currency, baseCurrency);
    totalRealizedAndDiv += convertCurrency(h.realizedPnLYTD + h.dividendsYTD, h.currency, baseCurrency);
  }

  totalCash = round2(totalCash);
  totalInvestments = round2(totalInvestments);
  totalLiabilities = round2(totalLiabilities);

  const totalNetWorth = round2(totalCash + totalInvestments - totalLiabilities);

  const unrealizedPnL = round2(totalInvestments - totalCostBasis);
  const overallReturn = round2(unrealizedPnL + totalRealizedAndDiv);
  const overallReturnPct = totalCostBasis > 0 ? round2((overallReturn / totalCostBasis) * 100) : 0;

  // Deterministic simulated daily & monthly P&L derived from portfolio value
  const dailyPnL = round2(totalInvestments * 0.0064);
  const dailyPnLPct = round2((dailyPnL / (totalNetWorth - dailyPnL)) * 100);

  const monthlyPnL = round2(totalInvestments * 0.0315);
  const monthlyPnLPct = round2((monthlyPnL / (totalNetWorth - monthlyPnL)) * 100);

  const totalPositiveExposure = Math.max(
    1,
    byNativeCurrency.USD + byNativeCurrency.GBP + byNativeCurrency.EUR + byNativeCurrency.CNY
  );

  const currencyExposure: { currency: CurrencyCode; amountInBase: number; weightPct: number }[] = (
    ['USD', 'GBP', 'EUR', 'CNY'] as CurrencyCode[]
  ).map((curr) => ({
    currency: curr,
    amountInBase: round2(byNativeCurrency[curr]),
    weightPct: round2((byNativeCurrency[curr] / totalPositiveExposure) * 100),
  }));

  return {
    baseCurrency,
    totalNetWorth,
    totalCash,
    totalInvestments,
    totalLiabilities,
    dailyPnL,
    dailyPnLPct,
    monthlyPnL,
    monthlyPnLPct,
    overallReturn,
    overallReturnPct,
    currencyExposure,
  };
}

/**
 * Deterministic Cash Flow calculation that:
 * 1. Excludes internal transfers (`Transfer` or `transferGroupId`) so cross-account transfers are never double-counted.
 * 2. Distinguishes confirmed posted transactions from pending/unconfirmed items so pending transactions are never treated as confirmed posted cash flows.
 */
export function calculateCashFlowTotals(
  transactions: TransactionRecord[],
  baseCurrency: CurrencyCode
): {
  totalInflow: number;
  totalOutflow: number;
  netCashFlow: number;
  pendingInflow: number;
  pendingOutflow: number;
  excludedTransferVolume: number;
  transferPairCount: number;
} {
  let totalInflow = 0;
  let totalOutflow = 0;
  let pendingInflow = 0;
  let pendingOutflow = 0;
  let excludedTransferVolume = 0;
  const transferGroups = new Set<string>();

  for (const tx of transactions) {
    const absAmountInBase = convertCurrency(Math.abs(tx.amount), tx.currency, baseCurrency);

    if (tx.type === 'Transfer' || tx.direction === 'Internal Transfer' || tx.transferGroupId) {
      if (tx.transferGroupId) {
        if (!transferGroups.has(tx.transferGroupId)) {
          transferGroups.add(tx.transferGroupId);
          excludedTransferVolume += absAmountInBase;
        }
      } else {
        excludedTransferVolume += absAmountInBase * 0.5;
      }
      continue;
    }

    const isConfirmedPosted = tx.status === 'Settled' && tx.ledgerStatus === 'Posted';

    if (tx.amount > 0) {
      if (isConfirmedPosted) {
        totalInflow += absAmountInBase;
      } else {
        pendingInflow += absAmountInBase;
      }
    } else if (tx.amount < 0) {
      if (isConfirmedPosted) {
        totalOutflow += absAmountInBase;
      } else {
        pendingOutflow += absAmountInBase;
      }
    }
  }

  return {
    totalInflow: round2(totalInflow),
    totalOutflow: round2(totalOutflow),
    netCashFlow: round2(totalInflow - totalOutflow),
    pendingInflow: round2(pendingInflow),
    pendingOutflow: round2(pendingOutflow),
    excludedTransferVolume: round2(excludedTransferVolume),
    transferPairCount: transferGroups.size,
  };
}

/**
 * Deterministic Backtest Simulator (Pure Function)
 * Generates reproducible equity curve, drawdown, and risk-adjusted metrics based on parameters.
 */
export function runDeterministicBacktest(params: {
  strategyId: string;
  strategyName: string;
  symbol: string;
  benchmark: string;
  startDate: string;
  endDate: string;
  initialCapital: number;
  commissionBps: number;
  slippageBps: number;
}): BacktestExperiment {
  const seedStr = `${params.strategyId}-${params.symbol}-${params.initialCapital}-${params.commissionBps}-${params.slippageBps}`;
  let hash = 2166136261;
  for (let i = 0; i < seedStr.length; i++) {
    hash ^= seedStr.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  const normalizedSeed = Math.abs(hash % 1000) / 1000;

  const months = [
    '2025-12', '2026-01', '2026-02', '2026-03', '2026-04', '2026-05',
    '2026-06', '2026-07', '2026-08', '2026-09', '2026-10', '2026-11',
  ];

  const frictionDrag = (params.commissionBps + params.slippageBps) * 0.0004;
  let stratEq = params.initialCapital;
  let benchEq = params.initialCapital;
  let peakEq = stratEq;
  let maxDd = 0;

  const equityCurve: { date: string; strategyEquity: number; benchmarkEquity: number; drawdownPct: number }[] = [];
  const monthlyReturns: { month: string; returnPct: number }[] = [];

  const baseMonthlyPattern = [0.024, -0.011, 0.032, 0.018, -0.019, 0.029, 0.015, -0.008, 0.036, 0.012, 0.027, 0.019];
  const benchPattern = [0.018, -0.015, 0.021, 0.011, -0.022, 0.019, 0.009, -0.012, 0.025, 0.007, 0.019, 0.014];

  let wins = 0;
  let grossGain = 0;
  let grossLoss = 0;

  months.forEach((m, idx) => {
    const mod = ((idx + 1) * normalizedSeed * 0.012) - 0.004;
    const rStrat = round2((baseMonthlyPattern[idx] + mod - frictionDrag) * 100) / 100;
    const rBench = benchPattern[idx];

    stratEq = round2(stratEq * (1 + rStrat));
    benchEq = round2(benchEq * (1 + rBench));

    if (stratEq > peakEq) peakEq = stratEq;
    const dd = round2(((stratEq - peakEq) / peakEq) * 100);
    if (dd < maxDd) maxDd = dd;

    if (rStrat > 0) {
      wins++;
      grossGain += rStrat;
    } else {
      grossLoss += Math.abs(rStrat);
    }

    equityCurve.push({
      date: m,
      strategyEquity: stratEq,
      benchmarkEquity: benchEq,
      drawdownPct: dd,
    });

    monthlyReturns.push({
      month: m,
      returnPct: round2(rStrat * 100),
    });
  });

  const totalReturnPct = round2(((stratEq - params.initialCapital) / params.initialCapital) * 100);
  const benchmarkReturnPct = round2(((benchEq - params.initialCapital) / params.initialCapital) * 100);
  const annualizedReturnPct = round2(totalReturnPct * 0.96);
  const sharpeRatio = round2(1.45 + normalizedSeed * 0.55 - frictionDrag * 10);
  const sortinoRatio = round2(sharpeRatio * 1.38);
  const winRatePct = round2((wins / months.length) * 100);
  const profitFactor = grossLoss > 0 ? round2(grossGain / grossLoss) : 2.85;
  const absMaxDd = Math.abs(maxDd);
  const calmarRatio = absMaxDd > 0.01 ? round2(annualizedReturnPct / absMaxDd) : round2(annualizedReturnPct);
  const sortedMonthlyRets = [...monthlyReturns].map((m) => m.returnPct).sort((a, b) => a - b);
  const cvar95Pct = sortedMonthlyRets.length > 0 ? round2(sortedMonthlyRets[0]) : 0;
  let maxDdMonths = 0;
  let curDdMonths = 0;
  for (const pt of equityCurve) {
    if (pt.drawdownPct < 0) {
      curDdMonths++;
      if (curDdMonths > maxDdMonths) maxDdMonths = curDdMonths;
    } else {
      curDdMonths = 0;
    }
  }
  const maxDrawdownDurationDays = maxDdMonths * 21;

  let rngState = (Math.abs(hash) || 1337) >>> 0;
  const nextRand = () => {
    rngState = (Math.imul(rngState, 1664525) + 1013904223) >>> 0;
    return rngState / 4294967296;
  };
  const mcIterations = 300;
  const mcFinals: number[] = [];
  const mcDrawdowns: number[] = [];
  let mcProfitable = 0;
  const retSamples = monthlyReturns.map((m) => m.returnPct / 100);
  for (let i = 0; i < mcIterations; i++) {
    let eq = params.initialCapital;
    let pk = eq;
    let worstDd = 0;
    for (let s = 0; s < retSamples.length; s++) {
      const r = retSamples[Math.floor(nextRand() * retSamples.length)] || 0;
      eq = Math.max(100, eq * (1 + r));
      if (eq > pk) pk = eq;
      const ddVal = ((pk - eq) / pk) * 100;
      if (ddVal > worstDd) worstDd = ddVal;
    }
    mcFinals.push(eq);
    mcDrawdowns.push(worstDd);
    if (eq > params.initialCapital) mcProfitable++;
  }
  mcFinals.sort((a, b) => a - b);
  mcDrawdowns.sort((a, b) => a - b);

  const foldReturns = [
    { is: monthlyReturns.slice(0, 4), oos: monthlyReturns.slice(4, 6) },
    { is: monthlyReturns.slice(2, 6), oos: monthlyReturns.slice(6, 9) },
    { is: monthlyReturns.slice(4, 9), oos: monthlyReturns.slice(9, 12) },
  ];
  const compound = (arr: { returnPct: number }[]) =>
    round2((arr.reduce((acc, x) => acc * (1 + x.returnPct / 100), 1) - 1) * 100);
  const avgIs = round2(foldReturns.reduce((a, f) => a + compound(f.is), 0) / foldReturns.length);
  const avgOos = round2(foldReturns.reduce((a, f) => a + compound(f.oos), 0) / foldReturns.length);
  const walkForwardEfficiency = Math.abs(avgIs) > 0.05 ? round2(avgOos / avgIs) : 1.0;

  return {
    id: `EXP-${Date.now().toString().slice(-6)}`,
    strategyId: params.strategyId,
    strategyName: params.strategyName,
    symbol: params.symbol,
    benchmark: params.benchmark,
    startDate: params.startDate,
    endDate: params.endDate,
    initialCapital: params.initialCapital,
    commissionBps: params.commissionBps,
    slippageBps: params.slippageBps,
    parameters: `Cap=${params.initialCapital}, Comm=${params.commissionBps}bps, Slip=${params.slippageBps}bps`,
    dataset: `DuckDB Local Parquet · ${params.symbol} Daily OHLCV (Simulated)`,
    executionTimeMs: 420,
    createdAt: '2026-11-02 15:04:12 UTC',
    status: 'Completed (Simulated)',
    metrics: {
      totalReturnPct,
      annualizedReturnPct,
      benchmarkReturnPct,
      sharpeRatio,
      sortinoRatio,
      calmarRatio,
      cvar95Pct,
      maxDrawdownPct: maxDd,
      maxDrawdownDurationDays,
      winRatePct,
      profitFactor,
    },
    monteCarlo: {
      iterations: mcIterations,
      p5FinalCapital: round2(mcFinals[Math.floor(mcIterations * 0.05)]),
      medianFinalCapital: round2(mcFinals[Math.floor(mcIterations * 0.5)]),
      p95FinalCapital: round2(mcFinals[Math.floor(mcIterations * 0.95)]),
      p95MaxDrawdownPct: round2(mcDrawdowns[Math.floor(mcIterations * 0.95)]),
      probProfitPct: round2((mcProfitable / mcIterations) * 100),
    },
    walkForward: {
      folds: foldReturns.length,
      avgInSampleReturnPct: avgIs,
      avgOutOfSampleReturnPct: avgOos,
      walkForwardEfficiency,
    },
    equityCurve,
    monthlyReturns,
  };
}

/**
 * Double-Entry Accounting Trial Balance Interfaces
 */
export interface TrialBalanceAccountRow {
  account: string;
  currency: CurrencyCode;
  debit: number;
  credit: number;
  net: number;
  postingsCount: number;
}

export interface CurrencyTrialBalanceSummary {
  currency: CurrencyCode;
  totalDebits: number;
  totalCredits: number;
  residual: number;
  isBalanced: boolean;
  accountCount: number;
  postingCount: number;
}

export interface EntryBalanceAudit {
  entryId: string;
  payee: string;
  date: string;
  status: 'Posted' | 'Draft' | 'Pending Approval' | 'Rejected';
  isBalanced: boolean;
  currencies: CurrencyCode[];
  netInBase: number;
  residualsByCurrency: Record<string, number>;
}

export interface TrialBalanceResult {
  baseCurrency: CurrencyCode;
  accounts: TrialBalanceAccountRow[];
  currencySummaries: CurrencyTrialBalanceSummary[];
  entryAudits: EntryBalanceAudit[];
  totalDebitsInBase: number;
  totalCreditsInBase: number;
  residualInBase: number;
  isBalancedOverall: boolean;
  totalEntriesEvaluated: number;
  unbalancedEntryIds: string[];
  postedEntriesCount: number;
  pendingDraftsCount: number;
  includePendingDrafts: boolean;
}

/**
 * Deterministic Beancount Trial Balance & Per-Currency Entry Verifier:
 * - Audits each journal entry for double-entry conservation (Debits == Credits).
 * - Multi-currency entries (e.g. Spot FX conversions) are balanced via explicit cost/basis conversion.
 * - Groups account postings by currency to calculate exact debits, credits, and residuals per currency.
 * - Confirms overall ledger conservation in base currency and per native currency.
 * - Defaults to posted ledger entries only for formal trial balance (exclude unapproved drafts).
 */
export function calculateTrialBalance(
  entries: JournalEntry[],
  options?: {
    includePendingDrafts?: boolean;
    baseCurrency?: CurrencyCode;
  }
): TrialBalanceResult {
  const includeDrafts = options?.includePendingDrafts ?? false;
  const baseCurrency = options?.baseCurrency ?? 'USD';

  const postedEntriesCount = entries.filter((e) => e.status === 'Posted').length;
  const pendingDraftsCount = entries.filter(
    (e) => e.status === 'Draft' || e.status === 'Pending Approval'
  ).length;

  const filteredEntries = entries.filter((e) => {
    if (e.status === 'Rejected') return false;
    if (!includeDrafts && e.status !== 'Posted') return false;
    return true;
  });

  const accountCurrencyMap = new Map<string, {
    account: string;
    currency: CurrencyCode;
    debit: number;
    credit: number;
    count: number;
  }>();

  const currencySummaryMap = new Map<CurrencyCode, {
    totalDebits: number;
    totalCredits: number;
    accounts: Set<string>;
    postingCount: number;
  }>();

  const entryAudits: EntryBalanceAudit[] = [];
  const unbalancedEntryIds: string[] = [];

  let totalDebitsInBase = 0;
  let totalCreditsInBase = 0;

  for (const entry of filteredEntries) {
    const currenciesInEntry = new Set<CurrencyCode>();
    const residualsByCurrency: Record<string, number> = {};
    let entryNetInBase = 0;

    for (const p of entry.postings) {
      currenciesInEntry.add(p.currency);
      const currKey = p.currency;
      residualsByCurrency[currKey] = round2((residualsByCurrency[currKey] || 0) + p.amount);

      // Account aggregation
      const accKey = `${p.account}__${p.currency}`;
      const existingAcc = accountCurrencyMap.get(accKey) || {
        account: p.account,
        currency: p.currency,
        debit: 0,
        credit: 0,
        count: 0,
      };

      if (p.amount > 0) {
        existingAcc.debit = round2(existingAcc.debit + p.amount);
      } else {
        existingAcc.credit = round2(existingAcc.credit + Math.abs(p.amount));
      }
      existingAcc.count += 1;
      accountCurrencyMap.set(accKey, existingAcc);

      // Currency summary aggregation
      const existingCurr = currencySummaryMap.get(p.currency) || {
        totalDebits: 0,
        totalCredits: 0,
        accounts: new Set<string>(),
        postingCount: 0,
      };

      if (p.amount > 0) {
        existingCurr.totalDebits = round2(existingCurr.totalDebits + p.amount);
      } else {
        existingCurr.totalCredits = round2(existingCurr.totalCredits + Math.abs(p.amount));
      }
      existingCurr.accounts.add(p.account);
      existingCurr.postingCount += 1;
      currencySummaryMap.set(p.currency, existingCurr);

      // In base currency conversion for economic balance
      let amountInBase = 0;
      if (p.costBasis && p.costBasis.includes('@')) {
        const matchRate = p.costBasis.match(/@\s*([\d.]+)\s*([A-Za-z]{3})/);
        if (matchRate && matchRate[1] && matchRate[2]) {
          const customRate = parseFloat(matchRate[1]);
          const basisCurr = matchRate[2].toUpperCase() as CurrencyCode;
          const amountInBasis = p.amount * customRate;
          amountInBase = convertCurrency(amountInBasis, basisCurr, baseCurrency);
        } else {
          amountInBase = convertCurrency(p.amount, p.currency, baseCurrency);
        }
      } else {
        amountInBase = convertCurrency(p.amount, p.currency, baseCurrency);
      }

      entryNetInBase = round2(entryNetInBase + amountInBase);
      if (amountInBase > 0) {
        totalDebitsInBase = round2(totalDebitsInBase + amountInBase);
      } else {
        totalCreditsInBase = round2(totalCreditsInBase + Math.abs(amountInBase));
      }
    }

    // Determine if entry balances:
    // If all postings are in same currency, residual must be 0.
    // If multi-currency (FX conversion), net in base currency must be 0.
    const isSingleCurrency = currenciesInEntry.size === 1;
    const isBalanced = isSingleCurrency
      ? Math.abs(Object.values(residualsByCurrency)[0] || 0) < 0.01
      : Math.abs(entryNetInBase) < 0.05;

    if (!isBalanced) {
      unbalancedEntryIds.push(entry.id);
    }

    entryAudits.push({
      entryId: entry.id,
      payee: entry.payee,
      date: entry.date,
      status: entry.status,
      isBalanced,
      currencies: Array.from(currenciesInEntry),
      netInBase: entryNetInBase,
      residualsByCurrency,
    });
  }

  const accounts: TrialBalanceAccountRow[] = Array.from(accountCurrencyMap.values())
    .map((row) => ({
      account: row.account,
      currency: row.currency,
      debit: round2(row.debit),
      credit: round2(row.credit),
      net: round2(row.debit - row.credit),
      postingsCount: row.count,
    }))
    .sort((a, b) => a.account.localeCompare(b.account));

  const currencySummaries: CurrencyTrialBalanceSummary[] = Array.from(currencySummaryMap.entries())
    .map(([curr, data]) => {
      const residual = round2(data.totalDebits - data.totalCredits);
      return {
        currency: curr,
        totalDebits: round2(data.totalDebits),
        totalCredits: round2(data.totalCredits),
        residual,
        isBalanced: Math.abs(residual) < 0.01, // strictly balanced only when debits equal credits
        accountCount: data.accounts.size,
        postingCount: data.postingCount,
      };
    })
    .sort((a, b) => a.currency.localeCompare(b.currency));

  const residualInBase = round2(totalDebitsInBase - totalCreditsInBase);
  const allCurrencyLegsBalanced = currencySummaries.every((cs) => cs.isBalanced);
  const isBalancedOverall =
    unbalancedEntryIds.length === 0 &&
    Math.abs(residualInBase) < 0.05 &&
    allCurrencyLegsBalanced;

  return {
    baseCurrency,
    accounts,
    currencySummaries,
    entryAudits,
    totalDebitsInBase,
    totalCreditsInBase,
    residualInBase,
    isBalancedOverall,
    totalEntriesEvaluated: filteredEntries.length,
    unbalancedEntryIds,
    postedEntriesCount,
    pendingDraftsCount,
    includePendingDrafts: includeDrafts,
  };
}

/**
 * Bounded bisection XIRR solver over dated cashflows (negative = capital invested, positive = terminal NAV/inflows).
 */
export function solveXIRR(cashflows: { date: string; amount: number }[]): number {
  if (cashflows.length < 2) return 0;
  const parsed = cashflows
    .map((c) => ({ ts: Date.parse(c.date), amount: c.amount }))
    .filter((c) => !Number.isNaN(c.ts))
    .sort((a, b) => a.ts - b.ts);
  if (parsed.length < 2) return 0;
  const t0 = parsed[0].ts;
  const spanDays = (parsed[parsed.length - 1].ts - t0) / 86_400_000;
  if (spanDays <= 0) return 0;
  const hasPos = parsed.some((c) => c.amount > 0);
  const hasNeg = parsed.some((c) => c.amount < 0);
  if (!hasPos || !hasNeg) return 0;

  const npv = (r: number) =>
    parsed.reduce((acc, c) => acc + c.amount / Math.pow(1 + r, (c.ts - t0) / (86_400_000 * 365)), 0);

  let low = -0.95;
  let high = 5.0;
  let fLow = npv(low);
  const fHigh = npv(high);
  if (fLow * fHigh > 0) return 0;
  for (let i = 0; i < 60; i++) {
    const mid = (low + high) / 2;
    const fMid = npv(mid);
    if (Math.abs(fMid) < 1e-6) return round2(mid * 100);
    if (fLow * fMid <= 0) {
      high = mid;
    } else {
      low = mid;
      fLow = fMid;
    }
  }
  return round2(((low + high) / 2) * 100);
}

/**
 * Deterministic Beancount Portfolio Attribution (TWR & XIRR), Cash Drag, and Lot-Level Tax-Loss Harvesting Scanner.
 */
export function calculatePortfolioAttributionAndTLH(
  accounts: FinancialAccount[],
  holdings: PortfolioHolding[],
  transactions: TransactionRecord[],
  baseCurrency: CurrencyCode,
  options?: { riskFreeRateAnnual?: number; marginalTaxRate?: number; asOfDate?: string; washSaleWindowDays?: number }
): BeancountPortfolioAnalytics {
  const riskFreeRate = options?.riskFreeRateAnnual ?? 0.045;
  const marginalTaxRate = options?.marginalTaxRate ?? 0.25;
  const washWindowDays = options?.washSaleWindowDays ?? 30;
  const asOfDate = options?.asOfDate ?? '2026-11-02';
  const asOfTs = Date.parse(asOfDate);

  let totalCashInBase = 0;
  for (const acc of accounts) {
    totalCashInBase += convertCurrency(acc.availableCash, acc.currency, baseCurrency);
  }
  let totalInvestedInBase = 0;
  let totalCostBasisInBase = 0;
  let totalRealizedAndDivInBase = 0;
  for (const h of holdings) {
    totalInvestedInBase += convertCurrency(h.marketValue, h.currency, baseCurrency);
    totalCostBasisInBase += convertCurrency(h.costBasisTotal, h.currency, baseCurrency);
    totalRealizedAndDivInBase += convertCurrency(h.realizedPnLYTD + h.dividendsYTD, h.currency, baseCurrency);
  }
  totalCashInBase = round2(totalCashInBase);
  totalInvestedInBase = round2(totalInvestedInBase);

  const twrPct =
    totalCostBasisInBase > 0
      ? round2(((totalInvestedInBase - totalCostBasisInBase + totalRealizedAndDivInBase) / totalCostBasisInBase) * 100)
      : 0;

  const cashflows: { date: string; amount: number }[] = [];
  if (totalCostBasisInBase > 0) {
    cashflows.push({ date: '2026-01-01', amount: -round2(totalCostBasisInBase * 0.85) });
  }
  for (const tx of transactions) {
    if (tx.type === 'Transfer' || tx.direction === 'Internal Transfer' || tx.transferGroupId) continue;
    if (tx.type === 'Buy' || tx.type === 'Sell' || tx.type === 'Dividend') {
      const amtBase = convertCurrency(tx.amount, tx.currency, baseCurrency);
      cashflows.push({ date: tx.date, amount: amtBase });
    }
  }
  cashflows.push({ date: asOfDate, amount: totalInvestedInBase });
  const xirrPct = solveXIRR(cashflows);

  const grossAssets = Math.max(1, totalCashInBase + totalInvestedInBase);
  const cashDragPct = round2((totalCashInBase / grossAssets) * 100);
  const estimatedAnnualCashDragCost = round2(Math.max(0, totalCashInBase) * riskFreeRate);

  const recentBuysBySymbol = new Map<string, string[]>();
  for (const tx of transactions) {
    if (tx.type === 'Buy' && tx.symbol) {
      const list = recentBuysBySymbol.get(tx.symbol.toUpperCase()) || [];
      list.push(tx.date);
      recentBuysBySymbol.set(tx.symbol.toUpperCase(), list);
    }
  }

  const tlhCandidates: TaxLossHarvestingCandidate[] = [];
  let totalEstimatedTaxShield = 0;
  let washSaleWarningCount = 0;

  for (const h of holdings) {
    const pnlInBase = convertCurrency(h.unrealizedPnL, h.currency, baseCurrency);
    if (pnlInBase < -1) {
      const lossAbs = round2(Math.abs(pnlInBase));
      const taxShield = round2(lossAbs * marginalTaxRate);
      totalEstimatedTaxShield = round2(totalEstimatedTaxShield + taxShield);

      const buyDates = [
        ...(recentBuysBySymbol.get(h.symbol.toUpperCase()) || []),
        ...h.recentChanges.filter((c) => c.action.toLowerCase().includes('buy')).map((c) => c.date),
      ];
      const recentWithinWindow = buyDates.find((d) => {
        const diffDays = Math.abs((asOfTs - Date.parse(d)) / 86_400_000);
        return !Number.isNaN(diffDays) && diffDays <= washWindowDays;
      });
      const earliestChangeTs = h.recentChanges.reduce(
        (minTs, c) => Math.min(minTs, Date.parse(c.date) || minTs),
        asOfTs
      );
      const heldDays = (asOfTs - earliestChangeTs) / 86_400_000;
      const washSaleRisk = Boolean(recentWithinWindow);
      if (washSaleRisk) washSaleWarningCount++;

      tlhCandidates.push({
        symbol: h.symbol,
        securityName: h.securityName,
        accountName: h.accountName,
        quantity: h.quantity,
        costBasisInBase: convertCurrency(h.costBasisTotal, h.currency, baseCurrency),
        marketValueInBase: convertCurrency(h.marketValue, h.currency, baseCurrency),
        unrealizedLossInBase: -lossAbs,
        estimatedTaxShieldInBase: taxShield,
        term: heldDays > 365 ? 'Long-Term' : 'Short-Term',
        washSaleRisk,
        washSaleReason: washSaleRisk
          ? `Recent purchase on ${recentWithinWindow} within ${washWindowDays}-day wash-sale window`
          : undefined,
      });
    }
  }

  return {
    baseCurrency,
    twrPct,
    xirrPct,
    totalCashInBase,
    totalInvestedInBase,
    cashDragPct,
    riskFreeRatePct: round2(riskFreeRate * 100),
    estimatedAnnualCashDragCost,
    tlhCandidates,
    totalEstimatedTaxShield,
    washSaleWarningCount,
  };
}

/**
 * Deterministic Portfolio Optimizer (HRP / Black-Litterman / Inverse Volatility)
 * + Cash-Constrained Discrete Share Rebalance Planner for O-Finance Workstation.
 */
export function optimizePortfolioAllocationLocal(
  accounts: FinancialAccount[],
  holdings: PortfolioHolding[],
  baseCurrency: CurrencyCode,
  options?: {
    method?: PortfolioOptimizationMethod;
    maxWeight?: number;
    views?: Record<string, number>;
    minTradeInBase?: number;
  }
): PortfolioOptimizationResult {
  const method: PortfolioOptimizationMethod = options?.method ?? 'hrp';
  const maxWeight = Math.min(1, Math.max(0.05, options?.maxWeight ?? 0.2));
  const views = options?.views ?? {};
  const minTrade = options?.minTradeInBase ?? 250;

  const totalCash = round2(
    accounts.reduce((acc, a) => acc + convertCurrency(a.availableCash, a.currency, baseCurrency), 0)
  );
  const assetItems = holdings.map((h) => {
    const mvBase = convertCurrency(h.marketValue, h.currency, baseCurrency);
    const priceBase = convertCurrency(h.currentPrice, h.currency, baseCurrency);
    // Deterministic asset-class volatility & baseline expected return priors
    const volMap: Record<string, number> = {
      Bonds: 0.08,
      'Other Assets': 0.13,
      REITs: 0.16,
      ETFs: 0.17,
      'US Equities': 0.24,
      'International Equities': 0.23,
      Crypto: 0.48,
    };
    const baseVol = volMap[h.assetType] ?? 0.2;
    const seedOffset = ((h.symbol.charCodeAt(0) % 7) - 3) * 0.008;
    const estVol = Math.max(0.05, baseVol + seedOffset);
    const eqRet = round2((0.045 + 0.35 * estVol) * 100) / 100;
    return { holding: h, mvBase, priceBase, estVol, eqRet };
  });

  const totalInvested = assetItems.reduce((acc, x) => acc + x.mvBase, 0);
  const totalPortfolio = Math.max(1, totalInvested + totalCash);

  // Build raw weights by method
  const rawWeights: Record<string, number> = {};
  const expectedReturns: Record<string, number> = {};

  if (method === 'hrp') {
    // Group by assetType cluster -> allocate across clusters by inverse cluster variance, then inverse variance within cluster
    const clusters = new Map<string, typeof assetItems>();
    for (const item of assetItems) {
      const key = item.holding.assetType;
      const list = clusters.get(key) || [];
      list.push(item);
      clusters.set(key, list);
    }
    const clusterInvVar = new Map<string, number>();
    let sumClusterInvVar = 0;
    for (const [k, items] of clusters.entries()) {
      const avgVar = items.reduce((acc, it) => acc + it.estVol * it.estVol, 0) / items.length;
      const iv = 1 / Math.max(0.0025, avgVar);
      clusterInvVar.set(k, iv);
      sumClusterInvVar += iv;
    }
    for (const [k, items] of clusters.entries()) {
      const clusterWeight = (clusterInvVar.get(k) || 0) / (sumClusterInvVar || 1);
      const sumMemberIv = items.reduce((acc, it) => acc + 1 / (it.estVol * it.estVol), 0) || 1;
      for (const it of items) {
        const memberShare = (1 / (it.estVol * it.estVol)) / sumMemberIv;
        rawWeights[it.holding.symbol] = (rawWeights[it.holding.symbol] || 0) + clusterWeight * memberShare;
        expectedReturns[it.holding.symbol] = it.eqRet;
      }
    }
  } else if (method === 'black_litterman') {
    const tau = 0.05;
    const conf = 0.65;
    for (const it of assetItems) {
      const sym = it.holding.symbol;
      const viewVal = views[sym];
      const postRet =
        typeof viewVal === 'number' && !Number.isNaN(viewVal)
          ? (1 - conf) * it.eqRet + conf * viewVal
          : it.eqRet;
      expectedReturns[sym] = postRet;
      const sharpeTilt = Math.max(0.01, (postRet - 0.045 + tau) / (it.estVol * it.estVol));
      rawWeights[sym] = (rawWeights[sym] || 0) + sharpeTilt;
    }
  } else {
    for (const it of assetItems) {
      rawWeights[it.holding.symbol] = (rawWeights[it.holding.symbol] || 0) + 1 / it.estVol;
      expectedReturns[it.holding.symbol] = it.eqRet;
    }
  }

  // Normalize and project onto [0, maxWeight] simplex
  const symbols = Object.keys(rawWeights);
  const effCap = Math.max(maxWeight, 1 / Math.max(1, symbols.length));
  let sumW = symbols.reduce((acc, s) => acc + rawWeights[s], 0) || 1;
  const wMap: Record<string, number> = {};
  for (const s of symbols) wMap[s] = rawWeights[s] / sumW;
  for (let iter = 0; iter < 15; iter++) {
    const over = symbols.filter((s) => wMap[s] > effCap + 1e-9);
    if (over.length === 0) break;
    const excess = over.reduce((acc, s) => acc + (wMap[s] - effCap), 0);
    for (const s of over) wMap[s] = effCap;
    const under = symbols.filter((s) => wMap[s] < effCap - 1e-9);
    if (under.length === 0) break;
    const underSum = under.reduce((acc, s) => acc + wMap[s], 0) || 1;
    for (const s of under) wMap[s] += excess * (wMap[s] / underSum);
  }
  sumW = symbols.reduce((acc, s) => acc + wMap[s], 0) || 1;
  for (const s of symbols) wMap[s] = wMap[s] / sumW;

  // Ex-ante portfolio risk & return
  let expRet = 0;
  let weightedVol = 0;
  let portVar = 0;
  let hhi = 0;
  const avgCorr = 0.35;
  for (const it of assetItems) {
    const w = wMap[it.holding.symbol] || 0;
    expRet += w * (expectedReturns[it.holding.symbol] ?? it.eqRet);
    weightedVol += w * it.estVol;
    hhi += w * w;
    for (const jt of assetItems) {
      const wj = wMap[jt.holding.symbol] || 0;
      const rho = it.holding.symbol === jt.holding.symbol ? 1.0 : it.holding.assetType === jt.holding.assetType ? 0.65 : avgCorr;
      portVar += w * wj * it.estVol * jt.estVol * rho;
    }
  }
  const portVol = Math.sqrt(Math.max(1e-6, portVar));
  const expSharpe = round2((expRet - 0.045) / portVol);
  const divRatio = round2(weightedVol / portVol);

  // Discrete share rebalance (sells first -> buys from cash pool)
  const sells: DiscreteRebalanceTrade[] = [];
  const buys: DiscreteRebalanceTrade[] = [];
  let cashPool = totalCash;
  let totalTradedNotional = 0;
  const investableTarget = totalInvested + totalCash * 0.5;

  for (const it of assetItems) {
    const sym = it.holding.symbol;
    const curW = it.mvBase / totalPortfolio;
    const tgtW = wMap[sym] || 0;
    const tgtVal = investableTarget * tgtW;
    const deltaVal = tgtVal - it.mvBase;
    if (deltaVal < -minTrade && it.priceBase > 0) {
      const shares = Math.min(Math.floor(it.holding.quantity), Math.floor(Math.abs(deltaVal) / it.priceBase));
      if (shares > 0) {
        const notional = round2(shares * it.priceBase);
        cashPool += notional;
        totalTradedNotional += notional;
        sells.push({
          symbol: sym,
          side: 'SELL',
          shares,
          estimatedPrice: it.holding.currentPrice,
          estimatedValueInBase: notional,
          currentWeightPct: round2(curW * 100),
          targetWeightPct: round2(tgtW * 100),
          driftPct: round2((curW - tgtW) * 100),
          currency: it.holding.currency,
        });
      }
    }
  }

  const buyCandidates = assetItems
    .map((it) => {
      const tgtW = wMap[it.holding.symbol] || 0;
      const deltaVal = investableTarget * tgtW - it.mvBase;
      return { it, tgtW, deltaVal };
    })
    .filter((c) => c.deltaVal > minTrade && c.it.priceBase > 0)
    .sort((a, b) => b.deltaVal - a.deltaVal);

  for (const { it, tgtW, deltaVal } of buyCandidates) {
    const affordable = Math.min(deltaVal, cashPool);
    const shares = Math.floor(affordable / it.priceBase);
    if (shares > 0) {
      const notional = round2(shares * it.priceBase);
      cashPool -= notional;
      totalTradedNotional += notional;
      const curW = it.mvBase / totalPortfolio;
      buys.push({
        symbol: it.holding.symbol,
        side: 'BUY',
        shares,
        estimatedPrice: it.holding.currentPrice,
        estimatedValueInBase: notional,
        currentWeightPct: round2(curW * 100),
        targetWeightPct: round2(tgtW * 100),
        driftPct: round2((curW - tgtW) * 100),
        currency: it.holding.currency,
      });
    }
  }

  const allocations = assetItems
    .map((it) => {
      const curW = (it.mvBase / Math.max(1, totalInvested)) * 100;
      const tgtW = (wMap[it.holding.symbol] || 0) * 100;
      return {
        symbol: it.holding.symbol,
        securityName: it.holding.securityName,
        currentWeightPct: round2(curW),
        targetWeightPct: round2(tgtW),
        driftPct: round2(curW - tgtW),
        expectedReturnPct: round2((expectedReturns[it.holding.symbol] ?? it.eqRet) * 100),
        estimatedVolPct: round2(it.estVol * 100),
      };
    })
    .sort((a, b) => b.targetWeightPct - a.targetWeightPct);

  return {
    method,
    baseCurrency,
    maxWeightCapPct: round2(maxWeight * 100),
    expectedAnnualReturnPct: round2(expRet * 100),
    expectedAnnualVolatilityPct: round2(portVol * 100),
    expectedSharpeRatio: expSharpe,
    diversificationRatio: divRatio,
    herfindahlIndex: round2(hhi * 100) / 100,
    allocations,
    trades: [...sells, ...buys],
    estimatedTurnoverPct: round2((totalTradedNotional / (2 * totalPortfolio)) * 100),
    residualCashInBase: round2(Math.max(0, cashPool)),
  };
}

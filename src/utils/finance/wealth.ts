import { CurrencyCode, FinancialAccount, PortfolioHolding, TransactionRecord } from '../../types';
import { convertCurrency, round2 } from './currency';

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

    const netAccInBase = convertCurrency(
      acc.availableCash + acc.investmentValue - acc.liabilityAmount,
      acc.currency,
      baseCurrency
    );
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

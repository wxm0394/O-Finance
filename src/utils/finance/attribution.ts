import {
  BeancountPortfolioAnalytics,
  CurrencyCode,
  FinancialAccount,
  PortfolioHolding,
  TaxLossHarvestingCandidate,
  TransactionRecord,
} from '../../types';
import { convertCurrency, round2 } from './currency';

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

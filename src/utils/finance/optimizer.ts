import {
  CurrencyCode,
  DiscreteRebalanceTrade,
  FinancialAccount,
  PortfolioHolding,
  PortfolioOptimizationMethod,
  PortfolioOptimizationResult,
} from '../../types';
import { convertCurrency, round2 } from './currency';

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

  const rawWeights: Record<string, number> = {};
  const expectedReturns: Record<string, number> = {};

  if (method === 'hrp') {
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
      const rho =
        it.holding.symbol === jt.holding.symbol
          ? 1.0
          : it.holding.assetType === jt.holding.assetType
            ? 0.65
            : avgCorr;
      portVar += w * wj * it.estVol * jt.estVol * rho;
    }
  }
  const portVol = Math.sqrt(Math.max(1e-6, portVar));
  const expSharpe = round2((expRet - 0.045) / portVol);
  const divRatio = round2(weightedVol / portVol);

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

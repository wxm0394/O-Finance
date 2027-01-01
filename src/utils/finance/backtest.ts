import { BacktestExperiment } from '../../types';
import { round2 } from './currency';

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

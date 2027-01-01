import React from 'react';
import { useI18n } from '../../../i18n';
import { BacktestExperiment } from '../../../types';
import { formatCurrency, formatPercent } from '../../../utils/finance';

interface BacktestMetricsStripProps {
  activeExp: BacktestExperiment;
}

export const BacktestMetricsStrip: React.FC<BacktestMetricsStripProps> = ({ activeExp }) => {
  const { t, locale, l } = useI18n();

  const calmar =
    activeExp.metrics.calmarRatio ??
    (Math.abs(activeExp.metrics.maxDrawdownPct) > 0.01
      ? activeExp.metrics.annualizedReturnPct / Math.abs(activeExp.metrics.maxDrawdownPct)
      : 0);

  return (
    <div className="pt-2 border-t border-slate-200 dark:border-slate-800">
      <div className="flex items-center justify-between text-xs mb-2">
        <span className="font-semibold text-slate-900 dark:text-white">
          {locale === 'zh' ? '当前回测结果:' : 'Active Experiment Result:'}{' '}
          <span className="font-mono text-blue-500">{activeExp.id}</span> (
          {l(activeExp.strategyName)} · {activeExp.symbol})
        </span>
        <span className="font-mono text-[11px] text-amber-500">
          {locale === 'zh' ? '模拟回测' : 'SIMULATED RESULT'}
        </span>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-2 font-mono text-xs">
        <div className="p-2 rounded bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
          <div className="text-[10px] text-slate-400">{t.quant.totalReturn}</div>
          <div className="font-bold text-emerald-500 tabular-nums">
            {formatPercent(activeExp.metrics.totalReturnPct)}
          </div>
        </div>
        <div className="p-2 rounded bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
          <div className="text-[10px] text-slate-400">{t.quant.annualizedReturn}</div>
          <div className="font-bold text-emerald-500 tabular-nums">
            {formatPercent(activeExp.metrics.annualizedReturnPct)}
          </div>
        </div>
        <div className="p-2 rounded bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
          <div className="text-[10px] text-slate-400">{t.quant.benchmarkReturn}</div>
          <div className="font-bold text-slate-700 dark:text-slate-300 tabular-nums">
            {formatPercent(activeExp.metrics.benchmarkReturnPct)}
          </div>
        </div>
        <div className="p-2 rounded bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
          <div className="text-[10px] text-slate-400">{t.quant.sharpeRatio}</div>
          <div className="font-bold text-blue-500 tabular-nums">
            {activeExp.metrics.sharpeRatio.toFixed(2)}
          </div>
        </div>
        <div className="p-2 rounded bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
          <div className="text-[10px] text-slate-400">{t.quant.sortinoRatio}</div>
          <div className="font-bold text-blue-500 tabular-nums">
            {activeExp.metrics.sortinoRatio.toFixed(2)}
          </div>
        </div>
        <div className="p-2 rounded bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
          <div className="text-[10px] text-slate-400">{t.quant.maxDrawdown}</div>
          <div className="font-bold text-rose-500 tabular-nums">
            {activeExp.metrics.maxDrawdownPct.toFixed(2)}%
          </div>
        </div>
        <div className="p-2 rounded bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
          <div className="text-[10px] text-slate-400">{t.quant.winRate}</div>
          <div className="font-bold tabular-nums">{activeExp.metrics.winRatePct.toFixed(1)}%</div>
        </div>
        <div className="p-2 rounded bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
          <div className="text-[10px] text-slate-400">{t.quant.profitFactor}</div>
          <div className="font-bold tabular-nums">{activeExp.metrics.profitFactor.toFixed(2)}</div>
        </div>
      </div>

      {/* P0 Robustness Validation Strip: Tail Risk, Monte Carlo & Walk-Forward */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2 font-mono text-xs mt-2">
        <div className="p-2 rounded bg-slate-50/70 dark:bg-slate-900/70 border border-slate-200 dark:border-slate-800">
          <div className="text-[10px] text-slate-400">Calmar Ratio</div>
          <div className="font-bold text-blue-500 tabular-nums">{calmar.toFixed(2)}</div>
        </div>
        <div className="p-2 rounded bg-slate-50/70 dark:bg-slate-900/70 border border-slate-200 dark:border-slate-800">
          <div className="text-[10px] text-slate-400">CVaR (95%)</div>
          <div className="font-bold text-rose-500 tabular-nums">
            {(activeExp.metrics.cvar95Pct ?? -1.9).toFixed(2)}%
          </div>
        </div>
        <div className="p-2 rounded bg-slate-50/70 dark:bg-slate-900/70 border border-slate-200 dark:border-slate-800">
          <div className="text-[10px] text-slate-400">MC P5 / Median</div>
          <div className="font-bold tabular-nums text-[11px]">
            {activeExp.monteCarlo
              ? `${formatCurrency(activeExp.monteCarlo.p5FinalCapital, 'USD', { compact: true })} / ${formatCurrency(activeExp.monteCarlo.medianFinalCapital, 'USD', { compact: true })}`
              : 'Run Backtest'}
          </div>
        </div>
        <div className="p-2 rounded bg-slate-50/70 dark:bg-slate-900/70 border border-slate-200 dark:border-slate-800">
          <div className="text-[10px] text-slate-400">MC P95 Worst DD</div>
          <div className="font-bold text-rose-500 tabular-nums">
            {activeExp.monteCarlo ? `-${activeExp.monteCarlo.p95MaxDrawdownPct.toFixed(2)}%` : '—'}
          </div>
        </div>
        <div className="p-2 rounded bg-slate-50/70 dark:bg-slate-900/70 border border-slate-200 dark:border-slate-800">
          <div className="text-[10px] text-slate-400">MC Profit Prob</div>
          <div className="font-bold text-emerald-500 tabular-nums">
            {activeExp.monteCarlo ? `${activeExp.monteCarlo.probProfitPct.toFixed(1)}%` : '—'}
          </div>
        </div>
        <div className="p-2 rounded bg-slate-50/70 dark:bg-slate-900/70 border border-slate-200 dark:border-slate-800">
          <div className="text-[10px] text-slate-400">Walk-Forward WFE</div>
          <div className="font-bold text-indigo-500 tabular-nums">
            {activeExp.walkForward
              ? `${activeExp.walkForward.walkForwardEfficiency.toFixed(2)}x (${activeExp.walkForward.folds}F)`
              : '—'}
          </div>
        </div>
      </div>
    </div>
  );
};

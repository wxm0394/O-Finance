import React from 'react';
import { Send } from 'lucide-react';
import { CurrencyCode, PortfolioOptimizationMethod } from '../../../types';
import { formatCurrency, formatPercent } from '../../../utils/finance';
import { PortfolioOptimizationResult } from '../types';

interface PortfolioOptimizerTabProps {
  optMethod: PortfolioOptimizationMethod;
  onOptMethodChange: (method: PortfolioOptimizationMethod) => void;
  optMaxWeightPct: number;
  onOptMaxWeightPctChange: (pct: number) => void;
  blViews: Record<string, number>;
  onUpdateBlView: (symbol: string, pctValue: number) => void;
  optimizationResult: PortfolioOptimizationResult;
  isStagingRebalance: boolean;
  onStageRebalance: () => void;
  baseCurrency: CurrencyCode;
}

export const PortfolioOptimizerTab: React.FC<PortfolioOptimizerTabProps> = ({
  optMethod,
  onOptMethodChange,
  optMaxWeightPct,
  onOptMaxWeightPctChange,
  blViews,
  onUpdateBlView,
  optimizationResult,
  isStagingRebalance,
  onStageRebalance,
  baseCurrency,
}) => {
  return (
    <div className="space-y-4">
      <div className="p-4 rounded bg-white dark:bg-[#0F1420] border border-slate-200 dark:border-slate-800 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
              Deterministic Portfolio Optimizer & Discrete Share Rebalance (HITL)
            </h2>
            <p className="text-[11px] text-slate-500">
              Computes target weights via Hierarchical Risk Parity (HRP) or Black-Litterman and stages cash-constrained dry-run trades to Approval Inbox.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 text-xs font-mono">
            {(['hrp', 'black_litterman', 'inverse_volatility'] as PortfolioOptimizationMethod[]).map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => onOptMethodChange(m)}
                className={`px-2.5 py-1 rounded transition-colors ${
                  optMethod === m
                    ? 'bg-blue-600 text-white font-semibold'
                    : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                }`}
              >
                {m === 'hrp' ? 'HRP' : m === 'black_litterman' ? 'Black-Litterman' : 'Inv-Vol'}
              </button>
            ))}
            <label className="flex items-center gap-1.5 px-2 py-1 rounded bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
              <span className="text-slate-400">Cap:</span>
              <input
                type="number"
                min={8}
                max={50}
                value={optMaxWeightPct}
                onChange={(e) => onOptMaxWeightPctChange(Math.max(8, Math.min(50, Number(e.target.value) || 15)))}
                className="w-12 bg-transparent text-right font-bold focus:outline-none"
              />
              <span>%</span>
            </label>
          </div>
        </div>

        {optMethod === 'black_litterman' && (
          <div className="p-3 rounded bg-slate-50 dark:bg-slate-900/70 border border-slate-200 dark:border-slate-800 flex flex-wrap items-center gap-4 text-xs font-mono">
            <span className="text-slate-400 font-semibold">Subjective Annual Return Views:</span>
            {(['NVDA', 'VOO', 'TLT'] as const).map((sym) => (
              <label key={sym} className="flex items-center gap-1.5">
                <span className="font-bold text-blue-500">{sym}</span>
                <input
                  type="number"
                  step={1}
                  value={Math.round((blViews[sym] ?? 0.1) * 100)}
                  onChange={(e) => onUpdateBlView(sym, Number(e.target.value) || 0)}
                  className="w-14 px-1.5 py-0.5 rounded bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-right"
                />
                <span>%</span>
              </label>
            ))}
          </div>
        )}

        <div className="grid grid-cols-2 md:grid-cols-5 gap-3 font-mono">
          <div className="p-3 rounded bg-slate-50 dark:bg-slate-900/70 border border-slate-200 dark:border-slate-800">
            <div className="text-[10px] text-slate-400">Ex-Ante Return</div>
            <div className="text-base font-bold text-emerald-500 tabular-nums">
              {formatPercent(optimizationResult.expectedAnnualReturnPct)}
            </div>
          </div>
          <div className="p-3 rounded bg-slate-50 dark:bg-slate-900/70 border border-slate-200 dark:border-slate-800">
            <div className="text-[10px] text-slate-400">Ex-Ante Volatility</div>
            <div className="text-base font-bold tabular-nums">
              {optimizationResult.expectedAnnualVolatilityPct.toFixed(2)}%
            </div>
          </div>
          <div className="p-3 rounded bg-slate-50 dark:bg-slate-900/70 border border-slate-200 dark:border-slate-800">
            <div className="text-[10px] text-slate-400">Expected Sharpe</div>
            <div className="text-base font-bold text-blue-500 tabular-nums">
              {optimizationResult.expectedSharpeRatio.toFixed(2)}
            </div>
          </div>
          <div className="p-3 rounded bg-slate-50 dark:bg-slate-900/70 border border-slate-200 dark:border-slate-800">
            <div className="text-[10px] text-slate-400">Diversification Ratio</div>
            <div className="text-base font-bold text-indigo-500 tabular-nums">
              {optimizationResult.diversificationRatio.toFixed(2)}x
            </div>
          </div>
          <div className="p-3 rounded bg-slate-50 dark:bg-slate-900/70 border border-slate-200 dark:border-slate-800">
            <div className="text-[10px] text-slate-400">Est. Turnover / Cash</div>
            <div className="text-xs font-bold tabular-nums mt-1">
              {optimizationResult.estimatedTurnoverPct.toFixed(1)}% ·{' '}
              {formatCurrency(optimizationResult.residualCashInBase, baseCurrency, { compact: true })}
            </div>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <div className="lg:col-span-5 p-4 rounded bg-white dark:bg-[#0F1420] border border-slate-200 dark:border-slate-800 space-y-2.5">
          <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
            Target vs Current Weights (Top 10)
          </h3>
          <div className="space-y-2 text-xs font-mono">
            {optimizationResult.allocations.slice(0, 10).map((row) => (
              <div key={row.symbol} className="flex items-center justify-between text-[11px]">
                <span className="font-bold text-slate-800 dark:text-slate-200 w-20">{row.symbol}</span>
                <span className="text-slate-400 tabular-nums">Cur {row.currentWeightPct.toFixed(1)}%</span>
                <span className="text-blue-500 font-bold tabular-nums">Tgt {row.targetWeightPct.toFixed(1)}%</span>
                <span
                  className={`tabular-nums w-16 text-right ${
                    row.driftPct > 1
                      ? 'text-amber-500'
                      : row.driftPct < -1
                        ? 'text-emerald-500'
                        : 'text-slate-400'
                  }`}
                >
                  {row.driftPct > 0 ? '+' : ''}
                  {row.driftPct.toFixed(1)}%
                </span>
              </div>
            ))}
          </div>
        </div>

        <div className="lg:col-span-7 p-4 rounded bg-white dark:bg-[#0F1420] border border-slate-200 dark:border-slate-800 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                Discrete Share Rebalance Orders ({optimizationResult.trades.length})
              </h3>
              <p className="text-[11px] text-slate-500">
                Integer-lot dry-run proposals; requires explicit human approval in Approval Inbox.
              </p>
            </div>
            <button
              type="button"
              disabled={isStagingRebalance || optimizationResult.trades.length === 0}
              onClick={onStageRebalance}
              className="px-3 py-1.5 rounded bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white text-xs font-medium inline-flex items-center gap-1.5"
            >
              <Send className="w-3.5 h-3.5" />
              <span>{isStagingRebalance ? 'Staging...' : 'Stage Drafts to Approval Inbox (HITL)'}</span>
            </button>
          </div>

          <div className="overflow-x-auto max-h-64 overflow-y-auto">
            <table className="w-full text-left border-collapse text-xs font-mono">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-[11px] text-slate-500">
                  <th className="py-2 pr-2 font-medium">Side</th>
                  <th className="py-2 px-2 font-medium">Symbol</th>
                  <th className="py-2 px-2 font-medium text-right">Shares</th>
                  <th className="py-2 px-2 font-medium text-right">Est. Price</th>
                  <th className="py-2 pl-2 font-medium text-right">Est. Value ({baseCurrency})</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70 text-[11px]">
                {optimizationResult.trades.map((tr) => (
                  <tr key={`${tr.side}-${tr.symbol}`} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                    <td className={`py-2 pr-2 font-bold ${tr.side === 'BUY' ? 'text-emerald-500' : 'text-rose-500'}`}>
                      {tr.side}
                    </td>
                    <td className="py-2 px-2 font-bold text-slate-900 dark:text-white">{tr.symbol}</td>
                    <td className="py-2 px-2 text-right tabular-nums">{tr.shares}</td>
                    <td className="py-2 px-2 text-right tabular-nums">
                      {formatCurrency(tr.estimatedPrice, tr.currency)}
                    </td>
                    <td className="py-2 pl-2 text-right tabular-nums font-semibold">
                      {formatCurrency(tr.estimatedValueInBase, baseCurrency)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
};

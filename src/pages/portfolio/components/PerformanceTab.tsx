import React from 'react';
import { HistoricalPoint } from '../../../types';
import { formatCurrency, formatPercent } from '../../../utils/finance';

interface PerformanceTabProps {
  netWorthHistory: HistoricalPoint[];
}

export const PerformanceTab: React.FC<PerformanceTabProps> = ({ netWorthHistory }) => {
  return (
    <div className="p-4 rounded bg-white dark:bg-[#0F1420] border border-slate-200 dark:border-slate-800 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
            12-Month Historical Portfolio Performance & Benchmark Attribution (SIMULATED)
          </h2>
          <p className="text-[11px] text-slate-500">
            Deterministic monthly progression of Investment Value, Cash Reserves, Cumulative Portfolio Return %, and Alpha vs. S&P 500 & Global 60/40.
          </p>
        </div>
        <span className="text-xs font-mono text-emerald-600 dark:text-emerald-400 font-semibold">
          12M Cumulative Portfolio Return: +24.80% (vs S&P 500 +18.90%)
        </span>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full text-left border-collapse text-xs font-mono">
          <thead>
            <tr className="border-b border-slate-200 dark:border-slate-800 text-[11px] text-slate-500">
              <th className="py-2 pr-3 font-medium">Month</th>
              <th className="py-2 px-3 font-medium text-right">Investments (USD)</th>
              <th className="py-2 px-3 font-medium text-right">Cash (USD)</th>
              <th className="py-2 px-3 font-medium text-right">Net Worth (USD)</th>
              <th className="py-2 px-3 font-medium text-right">Cum. Portfolio %</th>
              <th className="py-2 px-3 font-medium text-right">S&P 500 %</th>
              <th className="py-2 px-3 font-medium text-right">Global 60/40 %</th>
              <th className="py-2 pl-3 font-medium text-right">Active Alpha vs S&P</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70 text-[11px]">
            {netWorthHistory.map((pt) => {
              const alpha = Number((pt.portfolioReturnPct - pt.benchmarkReturnPct).toFixed(2));
              return (
                <tr key={pt.date} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                  <td className="py-2 pr-3 font-bold text-slate-800 dark:text-slate-200">
                    {pt.label} ({pt.date})
                  </td>
                  <td className="py-2 px-3 text-right tabular-nums text-blue-600 dark:text-blue-400">
                    {formatCurrency(pt.investmentsUSD, 'USD')}
                  </td>
                  <td className="py-2 px-3 text-right tabular-nums">
                    {formatCurrency(pt.cashUSD, 'USD')}
                  </td>
                  <td className="py-2 px-3 text-right tabular-nums font-bold text-slate-900 dark:text-white">
                    {formatCurrency(pt.netWorthUSD, 'USD')}
                  </td>
                  <td className="py-2 px-3 text-right tabular-nums text-emerald-600 dark:text-emerald-400 font-semibold">
                    {formatPercent(pt.portfolioReturnPct)}
                  </td>
                  <td className="py-2 px-3 text-right tabular-nums text-slate-500">
                    {formatPercent(pt.benchmarkReturnPct)}
                  </td>
                  <td className="py-2 px-3 text-right tabular-nums text-slate-500">
                    {formatPercent(Number((pt.benchmarkReturnPct * 0.85).toFixed(2)))}
                  </td>
                  <td className="py-2 pl-3 text-right tabular-nums font-semibold text-emerald-600 dark:text-emerald-400">
                    {formatPercent(alpha)}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
};

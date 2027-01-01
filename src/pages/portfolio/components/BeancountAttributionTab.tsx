import React from 'react';
import { CurrencyCode } from '../../../types';
import { formatCurrency, formatPercent } from '../../../utils/finance';
import { BeancountAttributionResult } from '../types';

interface BeancountAttributionTabProps {
  beancountAnalytics: BeancountAttributionResult;
  baseCurrency: CurrencyCode;
}

export const BeancountAttributionTab: React.FC<BeancountAttributionTabProps> = ({
  beancountAnalytics,
  baseCurrency,
}) => {
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 md:grid-cols-5 gap-3 font-mono">
        <div className="p-3.5 rounded bg-white dark:bg-[#0F1420] border border-slate-200 dark:border-slate-800">
          <div className="text-[11px] text-slate-500">Time-Weighted Return (TWR)</div>
          <div className="text-base font-bold text-emerald-600 dark:text-emerald-400 mt-1 tabular-nums">
            {formatPercent(beancountAnalytics.twrPct)}
          </div>
          <div className="text-[10px] text-slate-400 mt-0.5">Cashflow-Adjusted</div>
        </div>
        <div className="p-3.5 rounded bg-white dark:bg-[#0F1420] border border-slate-200 dark:border-slate-800">
          <div className="text-[11px] text-slate-500">Money-Weighted (XIRR)</div>
          <div className="text-base font-bold text-blue-600 dark:text-blue-400 mt-1 tabular-nums">
            {formatPercent(beancountAnalytics.xirrPct)}
          </div>
          <div className="text-[10px] text-slate-400 mt-0.5">Internal Transfers Excluded</div>
        </div>
        <div className="p-3.5 rounded bg-white dark:bg-[#0F1420] border border-slate-200 dark:border-slate-800">
          <div className="text-[11px] text-slate-500">Cash Drag Ratio</div>
          <div className="text-base font-bold text-amber-600 dark:text-amber-400 mt-1 tabular-nums">
            {beancountAnalytics.cashDragPct.toFixed(2)}%
          </div>
          <div className="text-[10px] text-slate-400 mt-0.5">
            Idle Cash: {formatCurrency(beancountAnalytics.totalCashInBase, baseCurrency, { compact: true })}
          </div>
        </div>
        <div className="p-3.5 rounded bg-white dark:bg-[#0F1420] border border-slate-200 dark:border-slate-800">
          <div className="text-[11px] text-slate-500">Est. Annual Cash Drag</div>
          <div className="text-base font-bold text-rose-600 dark:text-rose-400 mt-1 tabular-nums">
            {formatCurrency(beancountAnalytics.estimatedAnnualCashDragCost, baseCurrency)}
          </div>
          <div className="text-[10px] text-slate-400 mt-0.5">
            @ {beancountAnalytics.riskFreeRatePct}% Rf Benchmark
          </div>
        </div>
        <div className="p-3.5 rounded bg-white dark:bg-[#0F1420] border border-slate-200 dark:border-slate-800">
          <div className="text-[11px] text-slate-500">Est. TLH Tax Shield (25%)</div>
          <div className="text-base font-bold text-emerald-600 dark:text-emerald-400 mt-1 tabular-nums">
            {formatCurrency(beancountAnalytics.totalEstimatedTaxShield, baseCurrency)}
          </div>
          <div className="text-[10px] text-slate-400 mt-0.5">
            {beancountAnalytics.washSaleWarningCount} Wash-Sale Warning(s)
          </div>
        </div>
      </div>

      <div className="p-4 rounded bg-white dark:bg-[#0F1420] border border-slate-200 dark:border-slate-800 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
              Tax-Loss Harvesting (TLH) & 30-Day Wash-Sale Scanner
            </h2>
            <p className="text-[11px] text-slate-500">
              Scans open cost-basis lots for unrealized losses and cross-account 30-day wash-sale windows.
            </p>
          </div>
          <span className="text-xs font-mono text-slate-500">
            {beancountAnalytics.tlhCandidates.length} Candidate Lot(s)
          </span>
        </div>

        {beancountAnalytics.tlhCandidates.length === 0 ? (
          <div className="p-4 rounded bg-slate-50 dark:bg-slate-900/60 text-xs font-mono text-slate-500">
            No unrealized loss lots currently qualify for Tax-Loss Harvesting.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs font-mono">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-[11px] text-slate-500">
                  <th className="py-2 pr-3 font-medium">Symbol</th>
                  <th className="py-2 px-3 font-medium">Account</th>
                  <th className="py-2 px-3 font-medium text-right">Cost Basis</th>
                  <th className="py-2 px-3 font-medium text-right">Market Value</th>
                  <th className="py-2 px-3 font-medium text-right">Unrealized Loss</th>
                  <th className="py-2 px-3 font-medium text-right">Est. Tax Shield</th>
                  <th className="py-2 px-3 font-medium">Term</th>
                  <th className="py-2 pl-3 font-medium text-right">Wash-Sale Check</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70 text-[11px]">
                {beancountAnalytics.tlhCandidates.map((cand) => (
                  <tr
                    key={`${cand.symbol}-${cand.accountName}`}
                    className="hover:bg-slate-50 dark:hover:bg-slate-800/40"
                  >
                    <td className="py-2.5 pr-3 font-bold text-blue-600 dark:text-blue-400">
                      {cand.symbol}
                    </td>
                    <td className="py-2.5 px-3 font-sans text-slate-700 dark:text-slate-300">
                      {cand.accountName}
                    </td>
                    <td className="py-2.5 px-3 text-right tabular-nums">
                      {formatCurrency(cand.costBasisInBase, baseCurrency)}
                    </td>
                    <td className="py-2.5 px-3 text-right tabular-nums">
                      {formatCurrency(cand.marketValueInBase, baseCurrency)}
                    </td>
                    <td className="py-2.5 px-3 text-right tabular-nums text-rose-500 font-semibold">
                      {formatCurrency(cand.unrealizedLossInBase, baseCurrency)}
                    </td>
                    <td className="py-2.5 px-3 text-right tabular-nums text-emerald-600 dark:text-emerald-400 font-bold">
                      +{formatCurrency(cand.estimatedTaxShieldInBase, baseCurrency)}
                    </td>
                    <td className="py-2.5 px-3 text-slate-500">{cand.term}</td>
                    <td className="py-2.5 pl-3 text-right">
                      <span
                        title={cand.washSaleReason}
                        className={
                          cand.washSaleRisk
                            ? 'text-amber-600 dark:text-amber-400 font-bold'
                            : 'text-emerald-600 dark:text-emerald-400 font-semibold'
                        }
                      >
                        {cand.washSaleRisk ? 'WASH-SALE RISK' : 'CLEAR'}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};

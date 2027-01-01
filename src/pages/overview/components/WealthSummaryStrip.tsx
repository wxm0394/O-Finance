import React from 'react';
import { useI18n } from '../../../i18n';
import { CurrencyCode } from '../../../types';
import {
  AggregatedWealthSummary,
  formatCurrency,
  formatPercent,
  FX_LAST_UPDATED,
  SIMULATED_FX_RATES_TO_USD,
} from '../../../utils/finance';

interface WealthSummaryStripProps {
  wealthSummary: AggregatedWealthSummary;
  baseCurrency: CurrencyCode;
}

export const WealthSummaryStrip: React.FC<WealthSummaryStripProps> = ({
  wealthSummary,
  baseCurrency,
}) => {
  const { t } = useI18n();

  return (
    <>
      {/* 5.1 Top Wealth Summary Strip (7 Metrics) */}
      <div className="grid grid-cols-2 md:grid-cols-4 xl:grid-cols-7 gap-3">
        <div className="p-4 rounded bg-white dark:bg-[#0F1420] border border-slate-200 dark:border-slate-800">
          <div className="text-[11px] text-slate-500 dark:text-slate-400">{t.overview.totalNetWorth}</div>
          <div className="text-lg font-mono font-bold text-slate-900 dark:text-white mt-1 tabular-nums">
            {formatCurrency(wealthSummary.totalNetWorth, baseCurrency)}
          </div>
          <div className="text-[11px] font-mono text-emerald-600 dark:text-emerald-400 mt-1">
            {t.overview.netWorthSub}
          </div>
        </div>

        <div className="p-4 rounded bg-white dark:bg-[#0F1420] border border-slate-200 dark:border-slate-800">
          <div className="text-[11px] text-slate-500 dark:text-slate-400">{t.overview.totalCash}</div>
          <div className="text-lg font-mono font-semibold text-slate-900 dark:text-white mt-1 tabular-nums">
            {formatCurrency(wealthSummary.totalCash, baseCurrency)}
          </div>
          <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">
            {t.overview.totalCashSub}
          </div>
        </div>

        <div className="p-4 rounded bg-white dark:bg-[#0F1420] border border-slate-200 dark:border-slate-800">
          <div className="text-[11px] text-slate-500 dark:text-slate-400">{t.overview.totalInvestments}</div>
          <div className="text-lg font-mono font-semibold text-slate-900 dark:text-white mt-1 tabular-nums">
            {formatCurrency(wealthSummary.totalInvestments, baseCurrency)}
          </div>
          <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">
            {t.overview.totalInvestmentsSub}
          </div>
        </div>

        <div className="p-4 rounded bg-white dark:bg-[#0F1420] border border-slate-200 dark:border-slate-800">
          <div className="text-[11px] text-slate-500 dark:text-slate-400">{t.overview.totalLiabilities}</div>
          <div className="text-lg font-mono font-semibold text-rose-600 dark:text-rose-400 mt-1 tabular-nums">
            {formatCurrency(wealthSummary.totalLiabilities, baseCurrency)}
          </div>
          <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">
            0.71% Debt-to-Asset
          </div>
        </div>

        <div className="p-4 rounded bg-white dark:bg-[#0F1420] border border-slate-200 dark:border-slate-800">
          <div className="text-[11px] text-slate-500 dark:text-slate-400">{t.overview.dailyPnL}</div>
          <div className="text-lg font-mono font-semibold text-emerald-600 dark:text-emerald-400 mt-1 tabular-nums">
            {formatCurrency(wealthSummary.dailyPnL, baseCurrency, { showSign: true })}
          </div>
          <div className="text-[11px] font-mono text-emerald-600 dark:text-emerald-400 mt-1">
            {formatPercent(wealthSummary.dailyPnLPct)} Today
          </div>
        </div>

        <div className="p-4 rounded bg-white dark:bg-[#0F1420] border border-slate-200 dark:border-slate-800">
          <div className="text-[11px] text-slate-500 dark:text-slate-400">{t.overview.monthlyPnL}</div>
          <div className="text-lg font-mono font-semibold text-emerald-600 dark:text-emerald-400 mt-1 tabular-nums">
            {formatCurrency(wealthSummary.monthlyPnL, baseCurrency, { showSign: true })}
          </div>
          <div className="text-[11px] font-mono text-emerald-600 dark:text-emerald-400 mt-1">
            {formatPercent(wealthSummary.monthlyPnLPct)} 30D
          </div>
        </div>

        <div className="p-4 rounded bg-white dark:bg-[#0F1420] border border-slate-200 dark:border-slate-800">
          <div className="text-[11px] text-slate-500 dark:text-slate-400">{t.overview.overallReturn}</div>
          <div className="text-lg font-mono font-semibold text-emerald-600 dark:text-emerald-400 mt-1 tabular-nums">
            {formatCurrency(wealthSummary.overallReturn, baseCurrency, { showSign: true })}
          </div>
          <div className="text-[11px] font-mono text-emerald-600 dark:text-emerald-400 mt-1">
            {formatPercent(wealthSummary.overallReturnPct)} Total ROI
          </div>
        </div>
      </div>

      {/* Simulated FX Rates Strip */}
      <div className="px-4 py-2.5 rounded bg-white dark:bg-[#0F1420] border border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2 text-xs font-mono">
        <div className="flex items-center gap-4 text-slate-600 dark:text-slate-300">
          <span>{t.overview.fxEngineTitle}</span>
          <span>1 USD = 1.0000 USD</span>
          <span>·</span>
          <span>1 GBP = {SIMULATED_FX_RATES_TO_USD.GBP.toFixed(4)} USD</span>
          <span>·</span>
          <span>1 EUR = {SIMULATED_FX_RATES_TO_USD.EUR.toFixed(4)} USD</span>
          <span>·</span>
          <span>1 CNY = {SIMULATED_FX_RATES_TO_USD.CNY.toFixed(4)} USD</span>
        </div>
        <div className="text-slate-500 dark:text-slate-400">{FX_LAST_UPDATED}</div>
      </div>
    </>
  );
};

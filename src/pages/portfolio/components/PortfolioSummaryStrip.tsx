import React from 'react';
import { CurrencyCode } from '../../../types';
import { LedgerDataContextValue } from '../../../app/providers/types';
import { formatCurrency, formatPercent } from '../../../utils/finance';
import { useI18n } from '../../../i18n';
import { PortfolioMetrics } from '../types';

interface PortfolioSummaryStripProps {
  portfolioMetrics: PortfolioMetrics;
  wealthSummary: LedgerDataContextValue['wealthSummary'];
  baseCurrency: CurrencyCode;
  activePositionsCount: number;
}

export const PortfolioSummaryStrip: React.FC<PortfolioSummaryStripProps> = ({
  portfolioMetrics,
  wealthSummary,
  baseCurrency,
  activePositionsCount,
}) => {
  const { t } = useI18n();

  return (
    <div className="grid grid-cols-2 md:grid-cols-4 xl:grid-cols-7 gap-3 font-mono">
      <div className="p-3.5 rounded bg-white dark:bg-[#0F1420] border border-slate-200 dark:border-slate-800">
        <div className="text-[11px] text-slate-500">{t.overview.totalInvestments}</div>
        <div className="text-base font-bold text-slate-900 dark:text-white mt-1 tabular-nums">
          {formatCurrency(portfolioMetrics.totalMarketVal, baseCurrency)}
        </div>
        <div className="text-[10px] text-slate-400 mt-0.5">{t.overview.totalInvestmentsSub}</div>
      </div>

      <div className="p-3.5 rounded bg-white dark:bg-[#0F1420] border border-slate-200 dark:border-slate-800">
        <div className="text-[11px] text-slate-500">{t.portfolio.totalCostBasis}</div>
        <div className="text-base font-semibold text-slate-900 dark:text-white mt-1 tabular-nums">
          {formatCurrency(portfolioMetrics.totalCostBasis, baseCurrency)}
        </div>
        <div className="text-[10px] text-slate-400 mt-0.5">
          {activePositionsCount} Active Positions
        </div>
      </div>

      <div className="p-3.5 rounded bg-white dark:bg-[#0F1420] border border-slate-200 dark:border-slate-800">
        <div className="text-[11px] text-slate-500">{t.portfolio.unrealizedPnL}</div>
        <div className="text-base font-semibold text-emerald-600 dark:text-emerald-400 mt-1 tabular-nums">
          {formatCurrency(portfolioMetrics.unrealizedPnL, baseCurrency, { showSign: true })}
        </div>
        <div className="text-[10px] text-emerald-600 dark:text-emerald-400 mt-0.5">
          {formatPercent(portfolioMetrics.returnPct)} Open Gain
        </div>
      </div>

      <div className="p-3.5 rounded bg-white dark:bg-[#0F1420] border border-slate-200 dark:border-slate-800">
        <div className="text-[11px] text-slate-500">{t.portfolio.realizedPnLYTD}</div>
        <div className="text-base font-semibold text-emerald-600 dark:text-emerald-400 mt-1 tabular-nums">
          {formatCurrency(portfolioMetrics.totalRealized, baseCurrency, { showSign: true })}
        </div>
        <div className="text-[10px] text-slate-400 mt-0.5">Closed Lots YTD</div>
      </div>

      <div className="p-3.5 rounded bg-white dark:bg-[#0F1420] border border-slate-200 dark:border-slate-800">
        <div className="text-[11px] text-slate-500">{t.portfolio.totalDividends}</div>
        <div className="text-base font-semibold text-blue-600 dark:text-blue-400 mt-1 tabular-nums">
          {formatCurrency(portfolioMetrics.totalDividends, baseCurrency)}
        </div>
        <div className="text-[10px] text-slate-400 mt-0.5">Cash & Reinvested</div>
      </div>

      <div className="p-3.5 rounded bg-white dark:bg-[#0F1420] border border-slate-200 dark:border-slate-800">
        <div className="text-[11px] text-slate-500">{t.overview.totalCash}</div>
        <div className="text-base font-semibold text-slate-900 dark:text-white mt-1 tabular-nums">
          {formatCurrency(wealthSummary.totalCash, baseCurrency)}
        </div>
        <div className="text-[10px] text-slate-400 mt-0.5">{t.overview.totalCashSub}</div>
      </div>

      <div className="p-3.5 rounded bg-white dark:bg-[#0F1420] border border-slate-200 dark:border-slate-800">
        <div className="text-[11px] text-slate-500">{t.overview.overallReturn}</div>
        <div className="text-base font-bold text-emerald-600 dark:text-emerald-400 mt-1 tabular-nums">
          {formatPercent(wealthSummary.overallReturnPct)}
        </div>
        <div className="text-[10px] text-slate-400 mt-0.5">{t.overview.totalROI}</div>
      </div>
    </div>
  );
};

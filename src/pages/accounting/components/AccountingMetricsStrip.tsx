import React from 'react';
import { useI18n } from '../../../i18n';
import { CurrencyCode } from '../../../types';
import { AggregatedWealthSummary, formatCurrency } from '../../../utils/finance';

interface AccountingMetricsStripProps {
  baseCurrency: CurrencyCode;
  wealthSummary: AggregatedWealthSummary;
}

export const AccountingMetricsStrip: React.FC<AccountingMetricsStripProps> = ({
  baseCurrency,
  wealthSummary,
}) => {
  const { t } = useI18n();

  return (
    <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-3 font-mono">
      <div className="p-3.5 rounded bg-white dark:bg-[#0F1420] border border-slate-200 dark:border-slate-800">
        <div className="text-[11px] text-slate-500">{t.accounting.assets} ({baseCurrency})</div>
        <div className="text-base font-bold text-slate-900 dark:text-white mt-1 tabular-nums">
          {formatCurrency(wealthSummary.totalCash + wealthSummary.totalInvestments, baseCurrency)}
        </div>
        <div className="text-[10px] text-emerald-600 dark:text-emerald-400 mt-0.5">
          Banks + Brokerages
        </div>
      </div>

      <div className="p-3.5 rounded bg-white dark:bg-[#0F1420] border border-slate-200 dark:border-slate-800">
        <div className="text-[11px] text-slate-500">{t.accounting.liabilities}</div>
        <div className="text-base font-bold text-rose-600 dark:text-rose-400 mt-1 tabular-nums">
          -{formatCurrency(wealthSummary.totalLiabilities, baseCurrency)}
        </div>
        <div className="text-[10px] text-slate-400 mt-0.5">Cards & Credit Lines</div>
      </div>

      <div className="p-3.5 rounded bg-white dark:bg-[#0F1420] border border-slate-200 dark:border-slate-800">
        <div className="text-[11px] text-slate-500">{t.accounting.income}</div>
        <div className="text-base font-bold text-emerald-600 dark:text-emerald-400 mt-1 tabular-nums">
          $294,180.00
        </div>
        <div className="text-[10px] text-slate-400 mt-0.5">Salary, Div, Interest</div>
      </div>

      <div className="p-3.5 rounded bg-white dark:bg-[#0F1420] border border-slate-200 dark:border-slate-800">
        <div className="text-[11px] text-slate-500">{t.accounting.expenses}</div>
        <div className="text-base font-bold text-slate-900 dark:text-white mt-1 tabular-nums">
          $129,485.00
        </div>
        <div className="text-[10px] text-slate-400 mt-0.5">Incl. Taxes & Housing</div>
      </div>

      <div className="p-3.5 rounded bg-white dark:bg-[#0F1420] border border-slate-200 dark:border-slate-800">
        <div className="text-[11px] text-slate-500">{t.accounting.equity}</div>
        <div className="text-base font-bold text-blue-600 dark:text-blue-400 mt-1 tabular-nums">
          {formatCurrency(wealthSummary.totalNetWorth, baseCurrency)}
        </div>
        <div className="text-[10px] text-slate-400 mt-0.5">A - L = Equity</div>
      </div>

      <div className="p-3.5 rounded bg-white dark:bg-[#0F1420] border border-slate-200 dark:border-slate-800">
        <div className="text-[11px] text-slate-500">{t.accounting.trialBalance}</div>
        <div className="text-base font-bold text-emerald-600 dark:text-emerald-400 mt-1 tabular-nums">
          0.00 USD
        </div>
        <div className="text-[10px] text-emerald-600 dark:text-emerald-400 mt-0.5">
          bean-check: PASSED (Sim)
        </div>
      </div>
    </div>
  );
};

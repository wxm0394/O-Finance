import React from 'react';
import { CurrencyCode } from '../../../types';
import { formatCurrency } from '../../../utils/finance';
import { useI18n } from '../../../i18n';
import { DIVIDEND_HISTORY_YTD } from '../types';

interface DividendsTabProps {
  totalDividends: number;
  baseCurrency: CurrencyCode;
}

export const DividendsTab: React.FC<DividendsTabProps> = ({ totalDividends, baseCurrency }) => {
  const { t, l } = useI18n();

  return (
    <div className="p-4 rounded bg-white dark:bg-[#0F1420] border border-slate-200 dark:border-slate-800 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
            {t.portfolio.dividendTitle}
          </h2>
          <p className="text-[11px] text-slate-500">{t.portfolio.dividendSubtitle}</p>
        </div>
        <span className="text-xs font-mono text-emerald-600 dark:text-emerald-400 font-semibold">
          {t.portfolio.totalDividends} ({baseCurrency}): {formatCurrency(totalDividends, baseCurrency)}
        </span>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full text-left border-collapse text-xs font-mono">
          <thead>
            <tr className="border-b border-slate-200 dark:border-slate-800 text-[11px] text-slate-500">
              <th className="py-2 pr-3 font-medium">Dist ID</th>
              <th className="py-2 px-3 font-medium">Ex-Date / Pay Date</th>
              <th className="py-2 px-3 font-medium">{t.portfolio.colSymbol} & {t.portfolio.colSecurity}</th>
              <th className="py-2 px-3 font-medium">{t.portfolio.colAccount}</th>
              <th className="py-2 px-3 font-medium text-right">Gross Div</th>
              <th className="py-2 px-3 font-medium text-right">Tax Withheld</th>
              <th className="py-2 px-3 font-medium text-right">Net Cash</th>
              <th className="py-2 pl-3 font-medium">{t.accounting.colAccount}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70 text-[11px]">
            {DIVIDEND_HISTORY_YTD.map((d) => (
              <tr key={d.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                <td className="py-2.5 pr-3 text-blue-600 dark:text-blue-400 font-bold">{d.id}</td>
                <td className="py-2.5 px-3 text-slate-500">
                  {d.exDate} → {d.payDate}
                </td>
                <td className="py-2.5 px-3 font-sans">
                  <span className="font-mono font-bold text-slate-900 dark:text-white">{d.symbol}</span> ·{' '}
                  <span className="text-slate-600 dark:text-slate-300">{d.security}</span>
                </td>
                <td className="py-2.5 px-3 font-sans text-slate-600 dark:text-slate-300">{l(d.account)}</td>
                <td className="py-2.5 px-3 text-right tabular-nums">
                  {formatCurrency(d.grossAmount, d.currency)} {d.currency}
                </td>
                <td className="py-2.5 px-3 text-right tabular-nums text-rose-500">
                  {d.withholdingTax > 0 ? `-${formatCurrency(d.withholdingTax, d.currency)}` : '0.00'}
                </td>
                <td className="py-2.5 px-3 text-right tabular-nums font-bold text-emerald-600 dark:text-emerald-400">
                  +{formatCurrency(d.netAmount, d.currency)} {d.currency}
                </td>
                <td className="py-2.5 pl-3 text-slate-500">{d.ledgerAccount}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
};

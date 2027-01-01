import React from 'react';
import { useI18n } from '../../../i18n';
import { CurrencyCode, FinancialAccount } from '../../../types';
import { convertCurrency, formatCurrency } from '../../../utils/finance';

interface ActiveAccountsTableProps {
  accounts: FinancialAccount[];
  baseCurrency: CurrencyCode;
  isSyncing: boolean;
  onSyncInstitution: (institution: string) => void;
}

export const ActiveAccountsTable: React.FC<ActiveAccountsTableProps> = ({
  accounts,
  baseCurrency,
  isSyncing,
  onSyncInstitution,
}) => {
  const { t, l } = useI18n();

  return (
    <div className="rounded bg-white dark:bg-[#0F1420] border border-slate-200 dark:border-slate-800 overflow-hidden">
      <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
        <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
          Active Financial Accounts ({accounts.length} DEMO Accounts)
        </h2>
        <span className="text-xs font-mono text-slate-500 dark:text-slate-400">
          Base Equivalent shown in {baseCurrency}
        </span>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full text-left border-collapse text-xs min-w-[960px]">
          <thead>
            <tr className="border-b border-slate-200 dark:border-slate-800 text-[11px] text-slate-500 dark:text-slate-400 bg-slate-50/70 dark:bg-slate-900/60">
              <th className="py-2.5 pl-3 pr-2 font-medium">{t.accounts.institution}</th>
              <th className="py-2.5 px-2 font-medium">{t.accounts.accountName}</th>
              <th className="py-2.5 px-2 font-medium">{t.accounts.type}</th>
              <th className="py-2.5 px-2 font-medium">{t.accounts.currency}</th>
              <th className="py-2.5 px-2 font-medium text-right">{t.accounts.balance}</th>
              <th className="py-2.5 px-2 font-medium text-right">{t.accounts.availableCash}</th>
              <th className="py-2.5 px-2 font-medium text-right">{t.accounts.investmentValue}</th>
              <th className="py-2.5 px-2 font-medium">{t.accounts.lastSync}</th>
              <th className="py-2.5 px-2 font-medium">{t.accounts.status}</th>
              <th className="py-2.5 px-2 font-medium">{t.accounts.freshness}</th>
              <th className="sticky right-0 z-10 bg-slate-50 dark:bg-slate-900 border-l border-slate-200 dark:border-slate-800 py-2.5 px-3 font-medium text-right shadow-[-4px_0_6px_rgba(0,0,0,0.04)]">
                {t.accounts.action}
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
            {accounts.map((acc) => {
              const netInBase = convertCurrency(
                acc.availableCash + acc.investmentValue - acc.liabilityAmount,
                acc.currency,
                baseCurrency
              );
              return (
                <tr key={acc.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                  <td className="py-2.5 pl-3 pr-2 font-medium text-slate-900 dark:text-slate-100 whitespace-nowrap">
                    {l(acc.institution.replace(' (Simulated)', ''))}
                  </td>
                  <td className="py-2.5 px-2 text-slate-700 dark:text-slate-300 max-w-[185px]">
                    <div className="truncate font-medium">{l(acc.accountName)}</div>
                    <div className="text-[10px] font-mono text-slate-400">
                      {acc.accountNumberMasked} · {acc.region}
                    </div>
                  </td>
                  <td className="py-2.5 px-2 font-mono text-[11px] text-slate-600 dark:text-slate-400 whitespace-nowrap">
                    {l(acc.accountType)}
                  </td>
                  <td className="py-2.5 px-1.5 font-mono font-semibold text-slate-800 dark:text-white">
                    {acc.currency}
                  </td>
                  <td className="py-2.5 px-2 font-mono text-right tabular-nums whitespace-nowrap">
                    <div className="font-semibold text-slate-900 dark:text-white">
                      {formatCurrency(acc.currentBalance, acc.currency)}
                    </div>
                    {acc.currency !== baseCurrency && (
                      <div className="text-[10px] text-slate-400">
                        ≈ {formatCurrency(netInBase, baseCurrency)}
                      </div>
                    )}
                  </td>
                  <td className="py-2.5 px-2 font-mono text-right text-emerald-600 dark:text-emerald-400 tabular-nums whitespace-nowrap">
                    {formatCurrency(acc.availableCash, acc.currency)}
                  </td>
                  <td className="py-2.5 px-2 font-mono text-right text-blue-600 dark:text-blue-400 tabular-nums whitespace-nowrap">
                    {formatCurrency(acc.investmentValue, acc.currency)}
                  </td>
                  <td className="py-2.5 px-2 font-mono text-[11px] text-slate-500 dark:text-slate-400 whitespace-nowrap">
                    {acc.lastSync.slice(5, 16)}
                  </td>
                  <td className="py-2.5 px-2 font-mono text-[11px] whitespace-nowrap">
                    <span
                      className={
                        isSyncing
                          ? 'text-blue-600 dark:text-blue-400 font-semibold'
                          : acc.connectionStatus === 'Connected (Simulated)'
                            ? 'text-emerald-600 dark:text-emerald-400 font-semibold'
                            : acc.connectionStatus === 'Authorization Required' ||
                              acc.connectionStatus === 'Sync Failed'
                                ? 'text-rose-600 dark:text-rose-600 font-semibold'
                                : acc.connectionStatus === 'Stale Data' ||
                                  acc.connectionStatus === 'Not Connected'
                                    ? 'text-amber-600 dark:text-amber-400 font-semibold'
                                    : 'text-slate-600 dark:text-slate-300'
                      }
                    >
                      {isSyncing ? t.nav.syncing : l(acc.connectionStatus)}
                    </span>
                  </td>
                  <td className="py-2.5 px-2 font-mono text-[11px] text-slate-500 dark:text-slate-400 whitespace-nowrap">
                    {l(acc.dataFreshness)}
                  </td>
                  <td className="sticky right-0 z-10 bg-white dark:bg-[#0F1420] border-l border-slate-100 dark:border-slate-800/80 py-2.5 px-3 text-right font-mono text-[11px] whitespace-nowrap shadow-[-4px_0_6px_rgba(0,0,0,0.04)]">
                    <button
                      type="button"
                      onClick={() => onSyncInstitution(acc.institution)}
                      className="px-2.5 py-1 text-[11px] font-mono rounded bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 transition-colors shadow-xs"
                    >
                      {t.accounts.syncNow}
                    </button>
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

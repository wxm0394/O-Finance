import React from 'react';
import { FinancialAccount } from '../../../types';
import { formatCurrency } from '../../../utils/finance';

interface ReconciliationViewProps {
  accounts: FinancialAccount[];
}

export const ReconciliationView: React.FC<ReconciliationViewProps> = ({ accounts }) => {
  return (
    <div className="p-4 rounded bg-white dark:bg-[#0F1420] border border-slate-200 dark:border-slate-800 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
            Multi-Institution Statement vs. Beancount Ledger Reconciliation (DEMO)
          </h2>
          <p className="text-[11px] text-slate-500">
            Compares external simulated bank/brokerage statement balances against posted Beancount assertions (`balance` directives).
          </p>
        </div>
        <span className="text-xs font-mono text-emerald-600 dark:text-emerald-400">
          Posted Ledger Discrepancy: 0.00
        </span>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full text-left border-collapse text-xs font-mono">
          <thead>
            <tr className="border-b border-slate-200 dark:border-slate-800 text-[11px] text-slate-500">
              <th className="py-2 pr-3 font-medium">Account</th>
              <th className="py-2 px-3 font-medium">Beancount Directive Account</th>
              <th className="py-2 px-3 font-medium text-right">Statement Balance</th>
              <th className="py-2 px-3 font-medium text-right">Beancount Posted</th>
              <th className="py-2 px-3 font-medium text-right">Unposted Drafts</th>
              <th className="py-2 pl-3 font-medium text-right">Reconciliation Status</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70 text-[11px]">
            {accounts.map((acc) => {
              const hasUnposted = acc.id === 'acc-us-bank';
              const hasAnomaly = acc.id === 'acc-eu-bank';
              return (
                <tr key={acc.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                  <td className="py-2.5 pr-3 font-sans font-medium text-slate-900 dark:text-white">
                    {acc.institution.replace(' (Simulated)', '')} ({acc.currency})
                  </td>
                  <td className="py-2.5 px-3 text-blue-600 dark:text-blue-400">
                    Assets:{acc.accountType}:{acc.institution.replace(/[^a-zA-Z]/g, '')}
                  </td>
                  <td className="py-2.5 px-3 text-right tabular-nums">
                    {formatCurrency(acc.currentBalance, acc.currency)}
                  </td>
                  <td className="py-2.5 px-3 text-right tabular-nums">
                    {formatCurrency(acc.currentBalance, acc.currency)}
                  </td>
                  <td className="py-2.5 px-3 text-right tabular-nums">
                    {hasUnposted ? '2 Drafts ($2,120.00)' : hasAnomaly ? '1 Fee Flag (€45.00)' : '0 Drafts'}
                  </td>
                  <td className="py-2.5 pl-3 text-right">
                    <span
                      className={
                        hasUnposted || hasAnomaly
                          ? 'text-amber-600 dark:text-amber-400 font-semibold'
                          : 'text-emerald-600 dark:text-emerald-400 font-semibold'
                      }
                    >
                      {hasUnposted
                        ? 'Pending Draft Approval'
                        : hasAnomaly
                        ? 'Fee Anomaly Flagged'
                        : 'Reconciled (0.00 Diff)'}
                    </span>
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

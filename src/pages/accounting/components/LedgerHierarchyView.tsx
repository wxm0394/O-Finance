import React from 'react';
import { BookOpen, ChevronDown, ChevronRight } from 'lucide-react';
import { JournalEntry } from '../../../types';
import { formatCurrency } from '../../../utils/finance';
import { ACCOUNT_TREE } from '../constants';

interface LedgerHierarchyViewProps {
  journalEntries: JournalEntry[];
  expandedEntryId: string | null;
  onToggleExpand: (entryId: string) => void;
  onRunBeanCheck: () => void;
}

export const LedgerHierarchyView: React.FC<LedgerHierarchyViewProps> = ({
  journalEntries,
  expandedEntryId,
  onToggleExpand,
  onRunBeanCheck,
}) => {
  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
      {/* Account Hierarchy Tree */}
      <div className="lg:col-span-4 p-4 rounded bg-white dark:bg-[#0F1420] border border-slate-200 dark:border-slate-800 space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-semibold text-slate-900 dark:text-white flex items-center gap-1.5">
            <BookOpen className="w-4 h-4 text-blue-500" />
            <span>Beancount Chart of Accounts</span>
          </h2>
          <span className="text-[11px] font-mono text-slate-400">5 Root Classes</span>
        </div>

        <div className="space-y-3 text-xs font-mono">
          {ACCOUNT_TREE.map((group) => (
            <div
              key={group.root}
              className="p-2.5 rounded bg-slate-50 dark:bg-slate-900/70 border border-slate-200 dark:border-slate-800"
            >
              <div className="flex items-center justify-between font-bold text-slate-900 dark:text-white pb-1.5 border-b border-slate-200 dark:border-slate-800">
                <span>{group.root}</span>
                <span>{group.balanceUSD}</span>
              </div>
              <div className="mt-1.5 space-y-1 pl-2">
                {group.children.map((child) => (
                  <div
                    key={child.name}
                    className="flex items-center justify-between text-[11px] text-slate-600 dark:text-slate-400"
                  >
                    <span className="truncate pr-2">{child.name}</span>
                    <span className="text-slate-800 dark:text-slate-200 shrink-0 tabular-nums">
                      {child.balance}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Double-Entry Ledger View */}
      <div className="lg:col-span-8 p-4 rounded bg-white dark:bg-[#0F1420] border border-slate-200 dark:border-slate-800 space-y-3">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
              Beancount Journal Entries (Click Row to Expand Postings)
            </h2>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              Every entry enforces strict double-entry conservation: Debits + Credits = 0
            </p>
          </div>
          <button
            type="button"
            onClick={onRunBeanCheck}
            className="px-2.5 py-1 rounded bg-slate-100 dark:bg-slate-800 text-xs font-mono text-slate-700 dark:text-slate-200 hover:bg-slate-200"
          >
            Run bean-check (Sim)
          </button>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 text-[11px] text-slate-500 dark:text-slate-400">
                <th className="py-2 pr-2 font-medium">Entry ID</th>
                <th className="py-2 px-2 font-medium">Date</th>
                <th className="py-2 px-2 font-medium">Payee & Narration</th>
                <th className="py-2 px-2 font-medium">Primary Account</th>
                <th className="py-2 px-2 font-medium text-right">Debit / Credit</th>
                <th className="py-2 pl-2 font-medium text-right">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
              {journalEntries.map((je) => {
                const isExpanded = expandedEntryId === je.id;
                const firstPosting = je.postings[0];
                return (
                  <React.Fragment key={je.id}>
                    <tr
                      onClick={() => onToggleExpand(je.id)}
                      className="hover:bg-slate-50 dark:hover:bg-slate-800/40 cursor-pointer"
                    >
                      <td className="py-2.5 pr-2 font-mono text-[11px] text-blue-600 dark:text-blue-400 whitespace-nowrap">
                        <div className="flex items-center gap-1">
                          {isExpanded ? (
                            <ChevronDown className="w-3.5 h-3.5" />
                          ) : (
                            <ChevronRight className="w-3.5 h-3.5" />
                          )}
                          <span>{je.id}</span>
                        </div>
                      </td>
                      <td className="py-2.5 px-2 font-mono text-[11px] text-slate-500 whitespace-nowrap">
                        {je.date}
                      </td>
                      <td className="py-2.5 px-2">
                        <div className="font-medium text-slate-900 dark:text-slate-100">
                          {je.flag} "{je.payee}"
                        </div>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate max-w-xs">
                          {je.narration}
                        </div>
                      </td>
                      <td className="py-2.5 px-2 font-mono text-[11px] text-slate-600 dark:text-slate-300 truncate max-w-[180px]">
                        {firstPosting?.account}
                      </td>
                      <td className="py-2.5 px-2 font-mono text-right whitespace-nowrap tabular-nums">
                        {firstPosting
                          ? `${formatCurrency(firstPosting.amount, firstPosting.currency, { showSign: true })} ${firstPosting.currency}`
                          : '—'}
                      </td>
                      <td className="py-2.5 pl-2 font-mono text-[11px] text-right whitespace-nowrap">
                        <span
                          className={
                            je.status === 'Posted'
                              ? 'text-emerald-600 dark:text-emerald-400'
                              : je.status === 'Rejected'
                              ? 'text-rose-600 dark:text-rose-400'
                              : 'text-amber-600 dark:text-amber-400 font-semibold'
                          }
                        >
                          {je.status}
                        </span>
                      </td>
                    </tr>

                    {isExpanded && (
                      <tr className="bg-slate-50/70 dark:bg-slate-900/60">
                        <td colSpan={6} className="p-3 space-y-2">
                          <div className="flex items-center justify-between text-[11px] font-mono text-slate-500">
                            <span>Source Document: {je.sourceDocument}</span>
                            <span>Confidence: {((je.confidence || 0.99) * 100).toFixed(0)}%</span>
                          </div>
                          <pre className="p-3 rounded bg-slate-950 text-emerald-400 font-mono text-xs overflow-x-auto">
                            {je.rawBeancount}
                          </pre>
                        </td>
                      </tr>
                    )}
                  </React.Fragment>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};

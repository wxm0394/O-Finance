import React from 'react';
import { Eye } from 'lucide-react';
import { useI18n } from '../../../i18n';
import { AssistantTaskLog, TransactionRecord } from '../../../types';
import { formatCurrency } from '../../../utils/finance';
import { SelectedOverviewActivity } from '../hooks/useOverviewMetrics';

interface RecentActivityCardProps {
  transactions: TransactionRecord[];
  assistantTaskLogs: AssistantTaskLog[];
  onSelectActivity: (activity: SelectedOverviewActivity) => void;
  onViewAllTransactions: () => void;
}

export const RecentActivityCard: React.FC<RecentActivityCardProps> = ({
  transactions,
  assistantTaskLogs,
  onSelectActivity,
  onViewAllTransactions,
}) => {
  const { t } = useI18n();

  return (
    <div className="lg:col-span-8 p-4 rounded bg-white dark:bg-[#0F1420] border border-slate-200 dark:border-slate-800">
      <div className="flex items-center justify-between mb-3">
        <div>
          <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
            {t.overview.recentActivity}
          </h2>
          <p className="text-[11px] text-slate-500 dark:text-slate-400">
            {t.overview.recentActivitySub}
          </p>
        </div>
        <button
          type="button"
          onClick={onViewAllTransactions}
          className="text-xs text-blue-600 dark:text-blue-400 hover:underline"
        >
          View All {transactions.length} Transactions →
        </button>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full text-left border-collapse text-xs">
          <thead>
            <tr className="border-b border-slate-200 dark:border-slate-800 text-[11px] text-slate-500 dark:text-slate-400">
              <th className="py-2 pr-3 font-medium">Date</th>
              <th className="py-2 px-3 font-medium">Source / Account</th>
              <th className="py-2 px-3 font-medium">Type</th>
              <th className="py-2 px-3 font-medium">Description</th>
              <th className="py-2 px-3 font-medium text-right">Amount</th>
              <th className="py-2 pl-3 font-medium text-right">Action</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
            {transactions.slice(0, 6).map((tx) => (
              <tr
                key={tx.id}
                onClick={() => onSelectActivity({ type: 'transaction', tx })}
                className="hover:bg-slate-50 dark:hover:bg-slate-800/40 cursor-pointer transition-colors"
              >
                <td className="py-2 pr-3 font-mono text-[11px] text-slate-500 dark:text-slate-400 whitespace-nowrap">
                  {tx.date}
                </td>
                <td className="py-2 px-3 whitespace-nowrap text-slate-700 dark:text-slate-300">
                  {tx.institution}
                </td>
                <td className="py-2 px-3 font-mono text-[11px] text-slate-600 dark:text-slate-400 whitespace-nowrap">
                  {tx.type}
                </td>
                <td className="py-2 px-3 text-slate-900 dark:text-slate-100 max-w-xs truncate">
                  {tx.description}
                </td>
                <td
                  className={`py-2 px-3 font-mono text-right whitespace-nowrap tabular-nums ${
                    tx.direction === 'Internal Transfer'
                      ? 'text-blue-600 dark:text-blue-400'
                      : tx.amount >= 0
                      ? 'text-emerald-600 dark:text-emerald-400'
                      : 'text-slate-900 dark:text-slate-100'
                  }`}
                >
                  {formatCurrency(tx.amount, tx.currency, { showSign: true })} {tx.currency}
                </td>
                <td className="py-2 pl-3 text-right">
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onSelectActivity({ type: 'transaction', tx });
                    }}
                    className="inline-flex items-center gap-1 text-[11px] text-blue-600 dark:text-blue-400 hover:underline"
                  >
                    <Eye className="w-3 h-3" />
                    <span>Inspect</span>
                  </button>
                </td>
              </tr>
            ))}
            {assistantTaskLogs.slice(0, 2).map((log) => (
              <tr
                key={log.id}
                onClick={() => onSelectActivity({ type: 'assistant', log })}
                className="hover:bg-slate-50 dark:hover:bg-slate-800/40 cursor-pointer transition-colors"
              >
                <td className="py-2 pr-3 font-mono text-[11px] text-slate-500 dark:text-slate-400 whitespace-nowrap">
                  {log.timestamp.slice(0, 10)}
                </td>
                <td className="py-2 px-3 whitespace-nowrap text-blue-600 dark:text-blue-400 font-medium">
                  {log.assistantName} ({log.taskMode})
                </td>
                <td className="py-2 px-3 font-mono text-[11px] text-slate-500 dark:text-slate-400 whitespace-nowrap">
                  Assistant Run
                </td>
                <td className="py-2 px-3 text-slate-900 dark:text-slate-100 max-w-xs truncate">
                  {log.taskSummary}
                </td>
                <td className="py-2 px-3 font-mono text-right text-[11px] text-slate-500 dark:text-slate-400 whitespace-nowrap">
                  {log.tokensUsed !== null ? `${log.tokensUsed} tok` : 'Demo Adapter (0 real tok)'} · {log.durationMs}ms
                </td>
                <td className="py-2 pl-3 text-right">
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onSelectActivity({ type: 'assistant', log });
                    }}
                    className="inline-flex items-center gap-1 text-[11px] text-blue-600 dark:text-blue-400 hover:underline"
                  >
                    <Eye className="w-3 h-3" />
                    <span>Inspect</span>
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
};

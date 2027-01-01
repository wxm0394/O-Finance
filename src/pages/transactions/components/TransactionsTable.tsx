import React from 'react';
import { Link2, Eye, ArrowUpDown } from 'lucide-react';
import { TransactionRecord } from '../../../types';
import { formatCurrency } from '../../../utils/finance';
import { useI18n } from '../../../i18n';

interface TransactionsTableProps {
  paginatedTx: TransactionRecord[];
  totalFiltered: number;
  currentPage: number;
  totalPages: number;
  pageSize: number;
  onToggleSort: (field: 'date' | 'amount') => void;
  onSelectTx: (tx: TransactionRecord) => void;
  onResetFilters: () => void;
  onPageChange: (page: number) => void;
}

export const TransactionsTable: React.FC<TransactionsTableProps> = ({
  paginatedTx,
  totalFiltered,
  currentPage,
  totalPages,
  pageSize,
  onToggleSort,
  onSelectTx,
  onResetFilters,
  onPageChange,
}) => {
  const { t, l } = useI18n();

  return (
    <div className="rounded bg-white dark:bg-[#0F1420] border border-slate-200 dark:border-slate-800 overflow-hidden">
      <div className="overflow-x-auto">
        <table className="w-full text-left border-collapse text-xs">
          <thead>
            <tr className="border-b border-slate-200 dark:border-slate-800 text-[11px] text-slate-500 dark:text-slate-400 bg-slate-50/50 dark:bg-slate-900/40">
              <th className="py-2.5 px-3 font-medium">
                <button
                  type="button"
                  onClick={() => onToggleSort('date')}
                  className="flex items-center gap-1 hover:text-slate-900 dark:hover:text-white"
                >
                  <span>{t.transactions.colDate}</span>
                  <ArrowUpDown className="w-3 h-3" />
                </button>
              </th>
              <th className="py-2.5 px-3 font-medium">{t.transactions.colInstitution}</th>
              <th className="py-2.5 px-3 font-medium">{t.transactions.colType}</th>
              <th className="py-2.5 px-3 font-medium">{t.transactions.colDescription}</th>
              <th className="py-2.5 px-2 font-medium">Symbol</th>
              <th className="py-2.5 px-2 font-medium text-right">Qty / Price</th>
              <th className="py-2.5 px-2 font-medium text-right">Fees</th>
              <th className="py-2.5 px-3 font-medium text-right">
                <button
                  type="button"
                  onClick={() => onToggleSort('amount')}
                  className="inline-flex items-center gap-1 hover:text-slate-900 dark:hover:text-white"
                >
                  <span>{t.transactions.colAmount}</span>
                  <ArrowUpDown className="w-3 h-3" />
                </button>
              </th>
              <th className="py-2.5 px-3 font-medium">{t.transactions.colCategory}</th>
              <th className="py-2.5 px-3 font-medium">{t.transactions.colLedgerStatus}</th>
              <th className="py-2.5 px-3 font-medium text-right">{t.transactions.colAction}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
            {paginatedTx.length === 0 ? (
              <tr>
                <td colSpan={11} className="py-8 text-center text-slate-500 dark:text-slate-400">
                  {t.transactions.noMatching}{' '}
                  <button
                    type="button"
                    onClick={onResetFilters}
                    className="text-blue-600 dark:text-blue-400 underline font-medium ml-1"
                  >
                    {t.transactions.resetFilters}
                  </button>
                </td>
              </tr>
            ) : (
              paginatedTx.map((tx) => {
                const amountTone =
                  tx.direction === 'Internal Transfer'
                    ? 'text-blue-600 dark:text-blue-400'
                    : tx.amount >= 0
                    ? 'text-emerald-600 dark:text-emerald-400'
                    : 'text-slate-900 dark:text-slate-100';
                const statusTone =
                  tx.ledgerStatus === 'Posted'
                    ? 'text-emerald-600 dark:text-emerald-400'
                    : tx.ledgerStatus === 'Anomaly Flagged'
                    ? 'text-rose-600 dark:text-rose-400 font-semibold'
                    : 'text-amber-600 dark:text-amber-400 font-semibold';

                return (
                  <tr
                    key={tx.id}
                    onClick={() => onSelectTx(tx)}
                    className="hover:bg-slate-50 dark:hover:bg-slate-800/40 cursor-pointer"
                  >
                    <td className="py-2.5 px-3 font-mono text-[11px] text-slate-500 dark:text-slate-400 whitespace-nowrap">
                      {tx.date}
                    </td>
                    <td className="py-2.5 px-3 whitespace-nowrap">
                      <div className="font-medium text-slate-900 dark:text-slate-100">
                        {l(tx.institution)}
                      </div>
                      <div className="text-[10px] text-slate-400">{tx.id}</div>
                    </td>
                    <td className="py-2.5 px-3 font-mono text-[11px] text-slate-600 dark:text-slate-300 whitespace-nowrap">
                      {l(tx.type)}
                    </td>
                    <td className="py-2.5 px-3 max-w-sm">
                      <div className="text-slate-900 dark:text-slate-100 truncate">
                        {tx.description}
                      </div>
                      {tx.transferGroupId && (
                        <div className="flex items-center gap-1 text-[11px] font-mono text-blue-600 dark:text-blue-400 mt-0.5">
                          <Link2 className="w-3 h-3 shrink-0" />
                          <span>
                            {t.transactions.transferBadge} [{tx.transferGroupId}] ↔{' '}
                            {l(tx.transferCounterpartyAccount)}
                          </span>
                        </div>
                      )}
                    </td>
                    <td className="py-2.5 px-2 font-mono text-[11px] font-semibold text-slate-700 dark:text-slate-300">
                      {tx.symbol || '—'}
                    </td>
                    <td className="py-2.5 px-2 font-mono text-[11px] text-right text-slate-500 dark:text-slate-400 whitespace-nowrap tabular-nums">
                      {tx.quantity ? `${tx.quantity} @ ${tx.price}` : '—'}
                    </td>
                    <td className="py-2.5 px-2 font-mono text-[11px] text-right text-slate-500 dark:text-slate-400 tabular-nums">
                      {tx.fees > 0 ? formatCurrency(tx.fees, tx.currency) : '0.00'}
                    </td>
                    <td
                      className={`py-2.5 px-3 font-mono text-right font-semibold whitespace-nowrap tabular-nums ${amountTone}`}
                    >
                      {formatCurrency(tx.amount, tx.currency, { showSign: true })} {tx.currency}
                    </td>
                    <td className="py-2.5 px-3 font-mono text-[11px] text-slate-600 dark:text-slate-400 truncate max-w-[160px]">
                      {l(tx.category)}
                    </td>
                    <td className="py-2.5 px-3 font-mono text-[11px] whitespace-nowrap">
                      <span className={statusTone}>{l(tx.ledgerStatus)}</span>
                    </td>
                    <td className="py-2.5 px-3 text-right">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onSelectTx(tx);
                        }}
                        className="text-blue-600 dark:text-blue-400 hover:underline inline-flex items-center gap-1 text-[11px]"
                      >
                        <Eye className="w-3 h-3" />
                        <span>{t.transactions.inspectBtn}</span>
                      </button>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      <div className="px-4 py-3 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between text-xs">
        <div className="text-slate-500 dark:text-slate-400 font-mono">
          Showing {(currentPage - 1) * pageSize + 1}–
          {Math.min(currentPage * pageSize, totalFiltered)} of {totalFiltered} records (DEMO)
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={currentPage <= 1}
            onClick={() => onPageChange(Math.max(1, currentPage - 1))}
            className="px-2.5 py-1 rounded bg-slate-100 dark:bg-slate-800 disabled:opacity-40 text-slate-700 dark:text-slate-200 font-mono"
          >
            Prev
          </button>
          <span className="font-mono">
            Page {currentPage} / {totalPages}
          </span>
          <button
            type="button"
            disabled={currentPage >= totalPages}
            onClick={() => onPageChange(Math.min(totalPages, currentPage + 1))}
            className="px-2.5 py-1 rounded bg-slate-100 dark:bg-slate-800 disabled:opacity-40 text-slate-700 dark:text-slate-200 font-mono"
          >
            Next
          </button>
        </div>
      </div>
    </div>
  );
};

import React from 'react';
import { X, BookOpen } from 'lucide-react';
import { JournalEntry, TransactionRecord } from '../../../types';
import { formatCurrency } from '../../../utils/finance';
import { useI18n } from '../../../i18n';

interface TransactionDetailModalProps {
  transaction: TransactionRecord;
  linkedJournal?: JournalEntry;
  onClose: () => void;
  onNavigateAccounting: () => void;
}

export const TransactionDetailModal: React.FC<TransactionDetailModalProps> = ({
  transaction,
  linkedJournal,
  onClose,
  onNavigateAccounting,
}) => {
  const { t, l } = useI18n();

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Transaction Details Modal"
      className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4"
    >
      <div className="bg-white dark:bg-[#111726] border border-slate-200 dark:border-slate-700 rounded max-w-2xl w-full p-5 space-y-4 shadow-2xl">
        <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-3">
          <div>
            <h3 className="text-sm font-display font-bold text-slate-900 dark:text-white">
              {t.transactions.modalTitle} · {transaction.id} ({l(transaction.type)})
            </h3>
            <p className="text-[11px] font-mono text-slate-500 dark:text-slate-400">
              Data Source: {transaction.dataSource} · DEMO DATA
            </p>
          </div>
          <button
            type="button"
            aria-label={t.transactions.closeModal}
            onClick={onClose}
            className="text-slate-400 hover:text-slate-200"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 text-xs font-mono bg-slate-50 dark:bg-slate-900/80 p-3 rounded border border-slate-200 dark:border-slate-800">
          <div>
            <span className="text-[10px] text-slate-400 block">{t.transactions.colDate}</span>
            <span>{transaction.date}</span>
          </div>
          <div>
            <span className="text-[10px] text-slate-400 block">{t.accounts.accountName}</span>
            <span>{l(transaction.accountName)}</span>
          </div>
          <div>
            <span className="text-[10px] text-slate-400 block">{t.transactions.colAmount}</span>
            <span className="font-bold">
              {formatCurrency(transaction.amount, transaction.currency, { showSign: true })}{' '}
              {transaction.currency}
            </span>
          </div>
          <div>
            <span className="text-[10px] text-slate-400 block">
              {t.transactions.colDescription}
            </span>
            <span>{transaction.payee}</span>
          </div>
          <div>
            <span className="text-[10px] text-slate-400 block">{t.accounting.colAccount}</span>
            <span>{transaction.category}</span>
          </div>
          <div>
            <span className="text-[10px] text-slate-400 block">
              {t.transactions.colLedgerStatus}
            </span>
            <span>{l(transaction.ledgerStatus)}</span>
          </div>
        </div>

        {transaction.transferGroupId && (
          <div className="p-3 rounded bg-blue-500/10 border border-blue-500/30 text-blue-700 dark:text-blue-300 text-xs font-mono">
            {t.transactions.transferBadge} ({transaction.transferGroupId}):{' '}
            {l(transaction.transferCounterpartyAccount)}.
          </div>
        )}

        <div>
          <div className="text-[11px] font-semibold text-slate-500 mb-1">
            {t.transactions.rawPayloadTitle}
          </div>
          <pre className="p-2.5 rounded bg-slate-950 text-emerald-400 font-mono text-[11px] overflow-x-auto">
            {transaction.rawSourceJson}
          </pre>
        </div>

        {linkedJournal && (
          <div>
            <div className="text-[11px] font-semibold text-slate-500 mb-1">
              Beancount Double-Entry Journal ({linkedJournal.id})
            </div>
            <pre className="p-2.5 rounded bg-slate-950 text-blue-300 font-mono text-[11px] overflow-x-auto">
              {linkedJournal.rawBeancount}
            </pre>
          </div>
        )}

        <div className="flex justify-end gap-2 pt-2">
          <button
            type="button"
            onClick={onNavigateAccounting}
            className="px-3 py-1.5 rounded bg-blue-600 text-white text-xs font-medium hover:bg-blue-500 flex items-center gap-1.5"
          >
            <BookOpen className="w-3.5 h-3.5" />
            <span>{t.accounting.title}</span>
          </button>
          <button
            type="button"
            onClick={onClose}
            className="px-3 py-1.5 rounded bg-slate-200 dark:bg-slate-800 text-slate-800 dark:text-slate-200 text-xs font-medium"
          >
            {t.transactions.closeModal}
          </button>
        </div>
      </div>
    </div>
  );
};

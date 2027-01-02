import React from 'react';
import { useNavigate } from 'react-router-dom';
import { usePreferences, useLedgerData } from '../../app/providers/OFinanceContext';
import { formatCurrency } from '../../utils/finance';
import { useI18n } from '../../i18n';
import {
  TRANSACTIONS_PAGE_SIZE,
  useTransactionsFilter,
} from './hooks/useTransactionsFilter';
import { TransactionsFilterBar } from './components/TransactionsFilterBar';
import { TransactionsTable } from './components/TransactionsTable';
import { TransactionDetailModal } from './components/TransactionDetailModal';

export const TransactionsPage: React.FC = () => {
  const { t } = useI18n();
  const { baseCurrency } = usePreferences();
  const { accounts, transactions, journalEntries } = useLedgerData();
  const navigate = useNavigate();

  const filter = useTransactionsFilter(transactions, journalEntries, baseCurrency);

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-display font-bold text-slate-900 dark:text-white">
            {t.transactions.title}
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            {t.transactions.subtitle}
          </p>
        </div>

        {/* Summary Metrics Strip (Confirmed Posted vs Pending/Unconfirmed) */}
        <div className="flex flex-wrap items-center gap-2.5 text-xs font-mono">
          <div className="px-2.5 py-1.5 rounded bg-white dark:bg-[#0F1420] border border-slate-200 dark:border-slate-800">
            <span className="text-slate-400 mr-1.5">
              {t.transactions.totalInflows} ({baseCurrency}):
            </span>
            <span className="text-emerald-600 dark:text-emerald-400 font-semibold tabular-nums">
              {formatCurrency(filter.cashFlowSummary.totalInflow, baseCurrency, { showSign: true })}
            </span>
          </div>
          <div className="px-2.5 py-1.5 rounded bg-white dark:bg-[#0F1420] border border-slate-200 dark:border-slate-800">
            <span className="text-slate-400 mr-1.5">
              {t.transactions.totalOutflows} ({baseCurrency}):
            </span>
            <span className="text-rose-600 dark:text-rose-400 font-semibold tabular-nums">
              {formatCurrency(-filter.cashFlowSummary.totalOutflow, baseCurrency)}
            </span>
          </div>
          {(filter.cashFlowSummary.pendingOutflow > 0 ||
            filter.cashFlowSummary.pendingInflow > 0) && (
            <div className="px-2.5 py-1.5 rounded bg-amber-500/10 border border-amber-500/30 text-amber-700 dark:text-amber-300 tabular-nums">
              <span>
                {t.common.pending}:{' '}
                {formatCurrency(-filter.cashFlowSummary.pendingOutflow, baseCurrency)}
              </span>
            </div>
          )}
          <div className="px-2.5 py-1.5 rounded bg-blue-500/10 border border-blue-500/30 text-blue-700 dark:text-blue-300 tabular-nums">
            <span>
              {t.transactions.transferVolume}:{' '}
              {formatCurrency(filter.cashFlowSummary.excludedTransferVolume, baseCurrency)} (
              {filter.cashFlowSummary.transferPairCount} {t.transactions.transferPairsCount})
            </span>
          </div>
        </div>
      </div>

      <TransactionsFilterBar
        accounts={accounts}
        searchQuery={filter.searchQuery}
        onSearchChange={filter.setSearchQuery}
        timeFilter={filter.timeFilter}
        onTimeFilterChange={filter.setTimeFilter}
        accountFilter={filter.accountFilter}
        onAccountChange={filter.setAccountFilter}
        currencyFilter={filter.currencyFilter}
        onCurrencyChange={filter.setCurrencyFilter}
        typeFilter={filter.typeFilter}
        onTypeChange={filter.setTypeFilter}
        directionFilter={filter.directionFilter}
        onDirectionChange={filter.setDirectionFilter}
        ledgerStatusFilter={filter.ledgerStatusFilter}
        onLedgerStatusChange={filter.setLedgerStatusFilter}
        onReset={filter.resetFilters}
      />

      <TransactionsTable
        paginatedTx={filter.paginatedTx}
        totalFiltered={filter.filteredTransactions.length}
        currentPage={filter.currentPage}
        totalPages={filter.totalPages}
        pageSize={TRANSACTIONS_PAGE_SIZE}
        onToggleSort={filter.toggleSort}
        onSelectTx={filter.setSelectedTx}
        onResetFilters={filter.resetFilters}
        onPageChange={filter.setCurrentPage}
      />

      {filter.selectedTx && (
        <TransactionDetailModal
          transaction={filter.selectedTx}
          linkedJournal={filter.linkedJournal}
          onClose={() => filter.setSelectedTx(null)}
          onNavigateAccounting={() => {
            filter.setSelectedTx(null);
            navigate('/accounting');
          }}
        />
      )}
    </div>
  );
};

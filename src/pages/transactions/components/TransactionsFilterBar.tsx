import React from 'react';
import { Search, RotateCcw } from 'lucide-react';
import { TransactionType } from '../../../types';
import { useI18n } from '../../../i18n';
import { TimeFilterInput } from '../../../components/TimeFilterInput';

const TX_TYPES: TransactionType[] = [
  'Deposit',
  'Withdrawal',
  'Buy',
  'Sell',
  'Dividend',
  'Interest',
  'Fee',
  'Transfer',
  'FX Conversion',
  'Refund',
  'Tax',
  'Other',
];

interface TransactionsFilterBarProps {
  searchQuery: string;
  onSearchChange: (value: string) => void;
  timeFilter: string;
  onTimeFilterChange: (value: string) => void;
  accountFilter: string;
  onAccountChange: (value: string) => void;
  currencyFilter: string;
  onCurrencyChange: (value: string) => void;
  typeFilter: string;
  onTypeChange: (value: string) => void;
  directionFilter: string;
  onDirectionChange: (value: string) => void;
  ledgerStatusFilter: string;
  onLedgerStatusChange: (value: string) => void;
  onReset: () => void;
}

export const TransactionsFilterBar: React.FC<TransactionsFilterBarProps> = ({
  searchQuery,
  onSearchChange,
  timeFilter,
  onTimeFilterChange,
  accountFilter,
  onAccountChange,
  currencyFilter,
  onCurrencyChange,
  typeFilter,
  onTypeChange,
  directionFilter,
  onDirectionChange,
  ledgerStatusFilter,
  onLedgerStatusChange,
  onReset,
}) => {
  const { t, l } = useI18n();

  return (
    <div className="p-3 rounded bg-white dark:bg-[#0F1420] border border-slate-200 dark:border-slate-800 space-y-2.5 text-xs">
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-2.5">
        <div className="relative lg:col-span-2">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-2.5" />
          <input
            type="text"
            aria-label="Search transactions"
            value={searchQuery}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder={t.transactions.searchPlaceholder}
            className="w-full pl-8 pr-3 py-1.5 rounded bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-white focus:outline-none focus:border-blue-500"
          />
        </div>

        <TimeFilterInput
          value={timeFilter}
          onChange={onTimeFilterChange}
          className="lg:col-span-2"
          ariaLabel="Filter transactions by time period"
        />

        <select
          aria-label="Filter by Account"
          value={accountFilter}
          onChange={(e) => onAccountChange(e.target.value)}
          className="px-2.5 py-1.5 rounded bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-800 dark:text-slate-200 self-start"
        >
          <option value="ALL">
            {t.transactions.filterAccount} {t.transactions.filterAll}
          </option>
          <option value="acc-ibkr">{l('Interactive Brokers')}</option>
          <option value="acc-schwab">{l('Charles Schwab')}</option>
          <option value="acc-firstrade">{l('Firstrade')}</option>
          <option value="acc-us-bank">{l('US Bank Checking')}</option>
          <option value="acc-uk-bank">{l('UK Bank (Simulated)')}</option>
          <option value="acc-eu-bank">{l('European Bank Depot')}</option>
          <option value="acc-cny-bank">{l('Bank of China (Hong Kong)')}</option>
        </select>

        <select
          aria-label="Filter by Currency"
          value={currencyFilter}
          onChange={(e) => onCurrencyChange(e.target.value)}
          className="px-2.5 py-1.5 rounded bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-800 dark:text-slate-200 font-mono self-start"
        >
          <option value="ALL">
            {t.transactions.filterCurrency} {t.transactions.filterAll}
          </option>
          <option value="USD">USD ($)</option>
          <option value="GBP">GBP (£)</option>
          <option value="EUR">EUR (€)</option>
          <option value="CNY">CNY (¥)</option>
        </select>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-2.5">
        <select
          aria-label="Filter by Transaction Type"
          value={typeFilter}
          onChange={(e) => onTypeChange(e.target.value)}
          className="px-2.5 py-1.5 rounded bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-800 dark:text-slate-200 lg:col-span-2"
        >
          <option value="ALL">
            {t.transactions.filterType} {t.transactions.filterAll}
          </option>
          {TX_TYPES.map((tType) => (
            <option key={tType} value={tType}>
              {l(tType)}
            </option>
          ))}
        </select>

        <select
          aria-label="Filter by Direction"
          value={directionFilter}
          onChange={(e) => onDirectionChange(e.target.value)}
          className="px-2.5 py-1.5 rounded bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-800 dark:text-slate-200 lg:col-span-2"
        >
          <option value="ALL">
            {t.transactions.filterDirection} {t.transactions.filterAll}
          </option>
          <option value="Inflow">{t.common.inflow} (+)</option>
          <option value="Outflow">{t.common.outflow} (-)</option>
          <option value="Internal Transfer">{t.transactions.transferBadge}</option>
        </select>

        <div className="flex gap-2 lg:col-span-2">
          <select
            aria-label="Filter by Ledger Status"
            value={ledgerStatusFilter}
            onChange={(e) => onLedgerStatusChange(e.target.value)}
            className="flex-1 px-2 py-1.5 rounded bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-800 dark:text-slate-200"
          >
            <option value="ALL">
              {t.transactions.filterLedger} {t.transactions.filterAll}
            </option>
            <option value="Posted">{t.common.posted}</option>
            <option value="Pending Approval">{t.common.pending}</option>
            <option value="Anomaly Flagged">Anomaly Flagged</option>
          </select>

          <button
            type="button"
            onClick={onReset}
            title={t.transactions.resetFilters}
            className="px-2.5 py-1.5 rounded bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300 flex items-center gap-1"
          >
            <RotateCcw className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
    </div>
  );
};

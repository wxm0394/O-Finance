import { useState, useMemo, useEffect } from 'react';
import { CurrencyCode, JournalEntry, TransactionRecord } from '../../../types';
import { calculateCashFlowTotals } from '../../../utils/finance';
import { matchesTimeFilter, parseTimeFilter } from '../../../utils/timeFilter';

export const TRANSACTIONS_PAGE_SIZE = 12;

export function useTransactionsFilter(
  transactions: TransactionRecord[],
  journalEntries: JournalEntry[],
  baseCurrency: CurrencyCode
) {
  const [searchQuery, setSearchQuery] = useState('');
  const [timeFilter, setTimeFilter] = useState('');
  const [accountFilter, setAccountFilter] = useState('ALL');
  const [currencyFilter, setCurrencyFilter] = useState('ALL');
  const [typeFilter, setTypeFilter] = useState('ALL');
  const [directionFilter, setDirectionFilter] = useState('ALL');
  const [ledgerStatusFilter, setLedgerStatusFilter] = useState('ALL');
  const [sortField, setSortField] = useState<'date' | 'amount'>('date');
  const [sortAsc, setSortAsc] = useState(false);
  const [currentPage, setCurrentPage] = useState(1);
  const [selectedTx, setSelectedTx] = useState<TransactionRecord | null>(null);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setSelectedTx(null);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const parsedTimeFilter = useMemo(() => parseTimeFilter(timeFilter), [timeFilter]);

  const resetFilters = () => {
    setSearchQuery('');
    setTimeFilter('');
    setAccountFilter('ALL');
    setCurrencyFilter('ALL');
    setTypeFilter('ALL');
    setDirectionFilter('ALL');
    setLedgerStatusFilter('ALL');
    setCurrentPage(1);
  };

  const toggleSort = (field: 'date' | 'amount') => {
    if (sortField === field) {
      setSortAsc((prev) => !prev);
    } else {
      setSortField(field);
      setSortAsc(false);
    }
  };

  const filteredTransactions = useMemo(() => {
    return transactions
      .filter((tx) => {
        if (!matchesTimeFilter(tx.date, parsedTimeFilter)) return false;
        if (accountFilter !== 'ALL' && tx.accountId !== accountFilter) return false;
        if (currencyFilter !== 'ALL' && tx.currency !== currencyFilter) return false;
        if (typeFilter !== 'ALL' && tx.type !== typeFilter) return false;
        if (directionFilter !== 'ALL' && tx.direction !== directionFilter) return false;
        if (ledgerStatusFilter !== 'ALL' && tx.ledgerStatus !== ledgerStatusFilter) return false;
        if (searchQuery.trim()) {
          const q = searchQuery.toLowerCase();
          const matchDesc = tx.description.toLowerCase().includes(q);
          const matchPayee = tx.payee.toLowerCase().includes(q);
          const matchSym = tx.symbol?.toLowerCase().includes(q);
          const matchCat = tx.category.toLowerCase().includes(q);
          if (!matchDesc && !matchPayee && !matchSym && !matchCat) return false;
        }
        return true;
      })
      .sort((a, b) => {
        if (sortField === 'date') {
          return sortAsc ? a.date.localeCompare(b.date) : b.date.localeCompare(a.date);
        }
        return sortAsc ? a.amount - b.amount : b.amount - a.amount;
      });
  }, [
    transactions,
    parsedTimeFilter,
    accountFilter,
    currencyFilter,
    typeFilter,
    directionFilter,
    ledgerStatusFilter,
    searchQuery,
    sortField,
    sortAsc,
  ]);

  const cashFlowSummary = useMemo(
    () => calculateCashFlowTotals(filteredTransactions, baseCurrency),
    [filteredTransactions, baseCurrency]
  );

  const totalPages = Math.max(1, Math.ceil(filteredTransactions.length / TRANSACTIONS_PAGE_SIZE));
  const paginatedTx = filteredTransactions.slice(
    (currentPage - 1) * TRANSACTIONS_PAGE_SIZE,
    currentPage * TRANSACTIONS_PAGE_SIZE
  );

  const linkedJournal = selectedTx?.journalEntryId
    ? journalEntries.find((j) => j.id === selectedTx.journalEntryId)
    : undefined;

  return {
    searchQuery,
    setSearchQuery: (v: string) => {
      setSearchQuery(v);
      setCurrentPage(1);
    },
    timeFilter,
    setTimeFilter: (v: string) => {
      setTimeFilter(v);
      setCurrentPage(1);
    },
    accountFilter,
    setAccountFilter: (v: string) => {
      setAccountFilter(v);
      setCurrentPage(1);
    },
    currencyFilter,
    setCurrencyFilter: (v: string) => {
      setCurrencyFilter(v);
      setCurrentPage(1);
    },
    typeFilter,
    setTypeFilter: (v: string) => {
      setTypeFilter(v);
      setCurrentPage(1);
    },
    directionFilter,
    setDirectionFilter: (v: string) => {
      setDirectionFilter(v);
      setCurrentPage(1);
    },
    ledgerStatusFilter,
    setLedgerStatusFilter: (v: string) => {
      setLedgerStatusFilter(v);
      setCurrentPage(1);
    },
    toggleSort,
    currentPage,
    setCurrentPage,
    totalPages,
    filteredTransactions,
    paginatedTx,
    cashFlowSummary,
    selectedTx,
    setSelectedTx,
    linkedJournal,
    resetFilters,
  };
}

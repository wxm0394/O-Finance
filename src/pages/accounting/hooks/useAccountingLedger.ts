import { useState, useEffect, useMemo, useCallback } from 'react';
import { CurrencyCode, JournalEntry } from '../../../types';
import { calculateTrialBalance } from '../../../utils/finance';
import { buildAccountHierarchyTree } from '../../../utils/accountTree';
import {
  JournalGroupInterval,
  groupJournalEntriesByInterval,
  matchesTimeFilter,
  parseTimeFilter,
} from '../../../utils/timeFilter';
import { LedgerService } from '../../../services';
import { AccountingView, CsvImportResult, CurrencyFilter } from '../types';

interface UseAccountingLedgerParams {
  journalEntries: JournalEntry[];
  baseCurrency: CurrencyCode;
  showToast: (message: string, type?: 'success' | 'info' | 'warning') => void;
}

export function useAccountingLedger({
  journalEntries,
  baseCurrency,
  showToast,
}: UseAccountingLedgerParams) {
  const [activeView, setActiveView] = useState<AccountingView>('ledger');
  const [expandedEntryId, setExpandedEntryId] = useState<string | null>('JE-2026-001');
  const [favaModalOpen, setFavaModalOpen] = useState(false);
  const [selectedCurrencyFilter, setSelectedCurrencyFilter] = useState<CurrencyFilter>('ALL');
  const [includeDraftsInTrialBalance, setIncludeDraftsInTrialBalance] = useState(false);
  const [timeFilter, setTimeFilter] = useState('');
  const [journalGroupInterval, setJournalGroupInterval] = useState<JournalGroupInterval>('none');
  const [csvImportResult, setCsvImportResult] = useState<CsvImportResult | null>(null);
  const [isImportingCsv, setIsImportingCsv] = useState(false);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setFavaModalOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const handleImportSampleCsv = useCallback(async () => {
    setIsImportingCsv(true);
    try {
      const today = new Date().toISOString().slice(0, 10);
      const sampleRows = [
        {
          date: today,
          payee: 'Interactive Brokers Deposit',
          narration: 'ACH Transfer to IBKR',
          amount: 5000.0,
          currency: 'USD',
          source_account: 'Assets:Banks:Checking',
          target_account: 'Assets:Investments:InteractiveBrokers',
          confidence: 0.95,
        },
        {
          date: today,
          payee: 'Amazon Web Services',
          narration: 'Cloud Server Monthly Bill',
          amount: 145.5,
          currency: 'USD',
          source_account: 'Assets:Banks:Checking',
          target_account: 'Expenses:Shopping',
          confidence: 0.7,
        },
      ];

      const res: any = await LedgerService.importCsvStatement(sampleRows);
      const total = res.total_rows ?? res.totalRows ?? sampleRows.length;
      const posted = res.posted_count ?? res.postedCount ?? res.directly_posted ?? 1;
      const queued = res.queued_for_approval_count ?? res.queuedForApprovalCount ?? res.pending_approval ?? 1;

      setCsvImportResult({
        totalRows: total,
        postedCount: posted,
        queuedCount: queued,
      });
      showToast(
        `CSV Import Completed: ${posted} posted directly, ${queued} queued for approval`,
        'success'
      );
    } catch (err: any) {
      showToast(`CSV Import Failed: ${err.message}`, 'warning');
    } finally {
      setIsImportingCsv(false);
    }
  }, [showToast]);

  const parsedTimeFilter = useMemo(() => parseTimeFilter(timeFilter), [timeFilter]);

  const filteredJournalEntries = useMemo(
    () => journalEntries.filter((je) => matchesTimeFilter(je.date, parsedTimeFilter)),
    [journalEntries, parsedTimeFilter]
  );

  const groupedJournalEntries = useMemo(
    () => groupJournalEntriesByInterval(filteredJournalEntries, journalGroupInterval),
    [filteredJournalEntries, journalGroupInterval]
  );

  const pendingDrafts = useMemo(
    () => journalEntries.filter((j) => j.status === 'Pending Approval'),
    [journalEntries]
  );

  const trialBalanceResult = useMemo(() => {
    return calculateTrialBalance(journalEntries, {
      includePendingDrafts: includeDraftsInTrialBalance,
      baseCurrency,
    });
  }, [journalEntries, includeDraftsInTrialBalance, baseCurrency]);

  const accountTree = useMemo(
    () => buildAccountHierarchyTree(trialBalanceResult.accounts, baseCurrency),
    [trialBalanceResult.accounts, baseCurrency]
  );

  const filteredAccountRows = useMemo(() => {
    if (selectedCurrencyFilter === 'ALL') {
      return trialBalanceResult.accounts;
    }
    return trialBalanceResult.accounts.filter((r) => r.currency === selectedCurrencyFilter);
  }, [trialBalanceResult.accounts, selectedCurrencyFilter]);

  const activeCurrencySummary = useMemo(() => {
    if (selectedCurrencyFilter === 'ALL') return null;
    return trialBalanceResult.currencySummaries.find((s) => s.currency === selectedCurrencyFilter) || null;
  }, [trialBalanceResult.currencySummaries, selectedCurrencyFilter]);

  const currentViewDebits = useMemo(
    () => filteredAccountRows.reduce((acc, r) => acc + r.debit, 0),
    [filteredAccountRows]
  );

  const currentViewCredits = useMemo(
    () => filteredAccountRows.reduce((acc, r) => acc + r.credit, 0),
    [filteredAccountRows]
  );

  return {
    activeView,
    setActiveView,
    expandedEntryId,
    setExpandedEntryId,
    favaModalOpen,
    setFavaModalOpen,
    selectedCurrencyFilter,
    setSelectedCurrencyFilter,
    includeDraftsInTrialBalance,
    setIncludeDraftsInTrialBalance,
    timeFilter,
    setTimeFilter,
    journalGroupInterval,
    setJournalGroupInterval,
    filteredJournalEntries,
    groupedJournalEntries,
    accountTree,
    csvImportResult,
    setCsvImportResult,
    isImportingCsv,
    handleImportSampleCsv,
    pendingDrafts,
    trialBalanceResult,
    filteredAccountRows,
    activeCurrencySummary,
    currentViewDebits,
    currentViewCredits,
  };
}

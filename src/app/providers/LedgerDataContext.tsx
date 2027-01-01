import React, {
  createContext,
  useContext,
  useState,
  useEffect,
  useCallback,
  useMemo,
  useRef,
} from 'react';
import { INITIAL_ACCOUNTS, INITIAL_CONNECTORS } from '../../mocks/accounts';
import { INITIAL_HOLDINGS } from '../../mocks/portfolio';
import { INITIAL_TRANSACTIONS, INITIAL_JOURNAL_ENTRIES } from '../../mocks/transactions';
import { NET_WORTH_HISTORY_12M, CASH_FLOW_12M } from '../../mocks/reports';
import { calculateWealthSummary } from '../../utils/finance';
import type {
  FinancialAccount,
  ConnectorConfig,
  PortfolioHolding,
  TransactionRecord,
  JournalEntry,
} from '../../types';
import type { FailedSyncItem, LedgerDataContextValue, SyncHistoryItem } from './types';
import { usePreferences } from './PreferencesContext';
import { useGovernance } from './GovernanceContext';

const INITIAL_SYNC_HISTORY: SyncHistoryItem[] = [
  {
    id: 'SH-104',
    timestamp: '2026-11-02 14:20:00 UTC',
    institution: 'US Bank (Plaid Mock)',
    recordsProcessed: 14,
    durationMs: 320,
    status: 'Simulated Success',
    note: 'Simulated Sync — No Real Financial Institution Connected',
  },
  {
    id: 'SH-103',
    timestamp: '2026-11-02 14:15:00 UTC',
    institution: 'Interactive Brokers (Flex Mock)',
    recordsProcessed: 28,
    durationMs: 490,
    status: 'Simulated Success',
    note: 'Simulated Sync — No Real Financial Institution Connected',
  },
  {
    id: 'SH-102',
    timestamp: '2026-11-02 14:10:00 UTC',
    institution: 'Charles Schwab (Trader Mock)',
    recordsProcessed: 19,
    durationMs: 410,
    status: 'Simulated Success',
    note: 'Simulated Sync — No Real Financial Institution Connected',
  },
  {
    id: 'SH-101',
    timestamp: '2026-11-01 18:00:00 UTC',
    institution: 'EEA Bank (PSD2 Mock)',
    recordsProcessed: 0,
    durationMs: 850,
    status: 'Simulated Warning',
    note: 'PSD2 90-day read-only consent expired in Demo Simulation',
  },
];

const INITIAL_FAILED_SYNC_QUEUE: FailedSyncItem[] = [
  {
    id: 'FSQ-1',
    institution: 'European Bank (Frankfurt Euro Treasury)',
    error: 'Simulated PSD2 AIS 90-day consent renewal required (DEMO ONLY)',
    timestamp: '2026-11-02 06:00:00 UTC',
  },
];

const CONNECTOR_CYCLE_ORDER: ConnectorConfig['connectionStatus'][] = [
  'Simulated Connected',
  'Not Connected / Demo Only',
  'Authorization Required (Sim)',
  'Sync Failed (Sim)',
  'Stale Data (24h+)',
];

const LedgerDataContext = createContext<LedgerDataContextValue | undefined>(undefined);

export const LedgerDataProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { baseCurrency, showToast } = usePreferences();
  const { appendAuditLog, registerDecisionEffect } = useGovernance();

  const [accounts, setAccounts] = useState<FinancialAccount[]>(INITIAL_ACCOUNTS);
  const [connectors, setConnectors] = useState<ConnectorConfig[]>(INITIAL_CONNECTORS);
  const [holdings] = useState<PortfolioHolding[]>(INITIAL_HOLDINGS);
  const [transactions, setTransactions] = useState<TransactionRecord[]>(INITIAL_TRANSACTIONS);
  const [journalEntries, setJournalEntries] = useState<JournalEntry[]>(INITIAL_JOURNAL_ENTRIES);

  const [isSyncing, setIsSyncing] = useState(false);
  const [lastGlobalSync, setLastGlobalSync] = useState('2026-11-02 14:20:00 UTC');
  const [syncHistory, setSyncHistory] = useState<SyncHistoryItem[]>(INITIAL_SYNC_HISTORY);
  const [failedSyncQueue, setFailedSyncQueue] = useState<FailedSyncItem[]>(INITIAL_FAILED_SYNC_QUEUE);

  useEffect(() => {
    return registerDecisionEffect((task, decision) => {
      if (task.id === 'APR-2026-001') {
        setTransactions((prev) =>
          prev.map((tx) =>
            tx.id === 'TX-2026-008'
              ? { ...tx, ledgerStatus: decision === 'Approved' ? 'Posted' : 'Unposted', status: 'Settled' }
              : tx
          )
        );
        setJournalEntries((prev) =>
          prev.map((je) =>
            je.id === 'JE-2026-007'
              ? {
                  ...je,
                  status: decision === 'Approved' ? 'Posted' : 'Rejected',
                  flag: decision === 'Approved' ? '*' : '!',
                }
              : je
          )
        );
      } else if (task.id === 'APR-2026-002') {
        setTransactions((prev) =>
          prev.map((tx) =>
            tx.id === 'TX-2026-020'
              ? { ...tx, ledgerStatus: decision === 'Approved' ? 'Posted' : 'Unposted' }
              : tx
          )
        );
        setJournalEntries((prev) =>
          prev.map((je) =>
            je.id === 'JE-2026-009'
              ? {
                  ...je,
                  status: decision === 'Approved' ? 'Posted' : 'Rejected',
                  flag: decision === 'Approved' ? '*' : '!',
                }
              : je
          )
        );
      }
    });
  }, [registerDecisionEffect]);

  const wealthSummary = useMemo(
    () => calculateWealthSummary(accounts, holdings, baseCurrency),
    [accounts, holdings, baseCurrency]
  );

  const isSyncingRef = useRef(isSyncing);
  isSyncingRef.current = isSyncing;

  const triggerSimulatedSync = useCallback(
    (institutionName?: string) => {
      if (isSyncingRef.current) return;
      setIsSyncing(true);
      const targetLabel = institutionName || 'All Connected Demo Accounts';
      showToast(
        `Simulated Sync started for ${targetLabel} — No Real Financial Institution Connected`,
        'info'
      );

      setTimeout(() => {
        const nowStr = '2026-11-02 ' + new Date().toTimeString().slice(0, 8) + ' UTC';
        setLastGlobalSync(nowStr);
        setAccounts((prev) =>
          prev.map((acc) => {
            if (!institutionName || acc.institution.includes(institutionName)) {
              return {
                ...acc,
                lastSync: nowStr,
                connectionStatus: 'Connected (Simulated)',
                dataFreshness: 'Simulated Live',
              };
            }
            return acc;
          })
        );
        setSyncHistory((prev) => [
          {
            id: `SH-${105 + prev.length}`,
            timestamp: nowStr,
            institution: targetLabel,
            recordsProcessed: 18,
            durationMs: 340,
            status: 'Simulated Success',
            note: 'Simulated Sync — No Real Financial Institution Connected',
          },
          ...prev,
        ]);
        appendAuditLog({
          category: 'Account Sync',
          actor: 'SyncService (Mock Adapter)',
          action: `Triggered simulated sync for ${targetLabel}`,
          target: targetLabel,
          severity: 'Info',
          details: 'Simulated Sync — No Real Financial Institution Connected.',
        });
        setIsSyncing(false);
        showToast(`Simulated Sync complete (${targetLabel}) · DEMO DATA ONLY`, 'success');
      }, 650);
    },
    [appendAuditLog, showToast]
  );

  const failedQueueRef = useRef(failedSyncQueue);
  failedQueueRef.current = failedSyncQueue;

  const retryFailedSync = useCallback(
    (id: string) => {
      const item = failedQueueRef.current.find((f) => f.id === id);
      if (!item) return;
      setFailedSyncQueue((prev) => prev.filter((f) => f.id !== id));
      triggerSimulatedSync(item.institution);
    },
    [triggerSimulatedSync]
  );

  const toggleConnectorState = useCallback(
    (connectorId: string) => {
      setConnectors((prev) =>
        prev.map((c) => {
          if (c.id !== connectorId) return c;
          const idx = CONNECTOR_CYCLE_ORDER.indexOf(c.connectionStatus);
          const nextStatus = CONNECTOR_CYCLE_ORDER[(idx + 1) % CONNECTOR_CYCLE_ORDER.length];
          appendAuditLog({
            category: 'Account Sync',
            actor: 'Local Workstation Operator',
            action: `Changed connector status to "${nextStatus}"`,
            target: `${c.institution} (${c.plannedConnector})`,
            severity: 'Info',
            details: 'DEMO Mode simulated authorization/status cycle. Zero real credentials transmitted.',
          });
          showToast(
            `${c.institution}: ${nextStatus} (DEMO SIMULATION ONLY)`,
            nextStatus === 'Simulated Connected' ? 'success' : 'info'
          );
          return {
            ...c,
            connectionStatus: nextStatus,
            lastSyncTime:
              nextStatus === 'Simulated Connected'
                ? '2026-11-02 ' + new Date().toTimeString().slice(0, 8) + ' UTC (Simulated)'
                : c.lastSyncTime,
          };
        })
      );
    },
    [appendAuditLog, showToast]
  );

  const journalEntriesRef = useRef(journalEntries);
  journalEntriesRef.current = journalEntries;

  const approveJournalDraft = useCallback(
    (entryId: string) => {
      const entry = journalEntriesRef.current.find((j) => j.id === entryId);
      if (!entry) return;
      setJournalEntries((prev) =>
        prev.map((j) => (j.id === entryId ? { ...j, status: 'Posted', flag: '*' } : j))
      );
      if (entry.transactionId) {
        setTransactions((prev) =>
          prev.map((tx) =>
            tx.id === entry.transactionId ? { ...tx, ledgerStatus: 'Posted', status: 'Settled' } : tx
          )
        );
      }
      appendAuditLog({
        category: 'Ledger Change',
        actor: 'Local Workstation Operator',
        action: `Approved & posted Beancount draft ${entryId}`,
        target: entryId,
        severity: 'Info',
        details: 'Simulated posting in memory; no external disk file modified.',
      });
      showToast(`Beancount entry ${entryId} approved & posted (Simulated)`, 'success');
    },
    [appendAuditLog, showToast]
  );

  const rejectJournalDraft = useCallback(
    (entryId: string) => {
      setJournalEntries((prev) =>
        prev.map((j) => (j.id === entryId ? { ...j, status: 'Rejected' } : j))
      );
      appendAuditLog({
        category: 'Ledger Change',
        actor: 'Local Workstation Operator',
        action: `Rejected Beancount draft ${entryId}`,
        target: entryId,
        severity: 'Warning',
        details: 'Draft rejected in Demo State.',
      });
      showToast(`Beancount entry ${entryId} rejected (Simulated)`, 'warning');
    },
    [appendAuditLog, showToast]
  );

  const value = useMemo<LedgerDataContextValue>(
    () => ({
      accounts,
      connectors,
      holdings,
      transactions,
      journalEntries,
      wealthSummary,
      netWorthHistory: NET_WORTH_HISTORY_12M,
      cashFlowHistory: CASH_FLOW_12M,
      isSyncing,
      lastGlobalSync,
      syncHistory,
      failedSyncQueue,
      triggerSimulatedSync,
      retryFailedSync,
      toggleConnectorState,
      approveJournalDraft,
      rejectJournalDraft,
    }),
    [
      accounts,
      connectors,
      holdings,
      transactions,
      journalEntries,
      wealthSummary,
      isSyncing,
      lastGlobalSync,
      syncHistory,
      failedSyncQueue,
      triggerSimulatedSync,
      retryFailedSync,
      toggleConnectorState,
      approveJournalDraft,
      rejectJournalDraft,
    ]
  );

  return <LedgerDataContext.Provider value={value}>{children}</LedgerDataContext.Provider>;
};

export function useLedgerData(): LedgerDataContextValue {
  const ctx = useContext(LedgerDataContext);
  if (!ctx) throw new Error('useLedgerData must be used within a LedgerDataProvider');
  return ctx;
}

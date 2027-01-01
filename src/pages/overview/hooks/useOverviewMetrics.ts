import { useMemo, useState } from 'react';
import {
  useAssistant,
  useGovernance,
  useLedgerData,
  usePreferences,
} from '../../../app/providers/OFinanceContext';
import { AssistantTaskLog, TimeRange, TransactionRecord } from '../../../types';
import { convertCurrency } from '../../../utils/finance';

export const OVERVIEW_TIME_RANGES: TimeRange[] = ['1W', '1M', '3M', '6M', '1Y', 'ALL'];

export interface SelectedOverviewActivity {
  type: 'transaction' | 'assistant';
  tx?: TransactionRecord;
  log?: AssistantTaskLog;
}

export interface ScaledHistoryPoint {
  date: string;
  label: string;
  netWorthUSD: number;
  cashUSD: number;
  investmentsUSD: number;
  portfolioReturnPct: number;
  benchmarkReturnPct: number;
  netWorth: number;
  cash: number;
  investments: number;
}

export interface ScaledCashFlowPoint {
  month: string;
  Inflow: number;
  Outflow: number;
  NetSavings: number;
}

export interface AllocationSlice {
  name: string;
  value: number;
  pct: string;
}

export interface AccountHealthCounts {
  demoConnectedCount: number;
  notConnectedCount: number;
  pendingReviewTxCount: number;
  anomalyCount: number;
  pendingApprovalsCount: number;
}

export function useOverviewMetrics() {
  const { baseCurrency, settings } = usePreferences();
  const {
    wealthSummary,
    accounts,
    holdings,
    transactions,
    netWorthHistory,
    cashFlowHistory,
    lastGlobalSync,
    failedSyncQueue,
    isSyncing,
    triggerSimulatedSync,
  } = useLedgerData();
  const { approvalTasks } = useGovernance();
  const { assistantTaskLogs } = useAssistant();

  const [selectedRange, setSelectedRange] = useState<TimeRange>('1Y');
  const [selectedActivity, setSelectedActivity] = useState<SelectedOverviewActivity | null>(null);

  const tooltipStyle = useMemo(
    () =>
      settings.theme === 'dark'
        ? { backgroundColor: '#0F172A', borderColor: '#334155', fontSize: '12px', color: '#F8FAFC', borderRadius: '6px' }
        : {
            backgroundColor: '#FFFFFF',
            borderColor: '#CBD5E1',
            fontSize: '12px',
            color: '#0F172A',
            borderRadius: '6px',
            boxShadow: '0 4px 12px rgba(15,23,42,0.08)',
          },
    [settings.theme]
  );

  const filteredHistory = useMemo<ScaledHistoryPoint[]>(() => {
    const rateFactor = convertCurrency(1, 'USD', baseCurrency);
    const scaled = netWorthHistory.map((pt) => ({
      ...pt,
      netWorth: Math.round(pt.netWorthUSD * rateFactor),
      cash: Math.round(pt.cashUSD * rateFactor),
      investments: Math.round(pt.investmentsUSD * rateFactor),
    }));

    switch (selectedRange) {
      case '1W':
        if (scaled.length < 2) return scaled;
        return [
          { ...scaled[scaled.length - 2], label: 'Oct 27' },
          { ...scaled[scaled.length - 2], label: 'Oct 29', netWorth: Math.round(scaled[scaled.length - 2].netWorth * 1.001) },
          { ...scaled[scaled.length - 1], label: 'Oct 31', netWorth: Math.round(scaled[scaled.length - 1].netWorth * 0.999) },
          { ...scaled[scaled.length - 1], label: 'Nov 02' },
        ];
      case '1M':
        return scaled.slice(-2);
      case '3M':
        return scaled.slice(-3);
      case '6M':
        return scaled.slice(-6);
      case '1Y':
      case 'ALL':
      default:
        return scaled;
    }
  }, [netWorthHistory, selectedRange, baseCurrency]);

  const scaledCashFlow = useMemo<ScaledCashFlowPoint[]>(() => {
    const rateFactor = convertCurrency(1, 'USD', baseCurrency);
    const sliceCount = selectedRange === '3M' ? 3 : selectedRange === '6M' ? 6 : 12;
    return cashFlowHistory.slice(-sliceCount).map((cf) => ({
      month: cf.month,
      Inflow: Math.round(cf.inflowUSD * rateFactor),
      Outflow: Math.round(cf.outflowUSD * rateFactor),
      NetSavings: Math.round(cf.netSavingsUSD * rateFactor),
    }));
  }, [cashFlowHistory, selectedRange, baseCurrency]);

  const allocationData = useMemo<AllocationSlice[]>(() => {
    const map: Record<string, number> = {
      'Cash Reserves': wealthSummary.totalCash,
    };
    for (const h of holdings) {
      const val = convertCurrency(h.marketValue, h.currency, baseCurrency);
      map[h.assetType] = (map[h.assetType] || 0) + val;
    }
    const total = Object.values(map).reduce((a, b) => a + b, 0) || 1;
    return Object.entries(map)
      .map(([name, value]) => ({
        name,
        value: Math.round(value),
        pct: ((value / total) * 100).toFixed(1),
      }))
      .sort((a, b) => b.value - a.value);
  }, [holdings, wealthSummary.totalCash, baseCurrency]);

  const accountHealthCounts = useMemo<AccountHealthCounts>(() => {
    let demoConnected = 0;
    let notConnected = 0;
    for (const a of accounts) {
      if (a.connectionStatus === 'Not Connected') notConnected++;
      else demoConnected++;
    }
    let pendingReviewTx = 0;
    let anomalyTx = 0;
    for (const tx of transactions) {
      if (tx.ledgerStatus === 'Pending Approval') pendingReviewTx++;
      if (tx.ledgerStatus === 'Anomaly Flagged') anomalyTx++;
    }
    let pendingApprovals = 0;
    let highRiskApprovals = 0;
    for (const task of approvalTasks) {
      if (task.status === 'Pending') {
        pendingApprovals++;
        if (task.riskLevel === 'High' || task.riskLevel === 'Critical') highRiskApprovals++;
      }
    }
    return {
      demoConnectedCount: demoConnected,
      notConnectedCount: notConnected,
      pendingReviewTxCount: pendingReviewTx,
      anomalyCount: anomalyTx + highRiskApprovals,
      pendingApprovalsCount: pendingApprovals,
    };
  }, [accounts, transactions, approvalTasks]);

  return {
    baseCurrency,
    wealthSummary,
    accounts,
    transactions,
    assistantTaskLogs,
    lastGlobalSync,
    failedSyncQueue,
    isSyncing,
    triggerSimulatedSync,
    selectedRange,
    setSelectedRange,
    selectedActivity,
    setSelectedActivity,
    tooltipStyle,
    filteredHistory,
    scaledCashFlow,
    allocationData,
    accountHealthCounts,
  };
}

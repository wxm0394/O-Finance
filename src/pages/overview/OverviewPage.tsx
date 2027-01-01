import React from 'react';
import { useNavigate } from 'react-router-dom';
import { useI18n } from '../../i18n';
import { ApiClient } from '../../services/api/client';
import { AccountSyncHealthCard } from './components/AccountSyncHealthCard';
import { ActivityInspectionModal } from './components/ActivityInspectionModal';
import { CashFlowPerformanceRow } from './components/CashFlowPerformanceRow';
import { NetWorthAllocationRow } from './components/NetWorthAllocationRow';
import { RecentActivityCard } from './components/RecentActivityCard';
import { WealthSummaryStrip } from './components/WealthSummaryStrip';
import { OVERVIEW_TIME_RANGES, useOverviewMetrics } from './hooks/useOverviewMetrics';

export const OverviewPage: React.FC = () => {
  const { t, locale } = useI18n();
  const navigate = useNavigate();
  const {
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
  } = useOverviewMetrics();

  return (
    <div className="space-y-6">
      {/* Section Header & Controls */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-display font-bold text-slate-900 dark:text-white">
            {t.overview.title}
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            {t.overview.subtitle}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          {/* Time Range Selector */}
          <div className="flex items-center bg-white dark:bg-[#0F1420] border border-slate-200 dark:border-slate-800 rounded p-0.5">
            {OVERVIEW_TIME_RANGES.map((range) => (
              <button
                key={range}
                type="button"
                onClick={() => setSelectedRange(range)}
                className={`px-2.5 py-1 text-xs font-mono font-medium rounded transition-colors ${
                  selectedRange === range
                    ? 'bg-slate-900 text-white dark:bg-blue-600 dark:text-white'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                {range}
              </button>
            ))}
          </div>

          {/* Honest Runtime Telemetry */}
          <div className="hidden sm:flex items-center gap-2 text-xs font-mono text-slate-500 dark:text-slate-400 px-2.5 py-1 rounded bg-white dark:bg-[#0F1420] border border-slate-200 dark:border-slate-800">
            <span>
              {ApiClient.isDemoMode
                ? t.overview.backendLabel
                : locale === 'zh'
                ? '后端: 本地 FastAPI'
                : 'Backend: Local FastAPI'}
            </span>
            <span aria-hidden="true">·</span>
            <span>
              {ApiClient.isDemoMode
                ? t.overview.agentRuntimeLabel
                : locale === 'zh'
                ? 'Agent: Pydantic AI'
                : 'Agent: Pydantic AI'}
            </span>
          </div>
        </div>
      </div>

      {/* 5.1 Top Wealth Summary Strip & FX Rates */}
      <WealthSummaryStrip wealthSummary={wealthSummary} baseCurrency={baseCurrency} />

      {/* 5.2 Charts Grid (5 Charts) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <NetWorthAllocationRow
          selectedRange={selectedRange}
          baseCurrency={baseCurrency}
          totalNetWorth={wealthSummary.totalNetWorth}
          filteredHistory={filteredHistory}
          allocationData={allocationData}
          tooltipStyle={tooltipStyle}
        />
        <CashFlowPerformanceRow
          baseCurrency={baseCurrency}
          scaledCashFlow={scaledCashFlow}
          filteredHistory={filteredHistory}
          currencyExposure={wealthSummary.currencyExposure}
          tooltipStyle={tooltipStyle}
        />
      </div>

      {/* 5.3 Account Health Status + 5.4 Recent Activity */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <AccountSyncHealthCard
          totalAccounts={accounts.length}
          failedSyncCount={failedSyncQueue.length}
          lastGlobalSync={lastGlobalSync}
          isSyncing={isSyncing}
          counts={accountHealthCounts}
          onSync={() => triggerSimulatedSync()}
          onNavigate={navigate}
        />
        <RecentActivityCard
          transactions={transactions}
          assistantTaskLogs={assistantTaskLogs}
          onSelectActivity={setSelectedActivity}
          onViewAllTransactions={() => navigate('/transactions')}
        />
      </div>

      {/* Activity Inspection Modal */}
      <ActivityInspectionModal
        activity={selectedActivity}
        onClose={() => setSelectedActivity(null)}
        onNavigate={navigate}
      />
    </div>
  );
};

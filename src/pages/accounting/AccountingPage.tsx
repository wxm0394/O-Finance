import React from 'react';
import {
  BookOpen,
  CheckCircle2,
  ExternalLink,
  Terminal,
  Scale,
  FileSpreadsheet,
  Upload,
} from 'lucide-react';
import { usePreferences, useLedgerData } from '../../app/providers/OFinanceContext';
import { useI18n } from '../../i18n';
import { useAccountingLedger } from './hooks/useAccountingLedger';
import { AccountingMetricsStrip } from './components/AccountingMetricsStrip';
import { BookkeepingPipelinePanel } from './components/BookkeepingPipelinePanel';
import { LedgerHierarchyView } from './components/LedgerHierarchyView';
import { FinancialStatementsView } from './components/FinancialStatementsView';
import { ReconciliationView } from './components/ReconciliationView';
import { FavaIntegrationModal } from './components/FavaIntegrationModal';
import { AccountingView } from './types';

export const AccountingPage: React.FC = () => {
  const { t } = useI18n();
  const { baseCurrency, settings, showToast } = usePreferences();
  const { accounts, journalEntries, wealthSummary, approveJournalDraft, rejectJournalDraft } = useLedgerData();

  const ledger = useAccountingLedger({ journalEntries, baseCurrency, showToast });

  const viewTabs: { id: AccountingView; label: string; icon: typeof BookOpen }[] = [
    { id: 'ledger', label: '1. Account Hierarchy & Journal Entries', icon: BookOpen },
    { id: 'statements', label: '2. Trial Balance, Balance Sheet & Income Statement', icon: FileSpreadsheet },
    { id: 'reconciliation', label: `3. Reconciliation Status & Drafts (${ledger.pendingDrafts.length} Pending)`, icon: Scale },
  ];

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-display font-bold text-slate-900 dark:text-white">
            {t.accounting.title}
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            {t.accounting.subtitle}
          </p>
        </div>

        {/* Fava Integration Bar */}
        <div className="flex flex-wrap items-center gap-3">
          <div className="px-3 py-1.5 rounded bg-white dark:bg-[#0F1420] border border-slate-200 dark:border-slate-800 text-xs font-mono flex items-center gap-2">
            <Terminal className="w-3.5 h-3.5 text-slate-400" />
            <span className="text-slate-500">Ledger:</span>
            <span className="text-slate-800 dark:text-slate-200">{settings.beancountFilePath}</span>
            <span className="text-amber-600 dark:text-amber-400">(Placeholder Integration)</span>
          </div>

          <button
            type="button"
            disabled={ledger.isImportingCsv}
            onClick={ledger.handleImportSampleCsv}
            className="px-3 py-1.5 rounded bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-white text-xs font-medium flex items-center gap-1.5"
          >
            <Upload className="w-3.5 h-3.5" />
            <span>{ledger.isImportingCsv ? 'Importing...' : 'Batch Import CSV Statement'}</span>
          </button>

          <button
            type="button"
            onClick={() => ledger.setFavaModalOpen(true)}
            className="px-3 py-1.5 rounded bg-blue-600 hover:bg-blue-500 text-white text-xs font-medium flex items-center gap-1.5"
          >
            <span>Open Fava ({settings.favaUrl})</span>
            <ExternalLink className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {ledger.csvImportResult && (
        <div className="p-3 rounded bg-blue-500/10 border border-blue-500/30 text-xs font-mono flex items-center justify-between text-blue-800 dark:text-blue-300">
          <div className="flex items-center gap-3">
            <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0" />
            <span>
              <strong>CSV Import Batch Result:</strong> Total {ledger.csvImportResult.totalRows} entries processed. {ledger.csvImportResult.postedCount} posted directly to Beancount, {ledger.csvImportResult.queuedCount} queued to Approval Inbox.
            </span>
          </div>
          <button
            type="button"
            onClick={() => ledger.setCsvImportResult(null)}
            className="text-slate-400 hover:text-slate-200"
          >
            ✕
          </button>
        </div>
      )}

      <AccountingMetricsStrip baseCurrency={baseCurrency} wealthSummary={wealthSummary} />

      {/* Sub-Navigation Tabs */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 dark:border-slate-800 pb-2">
        <div className="flex items-center gap-2 text-xs font-mono">
          {viewTabs.map((tab) => {
            const Icon = tab.icon;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => ledger.setActiveView(tab.id)}
                className={`px-3 py-1.5 rounded flex items-center gap-1.5 transition-colors ${
                  ledger.activeView === tab.id
                    ? 'bg-slate-900 text-white dark:bg-blue-600'
                    : 'bg-white dark:bg-[#0F1420] border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>
        <span className="text-[11px] font-mono text-slate-500">
          Beancount Double-Entry Conservation: Sum(Postings) == 0.00
        </span>
      </div>

      <BookkeepingPipelinePanel
        pendingDrafts={ledger.pendingDrafts}
        onApproveDraft={approveJournalDraft}
        onRejectDraft={rejectJournalDraft}
      />

      {ledger.activeView === 'ledger' && (
        <LedgerHierarchyView
          journalEntries={ledger.filteredJournalEntries}
          groupedEntries={ledger.groupedJournalEntries}
          timeFilter={ledger.timeFilter}
          onTimeFilterChange={ledger.setTimeFilter}
          groupInterval={ledger.journalGroupInterval}
          onGroupIntervalChange={ledger.setJournalGroupInterval}
          expandedEntryId={ledger.expandedEntryId}
          onToggleExpand={(entryId) =>
            ledger.setExpandedEntryId(ledger.expandedEntryId === entryId ? null : entryId)
          }
          onRunBeanCheck={() =>
            showToast(
              `Simulated bean-check: All ${ledger.filteredJournalEntries.length} journal entries balance to 0.00.`,
              'success'
            )
          }
        />
      )}

      {ledger.activeView === 'statements' && (
        <FinancialStatementsView
          baseCurrency={baseCurrency}
          trialBalanceResult={ledger.trialBalanceResult}
          filteredAccountRows={ledger.filteredAccountRows}
          activeCurrencySummary={ledger.activeCurrencySummary}
          selectedCurrencyFilter={ledger.selectedCurrencyFilter}
          onSelectCurrencyFilter={ledger.setSelectedCurrencyFilter}
          includeDraftsInTrialBalance={ledger.includeDraftsInTrialBalance}
          onToggleIncludeDrafts={ledger.setIncludeDraftsInTrialBalance}
          currentViewDebits={ledger.currentViewDebits}
          currentViewCredits={ledger.currentViewCredits}
        />
      )}

      {ledger.activeView === 'reconciliation' && <ReconciliationView accounts={accounts} />}

      {ledger.favaModalOpen && (
        <FavaIntegrationModal
          favaUrl={settings.favaUrl}
          beancountFilePath={settings.beancountFilePath}
          onClose={() => ledger.setFavaModalOpen(false)}
        />
      )}
    </div>
  );
};

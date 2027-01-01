import React, { useState, useMemo } from 'react';
import { RefreshCw } from 'lucide-react';
import { usePreferences, useLedgerData, useGovernance } from '../../app/providers/OFinanceContext';
import { useI18n } from '../../i18n';
import { ConnectorConfig } from '../../types';
import { useBrokerageGateway } from './hooks/useBrokerageGateway';
import { ActiveAccountsTable } from './components/ActiveAccountsTable';
import { BrokerageGatewayConsole } from './components/BrokerageGatewayConsole';
import { SyncManagementSection } from './components/SyncManagementSection';
import { ConnectorAuthModal } from './components/ConnectorAuthModal';

const REGION_FILTERS = ['ALL', 'US', 'UK', 'EEA', 'Global'] as const;

export const AccountsPage: React.FC = () => {
  const { t } = useI18n();
  const { baseCurrency, settings, updateSettings, showToast } = usePreferences();
  const {
    accounts,
    isSyncing,
    lastGlobalSync,
    syncHistory,
    failedSyncQueue,
    triggerSimulatedSync,
    retryFailedSync,
    toggleConnectorState,
  } = useLedgerData();
  const { approvalTasks } = useGovernance();

  const [authModalConnector, setAuthModalConnector] = useState<ConnectorConfig | null>(null);
  const [regionFilter, setRegionFilter] = useState<string>('ALL');

  const filteredAccounts = useMemo(
    () => accounts.filter((a) => regionFilter === 'ALL' || a.region === regionFilter),
    [accounts, regionFilter]
  );

  const {
    brokerageStatus,
    stagingOrder,
    setStagingOrder,
    isStagingOrder,
    gatewayBusyAction,
    stagingError,
    approvedBrokerageTasks,
    handleGatewayControl,
    handleSchwabAuthUrl,
    handleStageOrder,
    handleExecuteApprovedOrder,
  } = useBrokerageGateway({ approvalTasks, showToast });

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-display font-bold text-slate-900 dark:text-white">
            {t.accounts.title}
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            {t.accounts.subtitle}
          </p>
        </div>

        <div className="flex items-center gap-3">
          <div className="flex items-center bg-white dark:bg-[#0F1420] border border-slate-200 dark:border-slate-800 rounded p-0.5 text-xs font-mono">
            {REGION_FILTERS.map((reg) => (
              <button
                key={reg}
                type="button"
                onClick={() => setRegionFilter(reg)}
                className={`px-2.5 py-1 rounded transition-colors ${
                  regionFilter === reg
                    ? 'bg-slate-900 text-white dark:bg-blue-600 dark:text-white'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                {reg}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => triggerSimulatedSync()}
            disabled={isSyncing}
            className="px-3 py-1.5 rounded bg-blue-600 hover:bg-blue-500 text-white text-xs font-medium flex items-center gap-1.5"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isSyncing ? 'animate-spin' : ''}`} />
            <span>{isSyncing ? 'Simulating Sync...' : 'Sync All Accounts (Simulated)'}</span>
          </button>
        </div>
      </div>

      <ActiveAccountsTable
        accounts={filteredAccounts}
        baseCurrency={baseCurrency}
        isSyncing={isSyncing}
        onSyncInstitution={triggerSimulatedSync}
      />

      <BrokerageGatewayConsole
        brokerageStatus={brokerageStatus}
        stagingOrder={stagingOrder}
        setStagingOrder={setStagingOrder}
        isStagingOrder={isStagingOrder}
        gatewayBusyAction={gatewayBusyAction}
        stagingError={stagingError}
        approvedBrokerageTasks={approvedBrokerageTasks}
        onGatewayControl={handleGatewayControl}
        onSchwabAuthUrl={handleSchwabAuthUrl}
        onStageOrder={handleStageOrder}
        onExecuteApprovedOrder={handleExecuteApprovedOrder}
      />

      <SyncManagementSection
        settings={settings}
        updateSettings={updateSettings}
        lastGlobalSync={lastGlobalSync}
        failedSyncQueue={failedSyncQueue}
        syncHistory={syncHistory}
        onRetryFailedSync={retryFailedSync}
      />

      {authModalConnector && (
        <ConnectorAuthModal
          connector={authModalConnector}
          onClose={() => setAuthModalConnector(null)}
          onConfirmGrant={toggleConnectorState}
        />
      )}
    </div>
  );
};

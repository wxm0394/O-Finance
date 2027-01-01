import React, { useMemo } from 'react';
import { PreferencesProvider, usePreferences } from './PreferencesContext';
import { GovernanceProvider, useGovernance } from './GovernanceContext';
import { LedgerDataProvider, useLedgerData } from './LedgerDataContext';
import { QuantMarketProvider, useQuantMarket } from './QuantMarketContext';
import { AssistantProvider, useAssistant } from './AssistantContext';
import type {
  PreferencesContextValue,
  GovernanceContextValue,
  LedgerDataContextValue,
  QuantMarketContextValue,
  AssistantContextValue,
} from './types';

export type { SyncHistoryItem, FailedSyncItem, ToastPayload } from './types';
export { usePreferences } from './PreferencesContext';
export { useGovernance } from './GovernanceContext';
export { useLedgerData } from './LedgerDataContext';
export { useQuantMarket } from './QuantMarketContext';
export { useAssistant } from './AssistantContext';

export interface OFinanceUIContextValue {
  globalSearchQuery: PreferencesContextValue['globalSearchQuery'];
  setGlobalSearchQuery: PreferencesContextValue['setGlobalSearchQuery'];
  toastMessage: PreferencesContextValue['toastMessage'];
  showToast: PreferencesContextValue['showToast'];
  dismissToast: PreferencesContextValue['dismissToast'];
  privacyMode: PreferencesContextValue['privacyMode'];
  togglePrivacyMode: PreferencesContextValue['togglePrivacyMode'];
}

export type OFinanceDataContextValue = Pick<
  PreferencesContextValue,
  'baseCurrency' | 'setBaseCurrency' | 'settings' | 'updateSettings' | 'showToast'
> &
  Omit<GovernanceContextValue, 'enqueueApprovalTask' | 'registerDecisionEffect'> &
  LedgerDataContextValue &
  QuantMarketContextValue &
  AssistantContextValue;

export type OFinanceContextValue = OFinanceDataContextValue & OFinanceUIContextValue;

export const OFinanceProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <PreferencesProvider>
    <GovernanceProvider>
      <LedgerDataProvider>
        <QuantMarketProvider>
          <AssistantProvider>{children}</AssistantProvider>
        </QuantMarketProvider>
      </LedgerDataProvider>
    </GovernanceProvider>
  </PreferencesProvider>
);

export function useOFinanceUI(): OFinanceUIContextValue {
  const {
    globalSearchQuery,
    setGlobalSearchQuery,
    toastMessage,
    showToast,
    dismissToast,
    privacyMode,
    togglePrivacyMode,
  } = usePreferences();

  return useMemo(
    () => ({
      globalSearchQuery,
      setGlobalSearchQuery,
      toastMessage,
      showToast,
      dismissToast,
      privacyMode,
      togglePrivacyMode,
    }),
    [
      globalSearchQuery,
      setGlobalSearchQuery,
      toastMessage,
      showToast,
      dismissToast,
      privacyMode,
      togglePrivacyMode,
    ]
  );
}

export function useOFinanceData(): OFinanceDataContextValue {
  const prefs = usePreferences();
  const gov = useGovernance();
  const ledger = useLedgerData();
  const quant = useQuantMarket();
  const assistant = useAssistant();

  return useMemo(
    () => ({
      baseCurrency: prefs.baseCurrency,
      setBaseCurrency: prefs.setBaseCurrency,
      settings: prefs.settings,
      updateSettings: prefs.updateSettings,
      showToast: prefs.showToast,
      approvalTasks: gov.approvalTasks,
      auditLogs: gov.auditLogs,
      decideApprovalTask: gov.decideApprovalTask,
      appendAuditLog: gov.appendAuditLog,
      ...ledger,
      ...quant,
      ...assistant,
    }),
    [prefs, gov, ledger, quant, assistant]
  );
}

export function useOFinance(): OFinanceContextValue {
  const data = useOFinanceData();
  const ui = useOFinanceUI();
  return useMemo(() => ({ ...data, ...ui }), [data, ui]);
}

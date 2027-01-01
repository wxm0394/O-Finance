import React, {
  createContext,
  useContext,
  useState,
  useEffect,
  useCallback,
  useMemo,
  useRef,
} from 'react';
import {
  OFINANCE_ASSISTANT_STATUS,
  TASK_MODE_PROFILES,
  INITIAL_UNIFIED_MODEL_CONFIG,
  MODEL_PROVIDER_PRESETS,
  INITIAL_TOOL_PERMISSIONS,
  INITIAL_ASSISTANT_TASK_LOGS,
  INITIAL_PLAYGROUND_MESSAGES,
} from '../../mocks/assistant';
import { AssistantService } from '../../services';
import { ApiClient } from '../../services/api/client';
import type {
  AssistantTaskMode,
  UnifiedModelConfig,
  AssistantToolPermission,
  AssistantTaskLog,
  PlaygroundMessage,
} from '../../types';
import type { AssistantContextValue } from './types';
import { usePreferences } from './PreferencesContext';
import { useGovernance } from './GovernanceContext';
import { useLedgerData } from './LedgerDataContext';
import { useQuantMarket } from './QuantMarketContext';

const AssistantContext = createContext<AssistantContextValue | undefined>(undefined);

export const AssistantProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { baseCurrency, settings, updateSettings, showToast } = usePreferences();
  const { approvalTasks, appendAuditLog } = useGovernance();
  const { accounts, holdings, transactions, journalEntries } = useLedgerData();
  const { backtests } = useQuantMarket();

  const [assistantStatus, setAssistantStatus] = useState(OFINANCE_ASSISTANT_STATUS);
  const [selectedTaskMode, setSelectedTaskMode] = useState<AssistantTaskMode>('Risk Analysis');
  const [unifiedModelConfig, setUnifiedModelConfig] = useState<UnifiedModelConfig>(
    INITIAL_UNIFIED_MODEL_CONFIG
  );
  const [toolPermissions, setToolPermissions] = useState<AssistantToolPermission[]>(
    INITIAL_TOOL_PERMISSIONS
  );
  const [assistantTaskLogs, setAssistantTaskLogs] = useState<AssistantTaskLog[]>(
    INITIAL_ASSISTANT_TASK_LOGS
  );
  const [playgroundMessages, setPlaygroundMessages] = useState<PlaygroundMessage[]>(
    INITIAL_PLAYGROUND_MESSAGES
  );
  const [isAssistantRunning, setIsAssistantRunning] = useState(false);

  useEffect(() => {
    setUnifiedModelConfig((prev) =>
      prev.daily_budget_usd === settings.assistantDailyBudgetUSD
        ? prev
        : { ...prev, daily_budget_usd: settings.assistantDailyBudgetUSD }
    );
  }, [settings.assistantDailyBudgetUSD]);

  const snapshotRef = useRef({
    baseCurrency,
    accounts,
    holdings,
    transactions,
    journalEntries,
    approvalTasks,
    backtests,
    selectedTaskMode,
    isAssistantRunning,
  });
  snapshotRef.current = {
    baseCurrency,
    accounts,
    holdings,
    transactions,
    journalEntries,
    approvalTasks,
    backtests,
    selectedTaskMode,
    isAssistantRunning,
  };

  const updateUnifiedModelConfig = useCallback(
    (partial: Partial<UnifiedModelConfig>) => {
      setUnifiedModelConfig((prev) => {
        const nextProvider = partial.provider || prev.provider;
        const isOllama = nextProvider === 'Local Ollama';
        return {
          ...prev,
          ...partial,
          api_key_configured: ApiClient.isDemoMode ? false : prev.api_key_configured,
          api_key_status: ApiClient.isDemoMode
            ? isOllama
              ? 'Not Required (Local Ollama — Unverified Host)'
              : 'Simulated / Unknown (Unverified in Demo Mode)'
            : prev.api_key_status,
          model_status: ApiClient.isDemoMode
            ? isOllama
              ? 'Local Offline Standby (Unverified)'
              : 'Simulated / Unknown (Demo Mode)'
            : prev.model_status,
        };
      });
      if (partial.daily_budget_usd !== undefined) {
        updateSettings({ assistantDailyBudgetUSD: partial.daily_budget_usd });
      }
      appendAuditLog({
        category: 'Assistant Execution',
        actor: 'Local Workstation Operator',
        action: `Updated unified model configuration (${Object.keys(partial).join(', ')})`,
        target: 'OFinanceAssistant Global Config',
        severity: 'Info',
        details: 'Model parameters updated. API key status remains unverified in Demo Mode until FastAPI backend check.',
      });
      showToast(
        'Unified Model Configuration updated (API Key status requires FastAPI backend verification)',
        'info'
      );
    },
    [appendAuditLog, showToast, updateSettings]
  );

  const applyModelPreset = useCallback(
    (presetId: string) => {
      const preset = MODEL_PROVIDER_PRESETS.find((p) => p.id === presetId);
      if (!preset) return;
      const isOllama = preset.provider === 'Local Ollama';
      setUnifiedModelConfig((prev) => ({
        ...prev,
        provider: preset.provider,
        model: preset.model,
        base_url: preset.base_url,
        api_key_configured: false,
        api_key_status: isOllama
          ? 'Not Required (Local Ollama — Unverified Host)'
          : 'Simulated / Unknown (Unverified in Demo Mode)',
        model_status: isOllama
          ? 'Local Offline Standby (Unverified)'
          : 'Simulated / Unknown (Demo Mode)',
      }));
      appendAuditLog({
        category: 'Assistant Execution',
        actor: 'Local Workstation Operator',
        action: `Switched global OFinanceAssistant model to ${preset.provider} (${preset.model})`,
        target: 'OFinanceAssistant Global Config',
        severity: 'Info',
        details: 'Changed provider, model, and base_url only. Credential verification deferred to FastAPI backend.',
      });
      showToast(
        `Model set to ${preset.provider} · ${preset.model} (Key status: Unverified in Demo Mode)`,
        'info'
      );
    },
    [appendAuditLog, showToast]
  );

  const toolPermissionsRef = useRef(toolPermissions);
  toolPermissionsRef.current = toolPermissions;

  const toggleToolPermission = useCallback(
    (toolId: string) => {
      const target = toolPermissionsRef.current.find((t) => t.id === toolId);
      if (!target) return;
      if (target.lockedReadOnly) {
        showToast(
          'Write/Execution tools are permanently disabled by O-Finance Read-Only Security Policy.',
          'warning'
        );
        return;
      }
      setToolPermissions((prev) =>
        prev.map((t) => (t.id === toolId ? { ...t, enabled: !t.enabled } : t))
      );
      appendAuditLog({
        category: 'Security Warning',
        actor: 'Local Workstation Operator',
        action: `${!target.enabled ? 'Enabled' : 'Disabled'} assistant tool permission: ${target.name}`,
        target: `Tool: ${target.id}`,
        severity: 'Info',
        details: 'Updated in Unified Tool Registry for OFinanceAssistant.',
      });
      showToast(`Tool "${target.name}" ${!target.enabled ? 'Enabled' : 'Disabled'} in Demo Runtime`, 'info');
    },
    [appendAuditLog, showToast]
  );

  const sendPlaygroundPrompt = useCallback(
    async (promptText: string, modeOverride?: AssistantTaskMode) => {
      const trimmed = promptText.trim();
      const snap = snapshotRef.current;
      if (!trimmed || snap.isAssistantRunning) return;

      const activeMode: AssistantTaskMode = modeOverride || snap.selectedTaskMode;
      if (modeOverride && modeOverride !== snap.selectedTaskMode) {
        setSelectedTaskMode(modeOverride);
      }

      const profile =
        TASK_MODE_PROFILES.find((p) => p.mode === activeMode) || TASK_MODE_PROFILES[0];
      const nowStr = '2026-11-02 ' + new Date().toTimeString().slice(0, 8) + ' UTC';
      const userMsg: PlaygroundMessage = {
        id: `MSG-U-${Date.now()}`,
        role: 'user',
        timestamp: nowStr,
        taskMode: activeMode,
        executionOrigin: ApiClient.isDemoMode ? 'DEMO_ADAPTER' : 'LOCAL_FASTAPI_GEMINI',
        content: trimmed,
      };

      setPlaygroundMessages((prev) => [...prev, userMsg]);
      setIsAssistantRunning(true);

      try {
        const result = await AssistantService.runTask(
          {
            task_mode: activeMode,
            user_input: trimmed,
            permitted_data_scope: profile.permittedDataScope,
            output_format: profile.expectedOutputSchema,
            approval_policy: profile.approvalPolicy,
          },
          {
            baseCurrency: snap.baseCurrency,
            accounts: snap.accounts,
            holdings: snap.holdings,
            transactions: snap.transactions,
            journalEntries: snap.journalEntries,
            approvalTasks: snap.approvalTasks,
            backtests: snap.backtests,
          }
        );

        const responseMsg: PlaygroundMessage = {
          id: `MSG-A-${Date.now()}`,
          role: 'assistant',
          timestamp: result.timestamp,
          taskMode: result.task_mode,
          executionOrigin: result.execution_origin,
          content: result.content,
          toolTimeline: result.tool_timeline,
          structuredMetrics: result.structured_metrics,
        };

        setPlaygroundMessages((prev) => [...prev, responseMsg]);
        setAssistantTaskLogs((prev) => [result.task_log, ...prev]);
        setAssistantStatus((prev) => ({
          ...prev,
          lastExecution: result.timestamp,
          simulatedTasksExecutedToday:
            result.execution_origin === 'DEMO_ADAPTER'
              ? prev.simulatedTasksExecutedToday + 1
              : prev.simulatedTasksExecutedToday,
          realTokensUsedToday:
            result.execution_origin === 'LOCAL_FASTAPI_GEMINI' && result.task_log.tokensUsed
              ? prev.realTokensUsedToday + result.task_log.tokensUsed
              : prev.realTokensUsedToday,
          realBudgetUsedTodayUSD:
            result.execution_origin === 'LOCAL_FASTAPI_GEMINI' && result.task_log.estimatedCostUSD
              ? Number((prev.realBudgetUsedTodayUSD + result.task_log.estimatedCostUSD).toFixed(4))
              : prev.realBudgetUsedTodayUSD,
        }));

        appendAuditLog({
          category: 'Assistant Execution',
          actor: `OFinanceAssistant [${activeMode} Mode · ${result.execution_origin}]`,
          action: `Executed task ${result.task_id}: "${trimmed.slice(0, 48)}"`,
          target: '/api/v1/assistant/run',
          severity: 'Info',
          details:
            result.execution_origin === 'DEMO_ADAPTER'
              ? 'Deterministic Demo Adapter executed over in-memory dataset (0 real LLM tokens billed).'
              : 'Executed via Local FastAPI Pydantic AI runtime.',
        });
      } catch (err) {
        const errMsg = err instanceof Error ? err.message : 'Assistant execution failed';
        showToast(errMsg, 'warning');
      } finally {
        setIsAssistantRunning(false);
      }
    },
    [appendAuditLog, showToast]
  );

  const value = useMemo<AssistantContextValue>(
    () => ({
      assistantStatus,
      taskModeProfiles: TASK_MODE_PROFILES,
      selectedTaskMode,
      setSelectedTaskMode,
      unifiedModelConfig,
      modelPresets: MODEL_PROVIDER_PRESETS,
      updateUnifiedModelConfig,
      applyModelPreset,
      toolPermissions,
      assistantTaskLogs,
      playgroundMessages,
      isAssistantRunning,
      toggleToolPermission,
      sendPlaygroundPrompt,
    }),
    [
      assistantStatus,
      selectedTaskMode,
      unifiedModelConfig,
      updateUnifiedModelConfig,
      applyModelPreset,
      toolPermissions,
      assistantTaskLogs,
      playgroundMessages,
      isAssistantRunning,
      toggleToolPermission,
      sendPlaygroundPrompt,
    ]
  );

  return <AssistantContext.Provider value={value}>{children}</AssistantContext.Provider>;
};

export function useAssistant(): AssistantContextValue {
  const ctx = useContext(AssistantContext);
  if (!ctx) throw new Error('useAssistant must be used within an AssistantProvider');
  return ctx;
}

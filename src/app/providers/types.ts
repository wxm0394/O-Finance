import type {
  CurrencyCode,
  FinancialAccount,
  ConnectorConfig,
  TransactionRecord,
  JournalEntry,
  PortfolioHolding,
  QuantStrategy,
  BacktestExperiment,
  AssistantTaskMode,
  TaskModeProfile,
  UnifiedModelConfig,
  ModelProviderPreset,
  AssistantToolPermission,
  AssistantTaskLog,
  PlaygroundMessage,
  ApprovalTask,
  AuditLogEntry,
  MarketWatchItem,
  ResearchReportItem,
  EconomicCalendarEvent,
  SystemSettingsState,
} from '../../types';
import type { AggregatedWealthSummary } from '../../utils/finance';
import type { NET_WORTH_HISTORY_12M, CASH_FLOW_12M } from '../../mocks/reports';
import type { OFINANCE_ASSISTANT_STATUS } from '../../mocks/assistant';

export interface SyncHistoryItem {
  id: string;
  timestamp: string;
  institution: string;
  recordsProcessed: number;
  durationMs: number;
  status: 'Simulated Success' | 'Simulated Warning';
  note: string;
}

export interface FailedSyncItem {
  id: string;
  institution: string;
  error: string;
  timestamp: string;
}

export interface ToastPayload {
  text: string;
  type: 'info' | 'success' | 'warning';
}

export type ApprovalDecisionEffect = (
  task: ApprovalTask,
  decision: 'Approved' | 'Rejected',
  editedPayload?: string
) => void;

export interface PreferencesContextValue {
  baseCurrency: CurrencyCode;
  setBaseCurrency: (c: CurrencyCode) => void;
  settings: SystemSettingsState;
  updateSettings: (partial: Partial<SystemSettingsState>) => void;
  globalSearchQuery: string;
  setGlobalSearchQuery: (q: string) => void;
  toastMessage: ToastPayload | null;
  showToast: (text: string, type?: ToastPayload['type']) => void;
  dismissToast: () => void;
  privacyMode: boolean;
  togglePrivacyMode: () => void;
}

export interface GovernanceContextValue {
  approvalTasks: ApprovalTask[];
  auditLogs: AuditLogEntry[];
  enqueueApprovalTask: (task: ApprovalTask) => void;
  decideApprovalTask: (
    taskId: string,
    decision: 'Approved' | 'Rejected',
    editedPayload?: string
  ) => void;
  appendAuditLog: (
    entry: Omit<AuditLogEntry, 'id' | 'timestamp' | 'verificationHash'>
  ) => void;
  registerDecisionEffect: (effect: ApprovalDecisionEffect) => () => void;
}

export interface LedgerDataContextValue {
  accounts: FinancialAccount[];
  connectors: ConnectorConfig[];
  holdings: PortfolioHolding[];
  transactions: TransactionRecord[];
  journalEntries: JournalEntry[];
  wealthSummary: AggregatedWealthSummary;
  netWorthHistory: typeof NET_WORTH_HISTORY_12M;
  cashFlowHistory: typeof CASH_FLOW_12M;
  isSyncing: boolean;
  lastGlobalSync: string;
  syncHistory: SyncHistoryItem[];
  failedSyncQueue: FailedSyncItem[];
  triggerSimulatedSync: (institutionName?: string) => void;
  retryFailedSync: (id: string) => void;
  toggleConnectorState: (connectorId: string) => void;
  approveJournalDraft: (entryId: string) => void;
  rejectJournalDraft: (entryId: string) => void;
}

export interface QuantMarketContextValue {
  watchlist: MarketWatchItem[];
  researchReports: ResearchReportItem[];
  economicCalendar: EconomicCalendarEvent[];
  strategies: QuantStrategy[];
  backtests: BacktestExperiment[];
  runSimulatedBacktest: (params: {
    strategyId: string;
    symbol: string;
    benchmark: string;
    startDate: string;
    endDate: string;
    initialCapital: number;
    commissionBps: number;
    slippageBps: number;
  }) => BacktestExperiment;
}

export interface AssistantContextValue {
  assistantStatus: typeof OFINANCE_ASSISTANT_STATUS;
  taskModeProfiles: TaskModeProfile[];
  selectedTaskMode: AssistantTaskMode;
  setSelectedTaskMode: (mode: AssistantTaskMode) => void;
  unifiedModelConfig: UnifiedModelConfig;
  modelPresets: ModelProviderPreset[];
  updateUnifiedModelConfig: (partial: Partial<UnifiedModelConfig>) => void;
  applyModelPreset: (presetId: string) => void;
  toolPermissions: AssistantToolPermission[];
  assistantTaskLogs: AssistantTaskLog[];
  playgroundMessages: PlaygroundMessage[];
  isAssistantRunning: boolean;
  toggleToolPermission: (toolId: string) => void;
  sendPlaygroundPrompt: (
    promptText: string,
    modeOverride?: AssistantTaskMode
  ) => Promise<void>;
}

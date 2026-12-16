export type CurrencyCode = 'USD' | 'GBP' | 'EUR' | 'CNY';

export type AccountType = 'Brokerage' | 'Checking' | 'Savings' | 'CreditCard' | 'Crypto' | 'Loan';

export type ConnectionStatus =
  | 'Connected (Simulated)'
  | 'Not Connected'
  | 'Authorization Required'
  | 'Syncing'
  | 'Sync Failed'
  | 'Stale Data'
  | 'Demo Only';

export type DataFreshness = 'Simulated Live' | 'Simulated 15m Ago' | 'Simulated 4h Ago' | 'Stale (24h+)';

export interface FinancialAccount {
  id: string;
  institution: string;
  accountName: string;
  accountNumberMasked: string;
  accountType: AccountType;
  currency: CurrencyCode;
  currentBalance: number; // Cash + Investment value in account currency (or negative for liabilities)
  availableCash: number;  // Cash available in account currency
  investmentValue: number; // Holdings market value in account currency
  liabilityAmount: number; // Debt/liability in account currency
  lastSync: string;
  connectionStatus: ConnectionStatus;
  dataFreshness: DataFreshness;
  region: 'US' | 'UK' | 'EEA' | 'Global';
  connectorId: string;
}

export interface ConnectorConfig {
  id: string;
  institution: string;
  category: 'Brokerage' | 'Bank' | 'Future';
  plannedConnector: string;
  supportedData: string[];
  authMethod: string;
  connectionStatus:
    | 'Not Connected / Demo Only'
    | 'Simulated Connected'
    | 'Authorization Required (Sim)'
    | 'Syncing (Sim)'
    | 'Sync Failed (Sim)'
    | 'Stale Data (24h+)'
    | 'Disconnected';
  lastSyncTime: string;
  syncFrequency: string;
  permissionsScope: string;
  configStatus: 'Mock Ready' | 'Placeholder' | 'Requires Local Backend';
  region: string;
}

export type TransactionType =
  | 'Deposit'
  | 'Withdrawal'
  | 'Buy'
  | 'Sell'
  | 'Dividend'
  | 'Interest'
  | 'Fee'
  | 'Transfer'
  | 'FX Conversion'
  | 'Refund'
  | 'Tax'
  | 'Other';

export type LedgerStatus = 'Posted' | 'Pending Approval' | 'Unposted' | 'Draft' | 'Anomaly Flagged';

export interface TransactionRecord {
  id: string;
  date: string;
  institution: string;
  accountId: string;
  accountName: string;
  description: string;
  payee: string;
  symbol?: string;
  quantity?: number;
  price?: number;
  fees: number;
  amount: number; // Signed amount in native currency
  currency: CurrencyCode;
  type: TransactionType;
  category: string;
  direction: 'Inflow' | 'Outflow' | 'Internal Transfer';
  status: 'Settled' | 'Pending' | 'Flagged';
  ledgerStatus: LedgerStatus;
  journalEntryId?: string;
  transferGroupId?: string; // Links two legs of an internal cross-account transfer
  transferCounterpartyAccount?: string;
  rawSourceJson: string;
  dataSource: string;
}

export interface BeancountPosting {
  account: string;
  amount: number;
  currency: CurrencyCode;
  costBasis?: string;
}

export interface JournalEntry {
  id: string;
  date: string;
  flag: '*' | '!';
  payee: string;
  narration: string;
  transactionId?: string;
  status: 'Posted' | 'Draft' | 'Pending Approval' | 'Rejected';
  confidence?: number;
  sourceDocument: string;
  postings: BeancountPosting[];
  rawBeancount: string;
}

export type AssetClass =
  | 'US Equities'
  | 'International Equities'
  | 'ETFs'
  | 'Bonds'
  | 'Cash'
  | 'REITs'
  | 'Crypto'
  | 'Other Assets';

export interface PortfolioHolding {
  id: string;
  symbol: string;
  securityName: string;
  assetType: AssetClass;
  accountId: string;
  accountName: string;
  institution: string;
  market: 'US' | 'UK' | 'EU' | 'Global';
  sector: string;
  country: string;
  quantity: number;
  averageCost: number;
  currentPrice: number;
  marketValue: number;
  costBasisTotal: number;
  unrealizedPnL: number;
  returnPct: number;
  realizedPnLYTD: number;
  dividendsYTD: number;
  currency: CurrencyCode;
  lastPriceUpdate: string;
  recentChanges: { date: string; action: string; shares: number; price: number }[];
}

export type TimeRange = '1W' | '1M' | '3M' | '6M' | '1Y' | 'ALL';

export interface HistoricalPoint {
  date: string;
  label: string;
  netWorthUSD: number;
  cashUSD: number;
  investmentsUSD: number;
  liabilitiesUSD: number;
  benchmarkReturnPct: number;
  portfolioReturnPct: number;
}

export interface CashFlowPoint {
  month: string;
  inflowUSD: number;
  outflowUSD: number;
  netSavingsUSD: number;
  dividendsUSD: number;
}

export interface QuantStrategy {
  id: string;
  name: string;
  category: 'Trend' | 'Momentum' | 'Mean Reversion' | 'Multi-Factor' | 'StatArb';
  description: string;
  universe: string;
  rebalanceFreq: string;
  parameters: Record<string, string | number>;
  defaultSymbol: string;
  defaultBenchmark: string;
  status: 'Active Research' | 'Validated (Simulated)' | 'Draft';
  codeSnippet: string;
}

export interface BacktestExperiment {
  id: string;
  strategyId: string;
  strategyName: string;
  symbol: string;
  benchmark: string;
  startDate: string;
  endDate: string;
  initialCapital: number;
  commissionBps: number;
  slippageBps: number;
  parameters: string;
  dataset: string;
  executionTimeMs: number;
  createdAt: string;
  status: 'Completed (Simulated)' | 'Failed';
  metrics: {
    totalReturnPct: number;
    annualizedReturnPct: number;
    benchmarkReturnPct: number;
    sharpeRatio: number;
    sortinoRatio: number;
    calmarRatio?: number;
    cvar95Pct?: number;
    maxDrawdownPct: number;
    maxDrawdownDurationDays?: number;
    winRatePct: number;
    profitFactor: number;
  };
  monteCarlo?: {
    iterations: number;
    p5FinalCapital: number;
    medianFinalCapital: number;
    p95FinalCapital: number;
    p95MaxDrawdownPct: number;
    probProfitPct: number;
  };
  walkForward?: {
    folds: number;
    avgInSampleReturnPct: number;
    avgOutOfSampleReturnPct: number;
    walkForwardEfficiency: number;
  };
  equityCurve: { date: string; strategyEquity: number; benchmarkEquity: number; drawdownPct: number }[];
  monthlyReturns: { month: string; returnPct: number }[];
}

export interface TaxLossHarvestingCandidate {
  symbol: string;
  securityName: string;
  accountName: string;
  quantity: number;
  costBasisInBase: number;
  marketValueInBase: number;
  unrealizedLossInBase: number;
  estimatedTaxShieldInBase: number;
  term: 'Short-Term' | 'Long-Term';
  washSaleRisk: boolean;
  washSaleReason?: string;
}

export interface BeancountPortfolioAnalytics {
  baseCurrency: CurrencyCode;
  twrPct: number;
  xirrPct: number;
  totalCashInBase: number;
  totalInvestedInBase: number;
  cashDragPct: number;
  riskFreeRatePct: number;
  estimatedAnnualCashDragCost: number;
  tlhCandidates: TaxLossHarvestingCandidate[];
  totalEstimatedTaxShield: number;
  washSaleWarningCount: number;
}

export type PortfolioOptimizationMethod = 'hrp' | 'black_litterman' | 'inverse_volatility';

export interface DiscreteRebalanceTrade {
  symbol: string;
  side: 'BUY' | 'SELL';
  shares: number;
  estimatedPrice: number;
  estimatedValueInBase: number;
  currentWeightPct: number;
  targetWeightPct: number;
  driftPct: number;
  currency: CurrencyCode;
}

export interface PortfolioOptimizationResult {
  method: PortfolioOptimizationMethod;
  baseCurrency: CurrencyCode;
  maxWeightCapPct: number;
  expectedAnnualReturnPct: number;
  expectedAnnualVolatilityPct: number;
  expectedSharpeRatio: number;
  diversificationRatio: number;
  herfindahlIndex: number;
  allocations: {
    symbol: string;
    securityName: string;
    currentWeightPct: number;
    targetWeightPct: number;
    driftPct: number;
    expectedReturnPct: number;
    estimatedVolPct: number;
  }[];
  trades: DiscreteRebalanceTrade[];
  estimatedTurnoverPct: number;
  residualCashInBase: number;
}

/**
 * O-Finance v0.3.1 Single Assistant Architecture (`OFinanceAssistant`)
 * - Task modes are configuration profiles rather than separate agents.
 * - Phase 1 fixes Gemini as the sole cloud LLM provider (one shared backend API key).
 * - Local Ollama is an optional global offline mode.
 * - Strictly separates Demo Adapter (simulated deterministic traces, 0 real token/cost telemetry)
 *   from Local FastAPI Runtime (real Gemini calls, backend-verified key, real token/cost metrics).
 */
export type AssistantTaskMode =
  | 'Accounting'
  | 'Portfolio Analysis'
  | 'Research'
  | 'Quantitative Research'
  | 'Audit'
  | 'Risk Analysis';

export type AssistantExecutionOrigin = 'DEMO_ADAPTER' | 'LOCAL_FASTAPI_GEMINI';

export interface TaskModeProfile {
  mode: AssistantTaskMode;
  tagline: string;
  instructions: string;
  accessibleTools: string[];
  expectedOutputSchema: string;
  permittedDataScope: string;
  permissionRequirements: string[];
  approvalPolicy: string;
}

export interface UnifiedModelConfig {
  provider: 'Gemini' | 'Local Ollama';
  model: string;
  base_url: string;
  /**
   * Must NEVER default to true in frontend Demo state or when switching presets.
   * Only the FastAPI backend may return `true` after verifying `GEMINI_API_KEY`.
   * In Demo Mode this is `false` (unverified).
   */
  api_key_configured: boolean;
  api_key_status:
    | 'Simulated / Unknown (Unverified in Demo Mode)'
    | 'Backend Verified (FastAPI)'
    | 'Missing in Backend Vault'
    | 'Not Required (Local Ollama — Unverified Host)';
  model_status:
    | 'Simulated / Unknown (Demo Mode)'
    | 'Local Offline Standby (Unverified)'
    | 'Backend Verified';
  request_timeout: number;
  max_output_tokens: number;
  daily_budget_usd: number;
  per_task_budget_usd: number;
  /** Ordered list of model names for round-robin rotation. Empty = disabled. */
  custom_model_order: string[];
  /** Whether round-robin model rotation is active. */
  model_rotation_enabled: boolean;
}

export interface ModelProviderPreset {
  id: string;
  provider: UnifiedModelConfig['provider'];
  model: string;
  base_url: string;
  contextWindow: string;
  latencyEstimate: string;
  roleDescription: string;
}

export interface AssistantToolPermission {
  id: string;
  name: string;
  description: string;
  category:
    | 'Read-Only'
    | 'Deterministic Computation'
    | 'Drafting'
    | 'Governance'
    | 'Restricted (Prohibited)';
  enabled: boolean;
  lockedReadOnly?: boolean;
}

export interface AssistantTaskLog {
  id: string;
  timestamp: string;
  assistantName: 'OFinanceAssistant';
  taskMode: AssistantTaskMode;
  executionOrigin: AssistantExecutionOrigin;
  trigger: 'User Prompt' | 'Scheduled Audit' | 'Sync Hook' | 'Manual Trigger';
  taskSummary: string;
  toolsInvoked: string[];
  durationMs: number;
  /**
   * Null in DEMO_ADAPTER mode so simulated runs are never misrepresented as real token consumption.
   */
  tokensUsed: number | null;
  /**
   * Null in DEMO_ADAPTER mode so simulated runs are never misrepresented as real LLM spend.
   */
  estimatedCostUSD: number | null;
  status: 'Success (Demo Adapter)' | 'Success (Live Runtime)' | 'Approval Requested' | 'Warning Flagged';
  outputPreview: string;
}

/**
 * Strict snake_case DTO representation matching the FastAPI REST API Contract (`/api/v1/assistant/*`).
 */
export interface AssistantTaskLogDto {
  id: string;
  timestamp: string;
  assistant_name: 'OFinanceAssistant';
  task_mode: AssistantTaskMode;
  execution_origin: AssistantExecutionOrigin;
  trigger: 'User Prompt' | 'Scheduled Audit' | 'Sync Hook' | 'Manual Trigger';
  task_summary: string;
  tools_invoked: string[];
  duration_ms: number;
  tokens_used: number | null;
  estimated_cost_usd: number | null;
  status: 'Success (Demo Adapter)' | 'Success (Live Runtime)' | 'Approval Requested' | 'Warning Flagged';
  output_preview: string;
}

export interface AssistantToolTimelineStep {
  stepNumber: number;
  toolName: string;
  category: 'Read-Only' | 'Deterministic Computation' | 'Drafting' | 'Governance';
  callSignature: string;
  status: 'Completed (Demo Deterministic)' | 'Completed (Live Runtime)';
  deterministicFinding: string;
  durationMs: number;
}

/**
 * Strict snake_case DTO representation of tool timeline steps.
 */
export interface AssistantToolTimelineStepDto {
  step_number: number;
  tool_name: string;
  category: 'Read-Only' | 'Deterministic Computation' | 'Drafting' | 'Governance';
  call_signature: string;
  status: 'Completed (Demo Deterministic)' | 'Completed (Live Runtime)';
  deterministic_finding: string;
  duration_ms: number;
}

/**
 * REST API Wire Contract for POST /api/v1/assistant/run
 */
export interface AssistantRunRequestDto {
  task_mode: AssistantTaskMode;
  prompt: string;
  user_input?: string;
  base_currency?: CurrencyCode;
  permitted_data_scope?: string;
  output_format?: string;
  approval_policy?: string;
}

export interface AssistantRunResponseDto {
  task_id: string;
  assistant_name: 'OFinanceAssistant';
  task_mode: AssistantTaskMode;
  execution_origin: AssistantExecutionOrigin;
  timestamp: string;
  status: string;
  assistant_reply: string;
  content: string;
  duration_ms: number;
  tokens_used: number | null;
  estimated_cost_usd: number | null;
  tool_timeline: AssistantToolTimelineStepDto[];
  structured_metrics: { label: string; value: string; delta?: string }[];
  task_log: AssistantTaskLogDto;
}

export interface PlaygroundMessage {
  id: string;
  role: 'user' | 'assistant';
  timestamp: string;
  taskMode?: AssistantTaskMode;
  executionOrigin?: AssistantExecutionOrigin;
  content: string;
  toolTimeline?: AssistantToolTimelineStep[];
  structuredMetrics?: { label: string; value: string; delta?: string }[];
}

export type ApprovalStatus = 'Pending' | 'Approved' | 'Rejected';

export interface ApprovalTask {
  id: string;
  source:
    | 'Transaction Normalization'
    | 'Beancount Journal Draft'
    | 'Anomaly Detection'
    | 'Reconciliation Check'
    | 'Duplicate Guard'
    | 'Assistant Risk Alert'
    | 'Research Task';
  assistantName: 'OFinanceAssistant';
  taskMode: AssistantTaskMode;
  title: string;
  description: string;
  amount?: number;
  currency?: CurrencyCode;
  confidence: number;
  riskLevel: 'Low' | 'Medium' | 'High' | 'Critical';
  createdAt: string;
  status: ApprovalStatus;
  proposedAction: string;
  rawPayload: string;
}

export interface AuditLogEntry {
  id: string;
  timestamp: string;
  category:
    | 'Assistant Execution'
    | 'Account Sync'
    | 'API Access'
    | 'Approval Decision'
    | 'Ledger Change'
    | 'Auth Event'
    | 'Security Warning';
  actor: string;
  action: string;
  target: string;
  severity: 'Info' | 'Warning' | 'High';
  verificationHash: string;
  details: string;
}

export interface MarketWatchItem {
  symbol: string;
  name: string;
  market: string;
  price: number;
  changePct: number;
  currency: CurrencyCode;
  volume: string;
  peRatio: number;
  dividendYieldPct: number;
  updatedAt: string;
}

export interface ResearchReportItem {
  id: string;
  date: string;
  title: string;
  source: string;
  symbols: string[];
  category: 'Earnings' | 'Macro' | 'Sector' | 'Quant Note' | 'External Connector';
  summary: string;
  sentiment: 'Constructive' | 'Neutral' | 'Cautious';
  readTime: string;
}

export interface EconomicCalendarEvent {
  id: string;
  date: string;
  timeUTC: string;
  region: 'US' | 'UK' | 'EU' | 'Global';
  event: string;
  impact: 'High' | 'Medium' | 'Low';
  previous: string;
  consensus: string;
  simulatedActual: string;
}

export interface SystemSettingsState {
  defaultCurrency: CurrencyCode;
  timezone: string;
  theme: 'dark' | 'light';
  autoSyncEnabled: boolean;
  syncFrequency: '15m' | '1h' | '6h' | '24h' | 'Manual Only';
  localBackendUrl: string;
  favaUrl: string;
  beancountFilePath: string;
  dailyAnalysisApiUrl: string;
  assistantDailyBudgetUSD: number;
  assistantMaxStepsPerRun: number;
  strictHumanInTheLoop: boolean;
  readOnlyConnectorsEnforced: boolean;
  dataRetentionDays: number;
}

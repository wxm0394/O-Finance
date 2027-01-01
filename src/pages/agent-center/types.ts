export interface HarnessModelHealth {
  model: string;
  circuit_state: 'closed' | 'open' | 'half_open';
  alpha: number;
  beta: number;
  mab_score: number;
  weight_pct: number;
  ema_latency_ms: number;
  consecutive_failures: number;
  total_success: number;
  total_failure: number;
  cooldown_remaining_sec: number;
}

export interface ToolStepItem {
  step_number: number;
  tool_name: string;
  category: string;
  call_signature: string;
  status: string;
  duration_ms: number;
  finding: string;
}

export type TaskModeId =
  | 'accounting'
  | 'portfolio_analysis'
  | 'research'
  | 'quantitative_research'
  | 'audit'
  | 'risk_analysis';

export interface TaskModeMeta {
  id: TaskModeId;
  label: string;
  risk: 'LOW' | 'MEDIUM' | 'HIGH';
  tools: string[];
  defaultPrompt: string;
}

export const TASK_MODES: TaskModeMeta[] = [
  {
    id: 'portfolio_analysis',
    label: '组合持仓与敞口归因 (Portfolio)',
    risk: 'LOW',
    tools: ['read_holdings', 'read_accounts', 'optimize_portfolio_allocation'],
    defaultPrompt: '结合我当前 Beancount 账本持仓与除息日历，分析多币种集中度风险、半导体敞口与对冲建议',
  },
  {
    id: 'accounting',
    label: '复式记账与分录草拟 (Accounting)',
    risk: 'MEDIUM',
    tools: ['read_accounts', 'query_accounts', 'compute_beancount_analytics'],
    defaultPrompt: '读取当前 Beancount 账户余额，并为 IBKR 收到 NVDA 季度股息 $45.00 草拟借贷守恒记账分录',
  },
  {
    id: 'research',
    label: '个股与行业深度投研 (Research)',
    risk: 'LOW',
    tools: ['fetch_daily_stock_analysis', 'fetch_horizon_briefing'],
    defaultPrompt: '结合 daily_stock_analysis v3.36.0 狙击点位，评估 NVDA、ASML 与 600036.SH 招商银行的买点赔率',
  },
  {
    id: 'quantitative_research',
    label: '量化回测与因子实验 (Quant)',
    risk: 'MEDIUM',
    tools: ['run_strategy_backtest', 'optimize_portfolio_allocation'],
    defaultPrompt: '对比布林带+Wilder RSI 均值回归策略与低波+FCF自由现金流因子策略在当前持仓上的风控表现',
  },
  {
    id: 'audit',
    label: '借贷守恒与合规审计 (Audit)',
    risk: 'LOW',
    tools: ['verify_double_entry_balance', 'verify_audit_hash_chain', 'compute_beancount_analytics'],
    defaultPrompt: '对主账本执行借贷守恒校验 (bean-check)，排查跨币种分录异常并输出审计结论',
  },
  {
    id: 'risk_analysis',
    label: 'VaR 风险度量与压力测试 (Risk)',
    risk: 'HIGH',
    tools: ['calculate_risk_metrics', 'optimize_portfolio_allocation', 'compute_beancount_analytics'],
    defaultPrompt: '计算当前多资产组合的 95% VaR 与最大回撤敞口，模拟纳指回调 10% 时的净值冲击与止损纪律',
  },
];

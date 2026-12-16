import React, { useState, useEffect, useCallback } from 'react';
import {
  Cpu,
  ShieldCheck,
  Terminal,
  Activity,
  CheckCircle2,
  AlertTriangle,
  Play,
  RefreshCw,
} from 'lucide-react';

export interface SavedGatewayProfile {
  id: string;
  name: string;
  baseUrl: string;
  modelId: string;
  apiKey: string;
  isActive: boolean;
}

interface HarnessModelHealth {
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

interface ToolStepItem {
  step_number: number;
  tool_name: string;
  category: string;
  call_signature: string;
  status: string;
  duration_ms: number;
  finding: string;
}

type TaskModeId =
  | 'accounting'
  | 'portfolio_analysis'
  | 'research'
  | 'quantitative_research'
  | 'audit'
  | 'risk_analysis';

interface TaskModeMeta {
  id: TaskModeId;
  label: string;
  risk: 'LOW' | 'MEDIUM' | 'HIGH';
  tools: string[];
  defaultPrompt: string;
}

const TASK_MODES: TaskModeMeta[] = [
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

const KEY = 'ofinance_gateway_profiles_v1';

function getAuthHeaders(includeJson = false): Record<string, string> {
  const headers: Record<string, string> = {};
  if (includeJson) headers['Content-Type'] = 'application/json';
  try {
    const desktopToken = typeof window !== 'undefined' ? (window as any).ofinanceDesktop?.getApiToken?.() : null;
    const storedToken = typeof window !== 'undefined' && window.localStorage ? window.localStorage.getItem('ofinance_api_token') : null;
    const token = desktopToken || storedToken;
    if (token) headers['Authorization'] = `Bearer ${token}`;
  } catch {
    // ignore storage errors
  }
  return headers;
}

export const AgentCenterPage: React.FC = () => {
  const [list, setList] = useState<SavedGatewayProfile[]>([]);
  const [editId, setEditId] = useState<string | null>(null);
  const [name, setName] = useState('主力网关');
  const [baseUrl, setBaseUrl] = useState('https://railways.astana.qzz.io/v1');
  const [modelId, setModelId] = useState('auto');
  const [apiKey, setApiKey] = useState('');
  const [models, setModels] = useState<string[]>([]);
  const [msg, setMsg] = useState('');

  const [activeMode, setActiveMode] = useState<TaskModeId>('portfolio_analysis');
  const [prompt, setPrompt] = useState(TASK_MODES[0].defaultPrompt);
  const [toolSteps, setToolSteps] = useState<ToolStepItem[]>([]);
  const [approvalRequired, setApprovalRequired] = useState(false);
  const [runtimeSummary, setRuntimeSummary] = useState('');
  const [out, setOut] = useState('');
  const [busy, setBusy] = useState(false);
  const [harnessModels, setHarnessModels] = useState<HarnessModelHealth[]>([]);

  const saveList = (arr: SavedGatewayProfile[]) => {
    setList(arr);
    try {
      localStorage.setItem(KEY, JSON.stringify(arr));
    } catch {
      // ignore storage errors
    }
  };

  const refreshHarnessHealth = useCallback(
    async (spec?: string) => {
      try {
        const targetSpec = spec ?? modelId ?? 'auto';
        const r = await fetch(`/api/v1/horizon/harness-health?models=${encodeURIComponent(targetSpec)}`, {
          headers: getAuthHeaders(),
        });
        if (r.ok) {
          const d = await r.json();
          if (Array.isArray(d.models)) {
            setHarnessModels(d.models);
          }
        }
      } catch {
        // ignore offline telemetry fetch error
      }
    },
    [modelId]
  );

  useEffect(() => {
    try {
      const arr: SavedGatewayProfile[] = JSON.parse(localStorage.getItem(KEY) || '[]');
      setList(arr);
      const act = arr.find((x) => x.isActive) || arr[0];
      if (act) {
        setName(act.name);
        setBaseUrl(act.baseUrl);
        setModelId(act.modelId);
        setApiKey(act.apiKey);
        refreshHarnessHealth(act.modelId);
      } else {
        refreshHarnessHealth('auto');
      }
    } catch {
      refreshHarnessHealth('auto');
    }
  }, [refreshHarnessHealth]);

  const onSave = async () => {
    if (!baseUrl.trim()) {
      setMsg('请填 Base URL');
      return;
    }
    const id = editId || 'gw-' + Date.now();
    const item: SavedGatewayProfile = {
      id,
      name: name || '网关',
      baseUrl: baseUrl.trim(),
      modelId: modelId.trim() || 'auto',
      apiKey: apiKey.trim(),
      isActive: true,
    };
    const next = list.some((x) => x.id === id)
      ? list.map((x) => (x.id === id ? item : { ...x, isActive: false }))
      : [...list.map((x) => ({ ...x, isActive: false })), item];
    saveList(next);
    setEditId(null);
    await fetch('/api/v1/assistant/config', {
      method: 'POST',
      headers: getAuthHeaders(true),
      body: JSON.stringify({
        provider: 'openai_compatible',
        model_name: item.modelId,
        base_url: item.baseUrl,
        api_key: item.apiKey,
      }),
    }).catch(() => {});
    refreshHarnessHealth(item.modelId);
    setMsg('✓ 已保存并激活: ' + item.name + ' (' + item.modelId + ')');
  };

  const onGatewayAction = async (act: 'probe' | 'models') => {
    setMsg('正在请求网关...');
    try {
      const r = await fetch('/api/v1/horizon/live-llm-action', {
        method: 'POST',
        headers: getAuthHeaders(true),
        body: JSON.stringify({
          action: act,
          base_url: baseUrl.trim(),
          api_key: apiKey.trim(),
          model: modelId.trim() || 'auto',
        }),
      });
      const d = await r.json();
      if (d.harness_health?.models) {
        setHarnessModels(d.harness_health.models);
      }
      if (d.ok) {
        if (d.models?.length) setModels(d.models);
        setMsg('✓ 网关连通正常');
      } else {
        setMsg('✗ ' + (d.error || d.detail || '请求失败'));
      }
    } catch (e) {
      setMsg('异常: ' + String(e));
    }
  };

  const onRunTask = async () => {
    setBusy(true);
    setMsg(`正在执行 [${activeMode}] 确定性账本工具链与 LLM 推演...`);
    try {
      let toolContextText = '';
      let latestSummary = '';
      try {
        const runResp = await fetch('/api/v1/assistant/run', {
          method: 'POST',
          headers: getAuthHeaders(true),
          body: JSON.stringify({
            task_mode: activeMode,
            prompt,
            base_currency: 'USD',
            confidence_threshold: 0.85,
          }),
        });
        if (runResp.ok) {
          const runData = await runResp.json();
          const steps: ToolStepItem[] = Array.isArray(runData.tool_steps) ? runData.tool_steps : [];
          setToolSteps(steps);
          setApprovalRequired(Boolean(runData.requires_human_approval));
          latestSummary = runData.message || '';
          setRuntimeSummary(latestSummary);
          toolContextText = steps
            .map((s) => `[Step ${s.step_number} ${s.tool_name} (${s.duration_ms}ms)]: ${s.finding}`)
            .join('\n');
        }
      } catch {
        // continue to live LLM action even if local DB session is unavailable
      }

      const enrichedPrompt = [
        `【任务模式】: ${activeMode}`,
        `【用户指令】: ${prompt}`,
        toolContextText ? `【Beancount 确定性工具执行结果】:\n${toolContextText}` : '',
      ]
        .filter(Boolean)
        .join('\n\n');

      const r = await fetch('/api/v1/horizon/live-llm-action', {
        method: 'POST',
        headers: getAuthHeaders(true),
        body: JSON.stringify({
          action: 'impact',
          base_url: baseUrl.trim(),
          api_key: apiKey.trim(),
          model: modelId.trim() || 'auto',
          prompt_context: enrichedPrompt,
        }),
      });
      const d = await r.json();
      if (d.harness_health?.models) {
        setHarnessModels(d.harness_health.models);
      }
      if (d.ok) {
        setOut(d.content);
        setMsg(`✓ [${activeMode}] 执行完成 (模型: ${d.model_used})`);
      } else {
        const summaryText = latestSummary || runtimeSummary;
        const errText = d.error || d.detail || '未知错误';
        setOut(
          summaryText
            ? `【确定性账本工具链已完成，网关 LLM 未就绪 (${errText})】\n\n${summaryText}`
            : '错误: ' + errText
        );
        setMsg('✗ ' + errText);
      }
    } catch (e) {
      setMsg('异常: ' + String(e));
    } finally {
      setBusy(false);
    }
  };

  const currentModeMeta = TASK_MODES.find((m) => m.id === activeMode) || TASK_MODES[0];

  return (
    <div className="space-y-4 max-w-5xl mx-auto p-2 text-xs text-slate-800 dark:text-slate-200">
      {/* Section 1: API Gateway & Model Rotation CRUD */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="font-bold text-sm flex items-center gap-2 text-slate-900 dark:text-white">
            <Cpu className="w-4 h-4 text-blue-500" />
            1. API 网关与轮转模型管理（支持逗号分隔多模型 MAB 自适应轮转）
          </div>
          <button
            type="button"
            onClick={() => refreshHarnessHealth(modelId)}
            className="px-2.5 py-1 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded text-[11px] flex items-center gap-1 text-slate-700 dark:text-slate-300"
          >
            <RefreshCw className="w-3 h-3" /> 刷新熔断器状态
          </button>
        </div>

        {list.map((p) => (
          <div
            key={p.id}
            className="flex items-center justify-between bg-slate-50 dark:bg-slate-950 p-2.5 rounded border border-slate-200 dark:border-slate-800"
          >
            <span>
              {p.isActive ? '🟢 ' : '⚪ '}
              <b>{p.name}</b> | <span className="font-mono text-slate-500 dark:text-slate-400">{p.baseUrl}</span> |{' '}
              <b className="text-amber-600 dark:text-amber-300 font-mono">Model: {p.modelId}</b>
            </span>
            <div className="flex gap-2">
              {!p.isActive && (
                <button
                  type="button"
                  onClick={() => {
                    saveList(list.map((x) => ({ ...x, isActive: x.id === p.id })));
                    setName(p.name);
                    setBaseUrl(p.baseUrl);
                    setModelId(p.modelId);
                    setApiKey(p.apiKey);
                    refreshHarnessHealth(p.modelId);
                  }}
                  className="px-2 py-0.5 bg-emerald-600 text-white rounded"
                >
                  激活
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  setEditId(p.id);
                  setName(p.name);
                  setBaseUrl(p.baseUrl);
                  setModelId(p.modelId);
                  setApiKey(p.apiKey);
                }}
                className="px-2 py-0.5 bg-slate-200 dark:bg-slate-700 rounded"
              >
                编辑
              </button>
              <button
                type="button"
                onClick={() => saveList(list.filter((x) => x.id !== p.id))}
                className="px-2 py-0.5 bg-rose-600 dark:bg-rose-800 text-white rounded"
              >
                删除
              </button>
            </div>
          </div>
        ))}

        <div className="grid grid-cols-1 md:grid-cols-4 gap-2">
          <input
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="备注名"
            className="bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded p-2"
          />
          <input
            value={baseUrl}
            onChange={(e) => setBaseUrl(e.target.value)}
            placeholder="Base URL"
            className="bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded p-2 font-mono"
          />
          <input
            value={modelId}
            onChange={(e) => setModelId(e.target.value)}
            placeholder="轮转模型 ID (可逗号分隔多个)"
            className="bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded p-2 font-mono text-amber-600 dark:text-amber-300"
          />
          <input
            type="password"
            value={apiKey}
            onChange={(e) => setApiKey(e.target.value)}
            placeholder="API Key (sk-...)"
            className="bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded p-2 font-mono"
          />
        </div>

        {models.length > 0 && (
          <div className="flex flex-wrap gap-1">
            {models.map((m) => (
              <button
                key={m}
                type="button"
                onClick={() =>
                  setModelId((prev) =>
                    prev && prev !== 'auto' && !prev.split(',').includes(m) ? `${prev},${m}` : m
                  )
                }
                className="px-2 py-0.5 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded font-mono text-blue-600 dark:text-blue-300"
              >
                + {m}
              </button>
            ))}
          </div>
        )}

        <div className="flex flex-wrap gap-2 items-center">
          <button
            type="button"
            onClick={() => onGatewayAction('probe')}
            className="px-3 py-1.5 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded"
          >
            测试连通
          </button>
          <button
            type="button"
            onClick={() => onGatewayAction('models')}
            className="px-3 py-1.5 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-blue-600 dark:text-blue-300 rounded"
          >
            拉取模型列表
          </button>
          <button
            type="button"
            onClick={onSave}
            className="px-4 py-1.5 bg-blue-600 hover:bg-blue-500 text-white font-bold rounded"
          >
            保存并激活
          </button>
          <span className="text-emerald-600 dark:text-emerald-400">{msg}</span>
        </div>

        {/* HelixHarness 3-State Circuit Breaker & MAB Dynamic Weights Telemetry */}
        {harnessModels.length > 0 && (
          <div className="bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg p-3 space-y-2">
            <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400">
              <span className="flex items-center gap-1.5 font-semibold text-slate-700 dark:text-slate-300">
                <Activity className="w-3.5 h-3.5 text-emerald-500" />
                HelixHarness 三态熔断器 & Multi-Armed-Bandit (Decayed Beta-Bernoulli) 动态权重
              </span>
              <span className="font-mono">冷却窗口: 120s | 衰减因子 γ=0.95</span>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-2">
              {harnessModels.map((hm) => {
                const stateBadge =
                  hm.circuit_state === 'closed'
                    ? '🟢 CLOSED'
                    : hm.circuit_state === 'half_open'
                    ? '🟡 HALF-OPEN'
                    : `🔴 OPEN (${hm.cooldown_remaining_sec}s)`;
                return (
                  <div
                    key={hm.model}
                    className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded p-2 flex flex-col justify-between gap-1 font-mono text-[11px]"
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-slate-800 dark:text-slate-200 truncate">{hm.model}</span>
                      <span className="text-[10px] px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
                        {stateBadge}
                      </span>
                    </div>
                    <div className="flex items-center justify-between text-slate-500 dark:text-slate-400 text-[10px]">
                      <span>MAB 权重: <b className="text-emerald-600 dark:text-emerald-300">{hm.weight_pct}%</b></span>
                      <span>α={hm.alpha} / β={hm.beta}</span>
                      <span>EMA: {hm.ema_latency_ms}ms</span>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>

      {/* Section 2: 6 Authoritative Financial Task Modes & Beancount Tool Execution Bench */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="font-bold text-sm flex items-center gap-2 text-slate-900 dark:text-white">
            <ShieldCheck className="w-4 h-4 text-emerald-500" />
            2. 六大投研/财务任务模式与 Beancount 确定性工具链执行台
          </div>
          <span className="text-[11px] font-mono text-slate-500 dark:text-slate-400">
            Confidence Gate 阈值: 0.85 | 借贷守恒门禁: Active
          </span>
        </div>

        <div className="grid grid-cols-2 md:grid-cols-3 gap-2">
          {TASK_MODES.map((m) => {
            const selected = m.id === activeMode;
            const riskBadge =
              m.risk === 'HIGH'
                ? 'text-rose-600 dark:text-rose-300 border-rose-500/40 bg-rose-500/10'
                : m.risk === 'MEDIUM'
                ? 'text-amber-600 dark:text-amber-300 border-amber-500/40 bg-amber-500/10'
                : 'text-emerald-600 dark:text-emerald-300 border-emerald-500/40 bg-emerald-500/10';
            return (
              <button
                key={m.id}
                type="button"
                onClick={() => {
                  setActiveMode(m.id);
                  setPrompt(m.defaultPrompt);
                }}
                className={`p-2.5 rounded-lg border text-left transition flex flex-col justify-between gap-1.5 ${
                  selected
                    ? 'bg-blue-600/10 border-blue-500 text-slate-900 dark:text-slate-100'
                    : 'bg-slate-50 dark:bg-slate-950 border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                }`}
              >
                <div className="flex items-center justify-between gap-1">
                  <span className="font-bold text-xs">{m.label}</span>
                  <span className={`text-[10px] font-mono px-1.5 py-0.5 rounded border ${riskBadge}`}>
                    {m.risk}
                  </span>
                </div>
                <div className="flex flex-wrap gap-1">
                  {m.tools.map((tool) => (
                    <span
                      key={tool}
                      className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-800"
                    >
                      {tool}
                    </span>
                  ))}
                </div>
              </button>
            );
          })}
        </div>

        <div className="flex gap-2">
          <input
            value={prompt}
            onChange={(e) => setPrompt(e.target.value)}
            placeholder={`[${currentModeMeta.label}] 输入投研或记账指令...`}
            className="flex-1 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded p-2.5 text-xs text-slate-900 dark:text-slate-100"
          />
          <button
            type="button"
            disabled={busy}
            onClick={onRunTask}
            className="px-4 py-2 bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white font-bold rounded flex items-center gap-1.5 shrink-0"
          >
            <Play className="w-3.5 h-3.5" /> 立即执行
          </button>
        </div>

        {toolSteps.length > 0 && (
          <div className="bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg p-3 space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-bold text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
                <Terminal className="w-3.5 h-3.5 text-blue-500" />
                确定性工具调用时间线 ({activeMode} 模式白名单校验通过)
              </span>
              {approvalRequired ? (
                <span className="text-[11px] text-amber-500 flex items-center gap-1">
                  <AlertTriangle className="w-3.5 h-3.5" /> 已触发 HITL 人工审批门禁
                </span>
              ) : (
                <span className="text-[11px] text-emerald-500 flex items-center gap-1">
                  <CheckCircle2 className="w-3.5 h-3.5" /> 借贷守恒与权限门禁通过
                </span>
              )}
            </div>
            <div className="space-y-1.5">
              {toolSteps.map((step) => (
                <div
                  key={step.step_number}
                  className="bg-white dark:bg-slate-900/90 border border-slate-200 dark:border-slate-800 rounded p-2 flex flex-col gap-0.5 font-mono text-[11px]"
                >
                  <div className="flex items-center justify-between text-slate-700 dark:text-slate-300">
                    <span>
                      <b>#{step.step_number}</b> <span className="text-blue-500">{step.tool_name}</span>{' '}
                      <span className="text-slate-400">({step.call_signature})</span>
                    </span>
                    <span className="text-emerald-500">
                      {step.status} · {step.duration_ms}ms
                    </span>
                  </div>
                  <div className="text-slate-500 dark:text-slate-400 text-[11px]">{step.finding}</div>
                </div>
              ))}
            </div>
          </div>
        )}

        {out && (
          <div className="bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg p-3.5 whitespace-pre-wrap leading-relaxed text-xs text-slate-800 dark:text-slate-200">
            {out}
          </div>
        )}
      </div>
    </div>
  );
};

export default AgentCenterPage;

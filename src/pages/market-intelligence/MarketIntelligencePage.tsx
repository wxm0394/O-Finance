import React, { useState, useEffect, useCallback } from 'react';
import {
  Sparkles,
  RefreshCw,
  TrendingUp,
  Search,
  Target,
  ShieldAlert,
  Calendar,
  Activity,
  Layers,
} from 'lucide-react';
import type { SavedGatewayProfile } from '../agent-center/AgentCenterPage';

const KEY_STORE = 'ofinance_gateway_profiles_v1';

interface ConsensusVotes {
  trend_ma: string;
  momentum_rsi: string;
  volume_flow: string;
  fundamental: string;
}

interface ConsensusStrip {
  overall: string;
  score: number;
  bull_votes: number;
  neutral_votes: number;
  bear_votes: number;
  votes: ConsensusVotes;
}

interface SniperPoints {
  currency: string;
  current_price: number;
  ideal_buy: number;
  secondary_buy: number;
  stop_loss: number;
  take_profit: number;
  position_advice: string;
}

interface PortfolioContext {
  account: string;
  holdings_shares: number;
  portfolio_weight_pct: number;
  ex_dividend_date: string;
}

interface DailyAnalysisReport {
  id: string;
  date: string;
  symbol?: string;
  name_zh?: string;
  pinyin_initials?: string;
  search_tokens?: string[];
  title: string;
  category: string;
  summary: string;
  sentiment: string;
  consensus_strip?: ConsensusStrip;
  sniper_points?: SniperPoints;
  portfolio_context?: PortfolioContext;
}

const currencyPrefix = (curr?: string): string => {
  if (curr === 'CNY') return '¥';
  if (curr === 'EUR') return '€';
  if (curr === 'GBP') return '£';
  return '$';
};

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

export const MarketIntelligencePage: React.FC = () => {
  const [gw, setGw] = useState({
    baseUrl: 'https://railways.astana.qzz.io/v1',
    modelId: 'auto',
    apiKey: '',
  });
  const [busy, setBusy] = useState(false);
  const [briefing, setBriefing] = useState('');
  const [impact, setImpact] = useState('');
  const [ledgerSlice, setLedgerSlice] = useState('');
  const [status, setStatus] = useState('就绪');

  const [reports, setReports] = useState<DailyAnalysisReport[]>([]);
  const [connectorState, setConnectorState] = useState<string>('probing');
  const [searchQuery, setSearchQuery] = useState('');
  const [loadingReports, setLoadingReports] = useState(false);

  useEffect(() => {
    try {
      const raw = localStorage.getItem(KEY_STORE);
      if (raw) {
        const arr: SavedGatewayProfile[] = JSON.parse(raw);
        const act = arr.find((x) => x.isActive) || arr[0];
        if (act) {
          setGw({
            baseUrl: act.baseUrl,
            modelId: act.modelId || 'auto',
            apiKey: act.apiKey,
          });
        }
      }
    } catch {
      // ignore localStorage parse errors
    }
  }, []);

  const loadSniperReports = useCallback(async (q: string = '') => {
    setLoadingReports(true);
    try {
      const url = q.trim()
        ? `/api/v1/market-intelligence/reports?query=${encodeURIComponent(q.trim())}`
        : '/api/v1/market-intelligence/reports';
      const resp = await fetch(url, { headers: getAuthHeaders() });
      if (resp.ok) {
        const data = await resp.json();
        setReports(Array.isArray(data.reports) ? data.reports : []);
        setConnectorState(data.status || 'not_connected');
      }
    } catch {
      // keep existing reports on transient error
    } finally {
      setLoadingReports(false);
    }
  }, []);

  useEffect(() => {
    loadSniperReports('');
  }, [loadSniperReports]);

  const run = async (act: 'briefing' | 'impact', extraContext?: string) => {
    setBusy(true);
    setStatus(
      act === 'briefing'
        ? '正在抓取实时资讯并生成今日简报...'
        : '正在读取 Beancount 账本切片并推演持仓影响...'
    );
    try {
      const combinedContext = [briefing, extraContext].filter(Boolean).join('\n\n');
      const r = await fetch('/api/v1/horizon/live-llm-action', {
        method: 'POST',
        headers: getAuthHeaders(true),
        body: JSON.stringify({
          action: act,
          base_url: gw.baseUrl,
          api_key: gw.apiKey,
          model: gw.modelId,
          prompt_context: combinedContext,
        }),
      });
      const d = await r.json();
      if (d.ledger_summary) {
        setLedgerSlice(d.ledger_summary);
      }
      if (d.ok && d.content) {
        if (act === 'briefing') setBriefing(d.content);
        else setImpact(d.content);
        setStatus('✓ 执行完成 (模型: ' + d.model_used + ')');
      } else {
        setStatus('✗ 错误: ' + (d.error || d.detail || '请先在 AI 助手中心保存网关配置'));
      }
    } catch (e) {
      setStatus('✗ 异常: ' + String(e));
    } finally {
      setBusy(false);
    }
  };

  const injectSniperCardToImpact = (rep: DailyAnalysisReport) => {
    const sp = rep.sniper_points;
    const cs = rep.consensus_strip;
    const pc = rep.portfolio_context;
    const pfx = currencyPrefix(sp?.currency);
    const snippet = [
      `【标的狙击卡片: ${rep.symbol || rep.id} ${rep.name_zh || ''}】`,
      cs
        ? `多策略共识: ${cs.overall} (得分 ${cs.score}/100) | 趋势:${cs.votes.trend_ma} | 动量:${cs.votes.momentum_rsi} | 量价:${cs.votes.volume_flow} | 基本面:${cs.votes.fundamental}`
        : '',
      sp
        ? `狙击点位 (${sp.currency}): 现价 ${pfx}${sp.current_price} | 理想买点 ${pfx}${sp.ideal_buy} | 次级买点 ${pfx}${sp.secondary_buy} | 刚性止损 ${pfx}${sp.stop_loss} | 止盈目标 ${pfx}${sp.take_profit}`
        : '',
      pc
        ? `Beancount 账户: ${pc.account} | 持仓 ${pc.holdings_shares} 股 (占比 ${pc.portfolio_weight_pct}%) | 除权除息日: ${pc.ex_dividend_date}`
        : '',
      `策略建议: ${sp?.position_advice || rep.summary}`,
    ]
      .filter(Boolean)
      .join('\n');
    run('impact', snippet);
  };

  return (
    <div className="space-y-5 max-w-6xl mx-auto p-2">
      {/* Header & Horizon Live LLM Action Controls */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-base font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
            每日科技/金融简报 & 狙击点位推演台
            <span className="text-[11px] font-mono px-2 py-0.5 rounded bg-blue-600/10 text-blue-600 dark:text-blue-300 border border-blue-500/30">
              daily_stock_analysis v3.36.0 Synced
            </span>
          </h1>
          <p className="text-xs font-mono text-slate-500 dark:text-slate-400 mt-1">
            网关: {gw.baseUrl} | 模型: {gw.modelId} | 状态:{' '}
            <span className="text-emerald-600 dark:text-emerald-400">{status}</span>
          </p>
          {ledgerSlice && (
            <p className="text-[11px] font-mono text-slate-500 dark:text-slate-400 mt-1 bg-slate-50 dark:bg-slate-950/80 px-2.5 py-1 rounded border border-slate-200 dark:border-slate-800">
              {ledgerSlice}
            </p>
          )}
        </div>
        <div className="flex gap-2">
          <button
            type="button"
            disabled={busy}
            onClick={() => run('briefing')}
            className="px-4 py-2 rounded bg-blue-600 hover:bg-blue-500 disabled:opacity-50 text-xs font-semibold text-white flex items-center gap-1.5"
          >
            <RefreshCw className="w-3.5 h-3.5" /> 1. 立即刷今日简报
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={() => run('impact')}
            className="px-4 py-2 rounded bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-xs font-semibold text-white flex items-center gap-1.5"
          >
            <TrendingUp className="w-3.5 h-3.5" /> 2. 结合持仓推演影响
          </button>
        </div>
      </div>

      {/* Top 2 Panels: Horizon Briefing & Beancount Portfolio Impact */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-2">
          <h2 className="text-sm font-bold text-slate-900 dark:text-slate-100 flex items-center gap-1.5 border-b border-slate-200 dark:border-slate-800 pb-2">
            <Sparkles className="w-4 h-4 text-blue-500" /> 今日科技与金融简报 (Horizon)
          </h2>
          <div className="text-xs text-slate-700 dark:text-slate-200 whitespace-pre-wrap leading-relaxed min-h-[240px]">
            {briefing || '点击上方「1. 立即刷今日简报」实时拉取并生成。'}
          </div>
        </div>
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-2">
          <h2 className="text-sm font-bold text-slate-900 dark:text-slate-100 flex items-center gap-1.5 border-b border-slate-200 dark:border-slate-800 pb-2">
            <TrendingUp className="w-4 h-4 text-emerald-500" /> Beancount 持仓影响推演 (HelixHarness)
          </h2>
          <div className="text-xs text-slate-700 dark:text-slate-200 whitespace-pre-wrap leading-relaxed min-h-[240px]">
            {impact ||
              '点击上方「2. 结合持仓推演影响」或下方个股卡片「带入持仓推演」，结合本地账本持仓、除息日历与狙击点位输出风控建议。'}
          </div>
        </div>
      </div>

      {/* Bottom Section: daily_stock_analysis v3.36.0 Multi-Strategy Consensus & Sniper Cards */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 dark:border-slate-800 pb-3">
          <div>
            <h2 className="text-sm font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
              <Target className="w-4 h-4 text-amber-500" />
              多策略共识条与精确狙击点位看板 (Sniper Action Cards)
              <span className="text-[11px] font-mono px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
                {connectorState === 'connected'
                  ? '🟢 127.0.0.1:8090 Live Connected'
                  : '🛡️ v3.36.0 Embedded Loopback Engine'}
              </span>
            </h2>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
              支持股票代码、中文名称与拼音首字母检索（如：输入 <code className="text-amber-600 dark:text-amber-300">zsyh</code> 匹配招商银行、输入{' '}
              <code className="text-amber-600 dark:text-amber-300">ywd</code> 匹配英伟达 NVDA、输入 <code className="text-amber-600 dark:text-amber-300">asm</code> 匹配阿斯麦 ASML）
            </p>
          </div>

          <div className="flex items-center gap-2">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-2.5" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => {
                  const val = e.target.value;
                  setSearchQuery(val);
                  loadSniperReports(val);
                }}
                placeholder="代码 / 中文名 / 拼音 (zsyh, NVDA...)"
                className="bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg pl-8 pr-3 py-1.5 text-xs text-slate-900 dark:text-slate-100 w-64 focus:outline-none focus:border-blue-500"
              />
            </div>
            {searchQuery && (
              <button
                type="button"
                onClick={() => {
                  setSearchQuery('');
                  loadSniperReports('');
                }}
                className="px-2.5 py-1.5 rounded bg-slate-100 dark:bg-slate-800 text-xs text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700"
              >
                重置
              </button>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
          <span className="text-slate-500 dark:text-slate-400 mr-1">快捷筛选:</span>
          {[
            { label: '全部持仓标的', q: '' },
            { label: 'NVDA 英伟达 (ywd)', q: 'ywd' },
            { label: 'VOO 标普500', q: 'VOO' },
            { label: '600036.SH 招商银行 (zsyh)', q: 'zsyh' },
            { label: 'MSFT 微软 (wr)', q: 'wr' },
            { label: 'ASML 阿斯麦 (asm)', q: 'asm' },
            { label: 'AAPL 苹果 (pg)', q: 'pg' },
          ].map((tag) => (
            <button
              key={tag.label}
              type="button"
              onClick={() => {
                setSearchQuery(tag.q);
                loadSniperReports(tag.q);
              }}
              className={`px-2.5 py-1 rounded border font-mono transition ${
                searchQuery === tag.q
                  ? 'bg-blue-600/20 border-blue-500 text-blue-700 dark:text-blue-200'
                  : 'bg-slate-50 dark:bg-slate-950 border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
              }`}
            >
              {tag.label}
            </button>
          ))}
        </div>

        {loadingReports ? (
          <div className="text-xs text-slate-400 py-8 text-center">正在检索多策略共识与狙击点位...</div>
        ) : reports.length === 0 ? (
          <div className="text-xs text-slate-400 py-8 text-center">
            未找到匹配「{searchQuery}」的标的，请尝试其他代码或拼音缩写。
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {reports.map((rep) => {
              const cs = rep.consensus_strip;
              const sp = rep.sniper_points;
              const pc = rep.portfolio_context;
              const pfx = currencyPrefix(sp?.currency);
              const badgeColor =
                cs?.overall === '强烈看多'
                  ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/40'
                  : cs?.overall === '看多'
                  ? 'bg-blue-500/15 text-blue-700 dark:text-blue-300 border-blue-500/40'
                  : 'bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/40';

              return (
                <div
                  key={rep.id}
                  className="bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-3 flex flex-col justify-between"
                >
                  <div className="space-y-2.5">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="text-sm font-bold font-mono text-slate-900 dark:text-slate-100">
                            {rep.symbol || rep.id}
                          </span>
                          {rep.name_zh && (
                            <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">{rep.name_zh}</span>
                          )}
                          {rep.pinyin_initials && (
                            <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-white dark:bg-slate-900 text-slate-500 dark:text-slate-400 border border-slate-200 dark:border-slate-800">
                              {rep.pinyin_initials}
                            </span>
                          )}
                        </div>
                        <p className="text-xs text-slate-600 dark:text-slate-300 font-medium mt-0.5">{rep.title}</p>
                      </div>
                      {cs && (
                        <div className={`px-2.5 py-1 rounded-lg border text-xs font-bold shrink-0 ${badgeColor}`}>
                          {cs.overall} · {cs.score}分
                        </div>
                      )}
                    </div>

                    {cs && (
                      <div className="bg-white dark:bg-slate-900/90 border border-slate-200 dark:border-slate-800/80 rounded-lg p-2.5 space-y-1.5">
                        <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400">
                          <span className="flex items-center gap-1 font-semibold text-slate-700 dark:text-slate-300">
                            <Layers className="w-3.5 h-3.5 text-blue-500" /> 四维策略共识投票
                          </span>
                          <span className="font-mono">
                            多头 {cs.bull_votes} 票 / 中性 {cs.neutral_votes} 票 / 空头 {cs.bear_votes} 票
                          </span>
                        </div>
                        <div className="grid grid-cols-2 gap-1.5 text-[11px]">
                          <div className="bg-slate-50 dark:bg-slate-950 px-2 py-1 rounded border border-slate-200 dark:border-slate-800/80">
                            <span className="text-slate-400">趋势: </span>
                            <span className="text-slate-800 dark:text-slate-200">{cs.votes.trend_ma}</span>
                          </div>
                          <div className="bg-slate-50 dark:bg-slate-950 px-2 py-1 rounded border border-slate-200 dark:border-slate-800/80">
                            <span className="text-slate-400">动量: </span>
                            <span className="text-slate-800 dark:text-slate-200">{cs.votes.momentum_rsi}</span>
                          </div>
                          <div className="bg-slate-50 dark:bg-slate-950 px-2 py-1 rounded border border-slate-200 dark:border-slate-800/80">
                            <span className="text-slate-400">量价: </span>
                            <span className="text-slate-800 dark:text-slate-200">{cs.votes.volume_flow}</span>
                          </div>
                          <div className="bg-slate-50 dark:bg-slate-950 px-2 py-1 rounded border border-slate-200 dark:border-slate-800/80">
                            <span className="text-slate-400">基本面: </span>
                            <span className="text-slate-800 dark:text-slate-200">{cs.votes.fundamental}</span>
                          </div>
                        </div>
                      </div>
                    )}

                    {sp && (
                      <div className="grid grid-cols-5 gap-1.5 text-center font-mono text-xs tabular-nums">
                        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded p-2">
                          <div className="text-[10px] text-slate-400">当前价 ({sp.currency})</div>
                          <div className="font-bold text-slate-900 dark:text-slate-100 mt-0.5">
                            {pfx}
                            {sp.current_price.toFixed(2)}
                          </div>
                        </div>
                        <div className="bg-emerald-500/10 border border-emerald-500/30 rounded p-2">
                          <div className="text-[10px] text-emerald-600 dark:text-emerald-400">🎯 理想买点</div>
                          <div className="font-bold text-emerald-700 dark:text-emerald-300 mt-0.5">
                            {pfx}
                            {sp.ideal_buy.toFixed(2)}
                          </div>
                        </div>
                        <div className="bg-blue-500/10 border border-blue-500/30 rounded p-2">
                          <div className="text-[10px] text-blue-600 dark:text-blue-400">🛡️ 次级买点</div>
                          <div className="font-bold text-blue-700 dark:text-blue-300 mt-0.5">
                            {pfx}
                            {sp.secondary_buy.toFixed(2)}
                          </div>
                        </div>
                        <div className="bg-rose-500/10 border border-rose-500/30 rounded p-2">
                          <div className="text-[10px] text-rose-600 dark:text-rose-400">🚨 刚性止损</div>
                          <div className="font-bold text-rose-700 dark:text-rose-300 mt-0.5">
                            {pfx}
                            {sp.stop_loss.toFixed(2)}
                          </div>
                        </div>
                        <div className="bg-amber-500/10 border border-amber-500/30 rounded p-2">
                          <div className="text-[10px] text-amber-600 dark:text-amber-400">💰 止盈目标</div>
                          <div className="font-bold text-amber-700 dark:text-amber-300 mt-0.5">
                            {pfx}
                            {sp.take_profit.toFixed(2)}
                          </div>
                        </div>
                      </div>
                    )}

                    <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                      {sp ? sp.position_advice : rep.summary}
                    </p>
                  </div>

                  <div className="pt-2 border-t border-slate-200 dark:border-slate-800/80 flex flex-wrap items-center justify-between gap-2 text-[11px]">
                    {pc ? (
                      <div className="flex flex-wrap items-center gap-3 text-slate-500 dark:text-slate-400 font-mono">
                        <span className="flex items-center gap-1">
                          <Activity className="w-3.5 h-3.5 text-emerald-500" />
                          {pc.account}: {pc.holdings_shares}股 ({pc.portfolio_weight_pct}%)
                        </span>
                        <span className="flex items-center gap-1 text-amber-600 dark:text-amber-300/90">
                          <Calendar className="w-3.5 h-3.5" />
                          除息: {pc.ex_dividend_date}
                        </span>
                      </div>
                    ) : (
                      <span className="text-slate-400">{rep.category}</span>
                    )}

                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => injectSniperCardToImpact(rep)}
                      className="px-2.5 py-1 rounded bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white font-semibold flex items-center gap-1"
                    >
                      <ShieldAlert className="w-3 h-3" /> 带入持仓推演
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};

export default MarketIntelligencePage;

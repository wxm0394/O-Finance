import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useOFinance } from '../../app/providers/OFinanceContext';
import { formatCurrency, formatPercent } from '../../utils/finance';
import { ResearchReportItem } from '../../types';
import { Globe, FileText, Calendar, Link2, Eye, X, ShieldCheck, Terminal, Settings, Play, Cpu, Layers, Sparkles, AlertCircle } from 'lucide-react';
import { useI18n } from '../../i18n';
import { HorizonService, HorizonStatus, HorizonBriefing, AssistantService } from '../../services';

const INDICES_SNAPSHOT = [
  { name: 'S&P 500 (SPX)', value: '5,892.45', changePct: +0.68, region: 'US' },
  { name: 'NASDAQ-100 (NDX)', value: '20,640.10', changePct: +1.14, region: 'US' },
  { name: 'FTSE 100 (UKX)', value: '8,284.20', changePct: -0.18, region: 'UK' },
  { name: 'DAX 40 (GDAXI)', value: '19,412.80', changePct: +0.52, region: 'EU' },
  { name: 'US 10Y Treasury Yield', value: '4.24%', changePct: -0.03, region: 'Rates' },
  { name: 'Gold Spot (XAU/USD)', value: '$2,748.50', changePct: +0.41, region: 'Commodities' },
];

export const MarketIntelligencePage: React.FC = () => {
  const { t, locale, l } = useI18n();
  const navigate = useNavigate();
  const {
    watchlist,
    researchReports,
    economicCalendar,
    settings,
    showToast,
    holdings,
    accounts,
  } = useOFinance();

  const [selectedReport, setSelectedReport] = useState<ResearchReportItem | null>(null);
  const [categoryFilter, setCategoryFilter] = useState<string>('ALL');

  // Horizon Workstation States
  const [horizonStatus, setHorizonStatus] = useState<HorizonStatus | null>(null);
  const [briefings, setBriefings] = useState<HorizonBriefing[]>([]);
  const [activeBriefing, setActiveBriefing] = useState<HorizonBriefing | null>(null);
  const [briefingCategoryFilter, setBriefingCategoryFilter] = useState<'ALL' | 'tech' | 'finance'>('ALL');
  const [isConfigOpen, setIsConfigOpen] = useState(false);
  const [isRunning, setIsRunning] = useState(false);
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [analysisResult, setAnalysisResult] = useState<string | null>(null);

  // Filter Toggles (Pure Source & Proxy Filter Drawer)
  const [httpProxy, setHttpProxy] = useState('http://127.0.0.1:7897');
  const [sources, setSources] = useState({
    hackernews: true,
    reddit_localllama: true,
    reddit_algotrading: true,
    github_trending: true,
    finance_rss: true,
    openbb_equities: true,
  });

  const loadHorizonData = async () => {
    try {
      const statusRes = await HorizonService.getStatus();
      setHorizonStatus(statusRes);
      if (statusRes.config) {
        setHttpProxy(statusRes.config.http_proxy || 'http://127.0.0.1:7897');
      }

      const briefingsRes = await HorizonService.getBriefings();
      setBriefings(briefingsRes);
      if (briefingsRes.length > 0) {
        setActiveBriefing(briefingsRes[0]);
      }
    } catch (err) {
      console.error('Failed to load Horizon data', err);
    }
  };

  useEffect(() => {
    loadHorizonData();
  }, []);

  const handleRunPipeline = async () => {
    setIsRunning(true);
    try {
      const res = await HorizonService.runPipeline({ mode: 'live' });
      setHorizonStatus(res.status);
      if (res.latest_briefing) {
        setActiveBriefing(res.latest_briefing);
      }
      const briefingsRes = await HorizonService.getBriefings();
      setBriefings(briefingsRes);
      showToast(locale === 'zh' ? 'Horizon 双语简报生成成功！' : 'Horizon Briefing generated successfully!', 'success');
    } catch (err) {
      showToast(locale === 'zh' ? '运行简报生成失败' : 'Failed to run briefing pipeline', 'warning');
    } finally {
      setIsRunning(false);
    }
  };

  const handleAnalyzePortfolioImpact = async () => {
    if (!activeBriefing) return;
    setIsAnalyzing(true);
    setAnalysisResult(null);
    try {
      const holdingsSummary = holdings
        .map((h) => `${h.symbol}: market val $${h.marketValue}`)
        .join('; ');

      const prompt = `Analyze the portfolio impact of today's Horizon Intelligence Briefing: "${activeBriefing.title}".
Current Beancount Holdings Context: [${holdingsSummary}].
Please cross-reference high-scoring intelligence items against my current positions and assess potential risk/return exposure.`;

      const demoContext = {
        baseCurrency: 'USD' as const,
        accounts,
        holdings,
        transactions: [],
        journalEntries: [],
        approvalTasks: [],
        backtests: [],
      };

      const res = await AssistantService.runTask(
        {
          task_mode: 'Research',
          user_input: prompt,
          permitted_data_scope: 'Full Read-Only Access',
          output_format: 'Markdown Briefing',
          approval_policy: 'Read-Only Advisory',
        },
        demoContext
      );

      setAnalysisResult(res.assistant_reply || res.content);
      showToast(locale === 'zh' ? '统一 AI Agent 持仓影响分析已完成！' : 'Unified Agent Portfolio Impact Analysis completed!', 'success');
    } catch (err) {
      showToast(locale === 'zh' ? '分析失败' : 'Analysis failed', 'warning');
    } finally {
      setIsAnalyzing(false);
    }
  };

  const filteredReports = researchReports.filter(
    (r) => categoryFilter === 'ALL' || r.category === categoryFilter
  );

  const filteredBriefingItems = activeBriefing?.items.filter(
    (item) => briefingCategoryFilter === 'ALL' || item.category === briefingCategoryFilter
  ) || [];

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-display font-bold text-slate-900 dark:text-white">
            {t.market.title}
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            {t.market.subtitle}
          </p>
        </div>
        <span className="text-xs font-mono text-amber-600 dark:text-amber-400">
          {t.market.bannerSimulated}
        </span>
      </div>

      {/* ------------------------------------------------------------- */}
      {/* HORIZON DAILY TECH & FINANCE BRIEFING WORKSTATION */}
      {/* ------------------------------------------------------------- */}
      <div className="p-4 rounded-lg bg-slate-900 text-white border border-slate-800 space-y-4 shadow-xl">
        {/* Top Bar - Refactored for Unified Agent Status & Navigation */}
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-800 pb-3">
          <div className="flex items-center gap-3">
            <div className="p-2 rounded bg-blue-600/20 text-blue-400 border border-blue-500/30">
              <Cpu className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-base font-bold tracking-tight text-white">
                  Horizon Intelligence Engine
                </h2>
                <span className="px-2 py-0.5 rounded text-[10px] font-mono bg-emerald-500/20 text-emerald-400 border border-emerald-500/30">
                  {horizonStatus?.installed ? 'Unified Agent Engine Active' : 'Standby'}
                </span>
              </div>
              <div className="flex items-center gap-2 text-xs text-slate-400 font-mono mt-0.5">
                <span>Model: <span className="text-blue-400">{horizonStatus?.config?.model || 'Inherited from O-Finance'}</span></span>
                <span>|</span>
                <span>API Key Status: {Boolean(horizonStatus?.config?.api_key_masked && horizonStatus?.config?.api_key_masked !== "not-configured") ? (
                  <span className="text-emerald-400">Configured (Unified Vault)</span>
                ) : (
                  <span className="text-amber-400">Unconfigured</span>
                )}</span>
                <span>|</span>
                <span>Proxy: <span className="text-slate-300">{horizonStatus?.config?.http_proxy || '127.0.0.1:7897'}</span></span>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {!Boolean(horizonStatus?.config?.api_key_masked && horizonStatus?.config?.api_key_masked !== "not-configured") && (
              <button
                type="button"
                onClick={() => navigate('/agent-center')}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded bg-amber-500/20 hover:bg-amber-500/30 text-amber-300 text-xs font-mono border border-amber-500/40 transition-colors"
              >
                <AlertCircle className="w-3.5 h-3.5" />
                <span>Configure Global API Key in AI Center</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => setIsConfigOpen(!isConfigOpen)}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-mono border border-slate-700 transition-colors"
            >
              <Settings className="w-3.5 h-3.5 text-slate-400" />
              <span>Source & Proxy Filter</span>
            </button>

            <button
              type="button"
              onClick={handleRunPipeline}
              disabled={isRunning}
              className="flex items-center gap-1.5 px-4 py-1.5 rounded bg-blue-600 hover:bg-blue-500 text-white text-xs font-semibold font-mono transition-colors shadow-lg shadow-blue-600/30"
            >
              <Play className={`w-3.5 h-3.5 ${isRunning ? 'animate-spin' : ''}`} />
              <span>{isRunning ? 'Running Horizon...' : 'Run Daily Briefing (立即生成今日简报)'}</span>
            </button>
          </div>
        </div>

        {/* Source & Proxy Filter Drawer */}
        {isConfigOpen && (
          <div className="p-4 rounded bg-slate-950 border border-slate-800 space-y-4 font-mono text-xs">
            <div className="flex items-center justify-between border-b border-slate-800 pb-2">
              <span className="font-bold text-slate-200 flex items-center gap-2">
                <Settings className="w-4 h-4 text-blue-400" /> Source & Network Proxy Filter
              </span>
              <button
                type="button"
                onClick={() => setIsConfigOpen(false)}
                className="text-slate-400 hover:text-white"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="text-slate-400 block mb-1">HTTP / SOCKS Proxy</label>
                <input
                  type="text"
                  value={httpProxy}
                  onChange={(e) => setHttpProxy(e.target.value)}
                  className="w-full px-3 py-1.5 rounded bg-slate-900 border border-slate-800 text-slate-200 focus:outline-none focus:border-blue-500"
                />
              </div>
              <div className="text-slate-400 text-[11px] flex items-center">
                <span>Note: Global API Key settings are managed centrally in AI Agent Center. Horizon automatically uses the unified engine configuration.</span>
              </div>
            </div>

            <div>
              <label className="text-slate-400 block mb-2">Intelligence Source Feed Toggles</label>
              <div className="flex flex-wrap gap-2">
                {[
                  { id: 'hackernews', label: 'HackerNews (150+ pts)' },
                  { id: 'reddit_localllama', label: 'Reddit r/LocalLLaMA' },
                  { id: 'reddit_algotrading', label: 'Reddit r/algotrading' },
                  { id: 'github_trending', label: 'GitHub Trending (Go/C++/Python)' },
                  { id: 'finance_rss', label: 'Bloomberg & CNBC Finance RSS' },
                  { id: 'openbb_equities', label: 'OpenBB Equities (NVDA, VOO, TSM)' },
                ].map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() =>
                      setSources((prev) => ({
                        ...prev,
                        [item.id]: !prev[item.id as keyof typeof prev],
                      }))
                    }
                    className={`px-2.5 py-1 rounded text-[11px] font-mono border transition-colors ${
                      sources[item.id as keyof typeof sources]
                        ? 'bg-blue-600/20 text-blue-300 border-blue-500/50'
                        : 'bg-slate-900 text-slate-500 border-slate-800'
                    }`}
                  >
                    {sources[item.id as keyof typeof sources] ? '✓ ' : '✗ '}
                    {item.label}
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* Embedded Console & Briefing Reader Layout */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          {/* Embedded Terminal (Console Logs) - 5 cols */}
          <div className="lg:col-span-5 flex flex-col h-[400px] bg-slate-950 rounded border border-slate-800 font-mono text-xs overflow-hidden">
            <div className="flex items-center justify-between px-3 py-2 bg-slate-900 border-b border-slate-800 text-slate-400 text-[11px]">
              <span className="flex items-center gap-1.5">
                <Terminal className="w-3.5 h-3.5 text-emerald-400" />
                Embedded Horizon Pipeline Console
              </span>
              <span className="text-[10px] text-slate-500">200-Line Circular Buffer</span>
            </div>
            <div className="flex-1 p-3 overflow-y-auto space-y-1 text-slate-300 font-mono text-[11px] leading-relaxed">
              {horizonStatus?.console_logs?.map((log, i) => (
                <div key={i} className="whitespace-pre-wrap break-all">
                  {log.includes('ERROR') ? (
                    <span className="text-rose-400">{log}</span>
                  ) : log.includes('>>>') ? (
                    <span className="text-blue-400 font-bold">{log}</span>
                  ) : (
                    <span className="text-slate-400">{log}</span>
                  )}
                </div>
              ))}
              {(!horizonStatus?.console_logs || horizonStatus.console_logs.length === 0) && (
                <div className="text-slate-600 italic">No logs accumulated yet. Click 'Run Daily Briefing' to execute.</div>
              )}
            </div>
          </div>

          {/* Bilingual Briefing Reader - 7 cols */}
          <div className="lg:col-span-7 flex flex-col h-[400px] bg-slate-950 rounded border border-slate-800 overflow-hidden">
            <div className="flex items-center justify-between px-3 py-2 bg-slate-900 border-b border-slate-800 text-slate-300 text-xs font-mono">
              <span className="flex items-center gap-1.5 font-bold">
                <Layers className="w-3.5 h-3.5 text-blue-400" />
                {activeBriefing?.title || 'Daily Bilingual Intelligence Reader'}
              </span>
              <div className="flex items-center gap-2">
                {(['ALL', 'tech', 'finance'] as const).map((cat) => (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setBriefingCategoryFilter(cat)}
                    className={`px-2 py-0.5 rounded text-[10px] font-mono transition-colors ${
                      briefingCategoryFilter === cat
                        ? 'bg-blue-600 text-white'
                        : 'bg-slate-800 text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    {cat === 'ALL' ? 'All' : cat === 'tech' ? 'Tech & AI' : 'Finance & Macro'}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex-1 p-4 overflow-y-auto space-y-4 text-slate-200 text-xs leading-relaxed">
              {activeBriefing ? (
                <>
                  <div className="p-3 rounded bg-slate-900/60 border border-slate-800 space-y-2 font-sans">
                    <div className="flex items-center justify-between">
                      <div className="text-xs font-bold text-blue-400">
                        {locale === 'zh' ? '中文简报摘要' : 'Bilingual Executive Summary'}
                      </div>
                      <button
                        type="button"
                        onClick={handleAnalyzePortfolioImpact}
                        disabled={isAnalyzing}
                        className="flex items-center gap-1.5 px-3 py-1 rounded bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-500 hover:to-indigo-500 text-white text-xs font-semibold shadow-md transition-all disabled:opacity-50"
                      >
                        <Sparkles className={`w-3.5 h-3.5 ${isAnalyzing ? 'animate-spin' : ''}`} />
                        <span>{isAnalyzing ? 'Analyzing Portfolio...' : 'Ask Unified Agent to Analyze Portfolio Impact'}</span>
                      </button>
                    </div>
                    <div className="whitespace-pre-wrap text-slate-300 text-xs">
                      {locale === 'zh' ? activeBriefing.content_zh : activeBriefing.content_en}
                    </div>
                  </div>

                  {/* Portfolio Impact Analysis Drawer / Result */}
                  {analysisResult && (
                    <div className="p-3 rounded bg-blue-950/40 border border-blue-800/60 space-y-2 font-sans animate-fadeIn">
                      <div className="flex items-center justify-between border-b border-blue-800/40 pb-1.5">
                        <span className="text-xs font-bold text-blue-300 flex items-center gap-1.5">
                          <Sparkles className="w-3.5 h-3.5 text-blue-400" />
                          Unified Agent Portfolio Impact Assessment (Research Mode)
                        </span>
                        <button
                          type="button"
                          onClick={() => setAnalysisResult(null)}
                          className="text-slate-400 hover:text-white"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </div>
                      <div className="text-slate-200 text-xs whitespace-pre-wrap leading-relaxed">
                        {analysisResult}
                      </div>
                    </div>
                  )}

                  <div className="space-y-3 font-mono">
                    <div className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">
                      High-Score Intelligence Items ({filteredBriefingItems.length})
                    </div>
                    {filteredBriefingItems.map((item, idx) => (
                      <div key={idx} className="p-3 rounded bg-slate-900/40 border border-slate-800/80 space-y-2">
                        <div className="flex items-start justify-between gap-2">
                          <a
                            href={item.url}
                            target="_blank"
                            rel="noreferrer"
                            className="font-bold text-slate-100 hover:text-blue-400 text-xs line-clamp-1 transition-colors"
                          >
                            {item.title}
                          </a>
                          <div className="flex items-center gap-1.5 shrink-0">
                            <span className="px-1.5 py-0.5 rounded text-[10px] bg-amber-500/20 text-amber-300 border border-amber-500/30">
                              {item.score} pts
                            </span>
                            <span className={`px-1.5 py-0.5 rounded text-[10px] ${
                              item.category === 'tech'
                                ? 'bg-blue-500/20 text-blue-300 border border-blue-500/30'
                                : 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30'
                            }`}>
                              {item.category.toUpperCase()}
                            </span>
                          </div>
                        </div>

                        <p className="text-slate-400 text-[11px]">
                          <strong className="text-slate-300">Why it matters:</strong> {item.why_it_matters}
                        </p>

                        <ul className="list-disc list-inside text-slate-400 text-[11px] space-y-0.5 pl-1">
                          {item.takeaways.map((t, tidx) => (
                            <li key={tidx}>{t}</li>
                          ))}
                        </ul>
                      </div>
                    ))}
                  </div>
                </>
              ) : (
                <div className="text-center text-slate-500 py-12 font-mono">
                  No briefing selected. Run pipeline to fetch daily intelligence.
                </div>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* 1. Market Overview Strip */}
      <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-3 font-mono">
        {INDICES_SNAPSHOT.map((idx) => (
          <div
            key={idx.name}
            className="p-3.5 rounded bg-white dark:bg-[#0F1420] border border-slate-200 dark:border-slate-800"
          >
            <div className="text-[11px] text-slate-500 truncate">{idx.name}</div>
            <div className="text-base font-bold text-slate-900 dark:text-white mt-1 tabular-nums">
              {idx.value}
            </div>
            <div
              className={`text-[11px] mt-0.5 tabular-nums ${
                idx.changePct >= 0
                  ? 'text-emerald-600 dark:text-emerald-400'
                  : 'text-rose-600 dark:text-rose-400'
              }`}
            >
              {formatPercent(idx.changePct)} · {idx.region}
            </div>
          </div>
        ))}
      </div>

      {/* External Research Connector: Daily Analysis Connector */}
      <div className="p-4 rounded bg-white dark:bg-[#0F1420] border border-slate-200 dark:border-slate-800 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Link2 className="w-4 h-4 text-blue-500" />
            <div>
              <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                {t.market.externalConnector}
              </h2>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                {t.market.externalBoundary}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <span className="px-2.5 py-1 rounded bg-amber-500/10 border border-amber-500/30 text-amber-600 dark:text-amber-400 text-xs font-mono font-semibold">
              {locale === 'zh' ? '连接状态: 未连接 (仅占位)' : 'Connection Status: Not Connected'}
            </span>
            <button
              type="button"
              onClick={() =>
                showToast(
                  locale === 'zh'
                    ? '每日投研分析连接器在演示模式下为只读接口占位符，未发起外部网络请求。'
                    : 'Daily Analysis Connector is a read-only placeholder in Demo Mode. No external HTTP request dispatched.',
                  'info'
                )
              }
              className="px-3 py-1 rounded bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-mono transition-colors"
            >
              {locale === 'zh' ? '测试只读连通性 (占位)' : 'Test Read-Only Ping (Placeholder)'}
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 text-xs font-mono bg-slate-50 dark:bg-slate-900/70 p-3 rounded border border-slate-200 dark:border-slate-800">
          <div className="min-w-0">
            <span className="text-[10px] text-slate-400 block truncate">
              {locale === 'zh' ? '服务名称' : 'Service Name'}
            </span>
            <span className="font-semibold text-slate-900 dark:text-white truncate block">
              Daily Analysis Connector
            </span>
          </div>
          <div className="min-w-0">
            <span className="text-[10px] text-slate-400 block truncate">
              {locale === 'zh' ? 'API 目标基地址 (占位)' : 'API Base URL (Placeholder)'}
            </span>
            <span
              className="text-blue-600 dark:text-blue-400 block truncate font-mono text-xs"
              title={settings.dailyAnalysisApiUrl}
            >
              {settings.dailyAnalysisApiUrl}
            </span>
          </div>
          <div className="min-w-0">
            <span className="text-[10px] text-slate-400 block truncate">
              {locale === 'zh' ? '上次报告同步' : 'Last Report Sync'}
            </span>
            <span className="truncate block">
              {locale === 'zh' ? '从未同步 (占位接口)' : 'Never (Placeholder Interface)'}
            </span>
          </div>
          <div className="min-w-0">
            <span className="text-[10px] text-slate-400 block truncate">
              {locale === 'zh' ? '最新研报发布日期' : 'Latest Report Date'}
            </span>
            <span className="truncate block">
              {locale === 'zh' ? '无数据 (未连接)' : 'N/A (Not Connected)'}
            </span>
          </div>
          <div className="min-w-0">
            <span className="text-[10px] text-slate-400 block truncate">
              {locale === 'zh' ? '外部调用统计' : 'Sync History'}
            </span>
            <span className="truncate block">
              {locale === 'zh' ? '0 次外部调用' : '0 External Calls Made'}
            </span>
          </div>
        </div>

        <div className="flex items-center gap-2 text-[11px] text-slate-500 dark:text-slate-400 font-mono">
          <ShieldCheck className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
          <span>
            {locale === 'zh'
              ? '架构边界契约验证通过: O-Finance 未打包 daily_stock_analysis 代码，未合并其数据库，未重写其内部逻辑。'
              : 'Boundary Contract Verified: O-Finance does not bundle daily_stock_analysis code, does not duplicate its database, and does not re-implement its internal logic.'}
          </span>
        </div>
      </div>

      {/* Main Grid: Watchlist (6 cols) + Research Reports & News (6 cols) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* Watchlist Table */}
        <div className="lg:col-span-6 p-4 rounded bg-white dark:bg-[#0F1420] border border-slate-200 dark:border-slate-800 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-white flex items-center gap-1.5">
              <Globe className="w-4 h-4 text-blue-500" />
              <span>{t.market.watchlist}</span>
            </h2>
            <span className="text-[11px] font-mono text-slate-400">
              {watchlist.length} {locale === 'zh' ? '只标的' : 'Symbols'}
            </span>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-[11px] text-slate-500">
                  <th className="py-2 pr-2 font-medium">{t.market.colSymbol}</th>
                  <th className="py-2 px-2 font-medium">{t.market.colName}</th>
                  <th className="py-2 px-2 font-medium text-right">{t.market.colPrice}</th>
                  <th className="py-2 px-2 font-medium text-right">{t.market.colChange}</th>
                  <th className="py-2 px-2 font-medium text-right">{t.market.colPe}</th>
                  <th className="py-2 pl-2 font-medium text-right">{t.market.colDivYield}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70 font-mono">
                {watchlist.map((w) => (
                  <tr key={w.symbol} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                    <td className="py-2.5 pr-2 font-bold text-blue-600 dark:text-blue-400">
                      {w.symbol}
                    </td>
                    <td className="py-2.5 px-2 font-sans text-slate-800 dark:text-slate-200 truncate max-w-[140px]">
                      {l(w.name)}
                    </td>
                    <td className="py-2.5 px-2 text-right tabular-nums">
                      {formatCurrency(w.price, w.currency)}
                    </td>
                    <td
                      className={`py-2.5 px-2 text-right tabular-nums ${
                        w.changePct >= 0
                          ? 'text-emerald-600 dark:text-emerald-400'
                          : 'text-rose-600 dark:text-rose-400'
                      }`}
                    >
                      {formatPercent(w.changePct)}
                    </td>
                    <td className="py-2.5 px-2 text-right text-slate-500 tabular-nums">
                      {w.peRatio.toFixed(1)}x
                    </td>
                    <td className="py-2.5 pl-2 text-right text-slate-500 tabular-nums">
                      {w.dividendYieldPct.toFixed(2)}%
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        {/* Research Reports */}
        <div className="lg:col-span-6 p-4 rounded bg-white dark:bg-[#0F1420] border border-slate-200 dark:border-slate-800 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-white flex items-center gap-1.5">
              <FileText className="w-4 h-4 text-blue-500" />
              <span>{t.market.researchReports}</span>
            </h2>
            <div className="flex items-center gap-1 text-[11px] font-mono">
              {['ALL', 'Sector', 'Macro', 'Earnings', 'Quant Note'].map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setCategoryFilter(cat)}
                  className={`px-2 py-0.5 rounded transition-colors ${
                    categoryFilter === cat
                      ? 'bg-slate-900 text-white dark:bg-blue-600'
                      : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400'
                  }`}
                >
                  {cat === 'ALL'
                    ? t.market.filterAll
                    : cat === 'Sector'
                    ? locale === 'zh'
                      ? '行业'
                      : 'Sector'
                    : cat === 'Macro'
                    ? locale === 'zh'
                      ? '宏观'
                      : 'Macro'
                    : cat === 'Earnings'
                    ? locale === 'zh'
                      ? '财报'
                      : 'Earnings'
                    : cat === 'Quant Note'
                    ? locale === 'zh'
                      ? '量化笔记'
                      : 'Quant Note'
                    : cat}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-2.5">
            {filteredReports.map((rep) => (
              <div
                key={rep.id}
                onClick={() => setSelectedReport(rep)}
                className="p-3 rounded bg-slate-50 dark:bg-slate-900/70 border border-slate-200 dark:border-slate-800 hover:border-blue-500/40 cursor-pointer space-y-1.5 transition-colors"
              >
                <div className="flex items-center justify-between text-[11px] font-mono text-slate-500">
                  <span>
                    {rep.date} · {l(rep.category)} · {rep.symbols.join(', ')}
                  </span>
                  <span className="text-blue-600 dark:text-blue-400 flex items-center gap-1">
                    <Eye className="w-3 h-3" />
                    <span>{t.market.inspectReport}</span>
                  </span>
                </div>
                <div className="text-xs font-semibold text-slate-900 dark:text-white">
                  {l(rep.title)}
                </div>
                <p className="text-[11px] text-slate-600 dark:text-slate-400 line-clamp-2">
                  {l(rep.summary)}
                </p>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Economic Calendar & Market Events */}
      <div className="p-4 rounded bg-white dark:bg-[#0F1420] border border-slate-200 dark:border-slate-800 space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-semibold text-slate-900 dark:text-white flex items-center gap-1.5">
            <Calendar className="w-4 h-4 text-blue-500" />
            <span>{t.market.economicCalendar}</span>
          </h2>
          <span className="text-xs font-mono text-slate-500">
            {locale === 'zh' ? '主要经济体 (美 / 英 / 欧 / 中)' : 'Major Jurisdictions (US / UK / EU / APAC)'}
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 text-[11px] text-slate-500">
                <th className="py-2 pr-3 font-medium">{locale === 'zh' ? '日期与时间 (UTC)' : 'Date & Time (UTC)'}</th>
                <th className="py-2 px-3 font-medium">{locale === 'zh' ? '地区' : 'Region'}</th>
                <th className="py-2 px-3 font-medium">{locale === 'zh' ? '宏观事件 / 数据指标' : 'Macro Event / Release'}</th>
                <th className="py-2 px-3 font-medium">{locale === 'zh' ? '影响程度' : 'Impact'}</th>
                <th className="py-2 px-3 font-medium text-right">{locale === 'zh' ? '前值' : 'Previous'}</th>
                <th className="py-2 px-3 font-medium text-right">{locale === 'zh' ? '预测值' : 'Consensus'}</th>
                <th className="py-2 pl-3 font-medium text-right">{locale === 'zh' ? '实际/状态' : 'Status'}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70 font-mono text-[11px]">
              {economicCalendar.map((ev) => (
                <tr key={ev.id}>
                  <td className="py-2.5 pr-3 text-slate-500 whitespace-nowrap">
                    {ev.date} · {ev.timeUTC}
                  </td>
                  <td className="py-2.5 px-3 font-bold text-slate-800 dark:text-slate-200">
                    {ev.region}
                  </td>
                  <td className="py-2.5 px-3 font-sans text-slate-900 dark:text-slate-100 font-medium">
                    {l(ev.event)}
                  </td>
                  <td className="py-2.5 px-3">
                    <span
                      className={
                        ev.impact === 'High'
                          ? 'text-amber-600 dark:text-amber-400 font-semibold'
                          : 'text-slate-500'
                      }
                    >
                      {ev.impact === 'High'
                        ? locale === 'zh'
                          ? '高影响'
                          : 'High'
                        : locale === 'zh'
                        ? '中等'
                        : 'Medium'}
                    </span>
                  </td>
                  <td className="py-2.5 px-3 text-right tabular-nums">{ev.previous}</td>
                  <td className="py-2.5 px-3 text-right tabular-nums">{ev.consensus}</td>
                  <td className="py-2.5 pl-3 text-right text-slate-400">{ev.simulatedActual}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Research Report Modal */}
      {selectedReport && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={t.market.reportModalTitle}
          className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4"
        >
          <div className="bg-white dark:bg-[#111726] border border-slate-200 dark:border-slate-700 rounded max-w-xl w-full p-5 space-y-4 shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-3">
              <div>
                <div className="text-[11px] font-mono text-blue-500">
                  {selectedReport.id} · {selectedReport.date} · {l(selectedReport.category)}
                </div>
                <h3 className="text-sm font-display font-bold text-slate-900 dark:text-white mt-0.5">
                  {l(selectedReport.title)}
                </h3>
              </div>
              <button
                type="button"
                aria-label={t.market.closeModal}
                onClick={() => setSelectedReport(null)}
                className="text-slate-400 hover:text-slate-200"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed space-y-3">
              <div className="font-mono text-[11px] text-slate-500">
                {locale === 'zh' ? '研报来源' : 'Source'}: {selectedReport.source} ·{' '}
                {locale === 'zh' ? '标的' : 'Symbols'}: {selectedReport.symbols.join(', ')} ·{' '}
                {locale === 'zh' ? '评级态度' : 'Posture'}: {selectedReport.sentiment}
              </div>
              <p>{l(selectedReport.summary)}</p>
              <div className="p-3 rounded bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 font-mono text-[11px] text-slate-500">
                {locale === 'zh'
                  ? '注意: 本简报为 O-Finance 演示模式生成的投研参考示例，不构成任何投资建议或证券推介。'
                  : 'NOTE: This briefing is a simulated research artifact generated for O-Finance DEMO Mode. It does not constitute investment advice.'}
              </div>
            </div>

            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => setSelectedReport(null)}
                className="px-4 py-1.5 rounded bg-blue-600 text-white text-xs font-medium"
              >
                {t.market.closeModal}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

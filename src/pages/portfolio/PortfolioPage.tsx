import React, { useState, useMemo, useEffect } from 'react';
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, Cell } from 'recharts';
import { usePreferences, useLedgerData, useGovernance } from '../../app/providers/OFinanceContext';
import { AssetClass, PortfolioHolding, CurrencyCode, PortfolioOptimizationMethod } from '../../types';
import {
  calculatePortfolioAttributionAndTLH,
  optimizePortfolioAllocationLocal,
  convertCurrency,
  formatCurrency,
  formatPercent,
} from '../../utils/finance';
import { ResearchService } from '../../services';
import { Modal } from '../../components/Modal';
import { ArrowUpDown, Eye, PieChart, DollarSign, TrendingUp, Scale, Sliders, Send } from 'lucide-react';
import { useI18n } from '../../i18n';

const ASSET_CLASSES: AssetClass[] = [
  'US Equities',
  'International Equities',
  'ETFs',
  'Bonds',
  'REITs',
  'Crypto',
  'Other Assets',
];

const DIVIDEND_HISTORY_YTD = [
  { id: 'DIV-2026-15', exDate: '2026-07-10', payDate: '2026-07-18', symbol: '600036.SH', security: 'China Merchants Bank (招商银行)', account: 'Bank of China (Hong Kong)', grossAmount: 1980.0, withholdingTax: 198.0, netAmount: 1782.0, currency: 'CNY', ledgerAccount: 'Income:Dividends:BOC:600036' },
  { id: 'DIV-2026-14', exDate: '2026-10-25', payDate: '2026-10-29', symbol: 'SCHD', security: 'Schwab US Dividend Equity ETF', account: 'Charles Schwab', grossAmount: 362.64, withholdingTax: 0.0, netAmount: 362.64, currency: 'USD', ledgerAccount: 'Income:Dividends:Schwab:SCHD' },
  { id: 'DIV-2026-13', exDate: '2026-10-18', payDate: '2026-10-22', symbol: 'TSM', security: 'Taiwan Semiconductor ADR', account: 'Firstrade', grossAmount: 340.0, withholdingTax: 71.4, netAmount: 268.6, currency: 'USD', ledgerAccount: 'Income:Dividends:Firstrade:TSM' },
  { id: 'DIV-2026-12', exDate: '2026-10-01', payDate: '2026-10-15', symbol: 'O', security: 'Realty Income Corp REIT', account: 'Charles Schwab', grossAmount: 269.85, withholdingTax: 0.0, netAmount: 269.85, currency: 'USD', ledgerAccount: 'Income:Dividends:Schwab:O' },
  { id: 'DIV-2026-11', exDate: '2026-10-01', payDate: '2026-10-07', symbol: 'SGOV', security: 'iShares 0-3 Month Treasury Bond ETF', account: 'Charles Schwab', grossAmount: 132.0, withholdingTax: 0.0, netAmount: 132.0, currency: 'USD', ledgerAccount: 'Income:Interest:Treasury:SGOV' },
  { id: 'DIV-2026-10', exDate: '2026-09-28', payDate: '2026-10-02', symbol: 'VOO', security: 'Vanguard S&P 500 ETF', account: 'Charles Schwab', grossAmount: 245.0, withholdingTax: 0.0, netAmount: 245.0, currency: 'USD', ledgerAccount: 'Income:Dividends:Schwab:VOO' },
  { id: 'DIV-2026-09', exDate: '2026-09-15', payDate: '2026-09-24', symbol: 'TLT', security: 'iShares 20+ Year Treasury Bond ETF', account: 'Interactive Brokers', grossAmount: 295.0, withholdingTax: 0.0, netAmount: 295.0, currency: 'USD', ledgerAccount: 'Income:Dividends:IBKR:TLT' },
  { id: 'DIV-2026-08', exDate: '2026-08-21', payDate: '2026-09-12', symbol: 'MSFT', security: 'Microsoft Corp.', account: 'Interactive Brokers', grossAmount: 420.0, withholdingTax: 0.0, netAmount: 420.0, currency: 'USD', ledgerAccount: 'Income:Dividends:IBKR:MSFT' },
  { id: 'DIV-2026-07', exDate: '2026-08-10', payDate: '2026-08-16', symbol: 'AAPL', security: 'Apple Inc.', account: 'Interactive Brokers', grossAmount: 190.0, withholdingTax: 0.0, netAmount: 190.0, currency: 'USD', ledgerAccount: 'Income:Dividends:IBKR:AAPL' },
  { id: 'DIV-2026-06', exDate: '2026-05-16', payDate: '2026-05-21', symbol: 'SAP.DE', security: 'SAP SE (XETRA)', account: 'European Bank Depot', grossAmount: 220.0, withholdingTax: 58.03, netAmount: 161.97, currency: 'EUR', ledgerAccount: 'Income:Dividends:EUBank:SAP' },
];

export const PortfolioPage: React.FC = () => {
  const { t, l, locale } = useI18n();
  const { baseCurrency, settings, showToast } = usePreferences();
  const { accounts, holdings, transactions, wealthSummary, netWorthHistory } = useLedgerData();
  const { appendAuditLog } = useGovernance();
  const tooltipStyle = useMemo(
    () =>
      settings.theme === 'dark'
        ? { backgroundColor: '#0F172A', borderColor: '#334155', fontSize: '11px', color: '#F8FAFC', borderRadius: '6px' }
        : { backgroundColor: '#FFFFFF', borderColor: '#CBD5E1', fontSize: '11px', color: '#0F172A', borderRadius: '6px', boxShadow: '0 4px 12px rgba(15,23,42,0.08)' },
    [settings.theme]
  );

  const [accountFilter, setAccountFilter] = useState('ALL');
  const [marketFilter, setMarketFilter] = useState('ALL');
  const [assetTypeFilter, setAssetTypeFilter] = useState('ALL');
  const [sortBy, setSortBy] = useState<'marketValue' | 'returnPct' | 'unrealizedPnL'>('marketValue');
  const [sortDesc, setSortDesc] = useState(true);
  const [selectedHolding, setSelectedHolding] = useState<PortfolioHolding | null>(null);
  const [analyticsTab, setAnalyticsTab] = useState<'risk' | 'dividends' | 'performance' | 'beancount' | 'optimizer'>('risk');
  const [optMethod, setOptMethod] = useState<PortfolioOptimizationMethod>('hrp');
  const [optMaxWeightPct, setOptMaxWeightPct] = useState<number>(15);
  const [blViews, setBlViews] = useState<Record<string, number>>({ NVDA: 0.18, VOO: 0.11, TLT: 0.06 });
  const [isStagingRebalance, setIsStagingRebalance] = useState(false);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setSelectedHolding(null);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const filteredHoldings = useMemo(() => {
    return holdings
      .filter((h) => {
        if (accountFilter !== 'ALL' && h.accountId !== accountFilter) return false;
        if (marketFilter !== 'ALL' && h.market !== marketFilter) return false;
        if (assetTypeFilter !== 'ALL' && h.assetType !== assetTypeFilter) return false;
        return true;
      })
      .sort((a, b) => {
        const valA =
          sortBy === 'returnPct'
            ? a.returnPct
            : convertCurrency(a[sortBy], a.currency, baseCurrency);
        const valB =
          sortBy === 'returnPct'
            ? b.returnPct
            : convertCurrency(b[sortBy], b.currency, baseCurrency);
        return sortDesc ? valB - valA : valA - valB;
      });
  }, [holdings, accountFilter, marketFilter, assetTypeFilter, sortBy, sortDesc, baseCurrency]);

  // Portfolio Summary Metrics in baseCurrency
  const portfolioMetrics = useMemo(() => {
    let totalMarketVal = 0;
    let totalCostBasis = 0;
    let totalRealized = 0;
    let totalDividends = 0;

    for (const h of holdings) {
      totalMarketVal += convertCurrency(h.marketValue, h.currency, baseCurrency);
      totalCostBasis += convertCurrency(h.costBasisTotal, h.currency, baseCurrency);
      totalRealized += convertCurrency(h.realizedPnLYTD, h.currency, baseCurrency);
      totalDividends += convertCurrency(h.dividendsYTD, h.currency, baseCurrency);
    }

    const unrealizedPnL = totalMarketVal - totalCostBasis;
    const returnPct = totalCostBasis > 0 ? (unrealizedPnL / totalCostBasis) * 100 : 0;

    return {
      totalMarketVal,
      totalCostBasis,
      unrealizedPnL,
      returnPct,
      totalRealized,
      totalDividends,
    };
  }, [holdings, baseCurrency]);

  // Exposure breakdowns (Sector, Country)
  const sectorExposure = useMemo(() => {
    const map: Record<string, number> = {};
    for (const h of holdings) {
      const val = convertCurrency(h.marketValue, h.currency, baseCurrency);
      map[h.sector] = (map[h.sector] || 0) + val;
    }
    const total = portfolioMetrics.totalMarketVal || 1;
    return Object.entries(map)
      .map(([name, val]) => ({
        name,
        val: Math.round(val),
        pct: Number(((val / total) * 100).toFixed(1)),
      }))
      .sort((a, b) => b.pct - a.pct);
  }, [holdings, portfolioMetrics.totalMarketVal, baseCurrency]);

  const countryExposure = useMemo(() => {
    const map: Record<string, number> = {};
    for (const h of holdings) {
      const val = convertCurrency(h.marketValue, h.currency, baseCurrency);
      map[h.country] = (map[h.country] || 0) + val;
    }
    const total = portfolioMetrics.totalMarketVal || 1;
    return Object.entries(map)
      .map(([name, val]) => ({
        name,
        val: Math.round(val),
        pct: Number(((val / total) * 100).toFixed(1)),
      }))
      .sort((a, b) => b.pct - a.pct);
  }, [holdings, portfolioMetrics.totalMarketVal, baseCurrency]);

  const currencyExposure = useMemo(() => {
    const map: Record<string, number> = {};
    for (const h of holdings) {
      const val = convertCurrency(h.marketValue, h.currency, baseCurrency);
      map[h.currency] = (map[h.currency] || 0) + val;
    }
    const total = portfolioMetrics.totalMarketVal || 1;
    return Object.entries(map).map(([ccy, val]) => ({
      ccy,
      val,
      pct: Number(((val / total) * 100).toFixed(2)),
    }));
  }, [holdings, portfolioMetrics.totalMarketVal, baseCurrency]);

  const beancountAnalytics = useMemo(
    () => calculatePortfolioAttributionAndTLH(accounts, holdings, transactions, baseCurrency),
    [accounts, holdings, transactions, baseCurrency]
  );

  const optimizationResult = useMemo(
    () =>
      optimizePortfolioAllocationLocal(accounts, holdings, baseCurrency, {
        method: optMethod,
        maxWeight: optMaxWeightPct / 100,
        views: blViews,
      }),
    [accounts, holdings, baseCurrency, optMethod, optMaxWeightPct, blViews]
  );

  const handleStageRebalance = async () => {
    if (optimizationResult.trades.length === 0) {
      showToast('No discrete rebalance trades above minimum threshold to stage.', 'info');
      return;
    }
    setIsStagingRebalance(true);
    try {
      const res: any = await ResearchService.stageRebalance({
        method: optMethod,
        trades: optimizationResult.trades.slice(0, 10).map((tr) => ({
          symbol: tr.symbol,
          side: tr.side,
          shares: tr.shares,
          estimated_price: tr.estimatedPrice,
          broker: 'ibkr',
          account_id: 'U12345678',
        })),
      });
      appendAuditLog({
        category: 'Approval Decision',
        actor: `PortfolioOptimizer (${optMethod.toUpperCase()})`,
        action: `Staged ${res.staged_count ?? optimizationResult.trades.length} discrete rebalance drafts`,
        target: 'Approval Inbox (HITL)',
        severity: 'Info',
        details: `Dry-run discrete allocation drafts queued for operator sign-off (Max Cap ${optMaxWeightPct}%).`,
      });
      showToast(res.message || `Staged ${optimizationResult.trades.length} rebalance order drafts to Approval Inbox.`, 'success');
    } catch (err: any) {
      showToast(`Failed to stage rebalance drafts: ${err?.message || 'Unknown error'}`, 'warning');
    } finally {
      setIsStagingRebalance(false);
    }
  };

  const topConcentrationHoldings = useMemo(() => {
    const total = portfolioMetrics.totalMarketVal || 1;
    return holdings
      .map((h) => {
        const valBase = convertCurrency(h.marketValue, h.currency, baseCurrency);
        const weight = ((valBase / total) * 100).toFixed(2);
        return { holding: h, valBase, weight, isOverCap: Number(weight) > 12.0 };
      })
      .sort((a, b) => b.valBase - a.valBase)
      .slice(0, 10);
  }, [holdings, portfolioMetrics.totalMarketVal, baseCurrency]);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-display font-bold text-slate-900 dark:text-white">
            {t.portfolio.title}
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            {t.portfolio.subtitle}
          </p>
        </div>
        <span className="text-xs font-mono text-amber-600 dark:text-amber-400">
          SIMULATED SNAPSHOT PRICES · NO LIVE MARKET FEED
        </span>
      </div>

      {/* Portfolio Summary Strip */}
      <div className="grid grid-cols-2 md:grid-cols-4 xl:grid-cols-7 gap-3 font-mono">
        <div className="p-3.5 rounded bg-white dark:bg-[#0F1420] border border-slate-200 dark:border-slate-800">
          <div className="text-[11px] text-slate-500">{t.overview.totalInvestments}</div>
          <div className="text-base font-bold text-slate-900 dark:text-white mt-1 tabular-nums">
            {formatCurrency(portfolioMetrics.totalMarketVal, baseCurrency)}
          </div>
          <div className="text-[10px] text-slate-400 mt-0.5">{t.overview.totalInvestmentsSub}</div>
        </div>

        <div className="p-3.5 rounded bg-white dark:bg-[#0F1420] border border-slate-200 dark:border-slate-800">
          <div className="text-[11px] text-slate-500">{t.portfolio.totalCostBasis}</div>
          <div className="text-base font-semibold text-slate-900 dark:text-white mt-1 tabular-nums">
            {formatCurrency(portfolioMetrics.totalCostBasis, baseCurrency)}
          </div>
          <div className="text-[10px] text-slate-400 mt-0.5">17 Active Positions</div>
        </div>

        <div className="p-3.5 rounded bg-white dark:bg-[#0F1420] border border-slate-200 dark:border-slate-800">
          <div className="text-[11px] text-slate-500">{t.portfolio.unrealizedPnL}</div>
          <div className="text-base font-semibold text-emerald-600 dark:text-emerald-400 mt-1 tabular-nums">
            {formatCurrency(portfolioMetrics.unrealizedPnL, baseCurrency, { showSign: true })}
          </div>
          <div className="text-[10px] text-emerald-600 dark:text-emerald-400 mt-0.5">
            {formatPercent(portfolioMetrics.returnPct)} Open Gain
          </div>
        </div>

        <div className="p-3.5 rounded bg-white dark:bg-[#0F1420] border border-slate-200 dark:border-slate-800">
          <div className="text-[11px] text-slate-500">{t.portfolio.realizedPnLYTD}</div>
          <div className="text-base font-semibold text-emerald-600 dark:text-emerald-400 mt-1 tabular-nums">
            {formatCurrency(portfolioMetrics.totalRealized, baseCurrency, { showSign: true })}
          </div>
          <div className="text-[10px] text-slate-400 mt-0.5">Closed Lots YTD</div>
        </div>

        <div className="p-3.5 rounded bg-white dark:bg-[#0F1420] border border-slate-200 dark:border-slate-800">
          <div className="text-[11px] text-slate-500">{t.portfolio.totalDividends}</div>
          <div className="text-base font-semibold text-blue-600 dark:text-blue-400 mt-1 tabular-nums">
            {formatCurrency(portfolioMetrics.totalDividends, baseCurrency)}
          </div>
          <div className="text-[10px] text-slate-400 mt-0.5">Cash & Reinvested</div>
        </div>

        <div className="p-3.5 rounded bg-white dark:bg-[#0F1420] border border-slate-200 dark:border-slate-800">
          <div className="text-[11px] text-slate-500">{t.overview.totalCash}</div>
          <div className="text-base font-semibold text-slate-900 dark:text-white mt-1 tabular-nums">
            {formatCurrency(wealthSummary.totalCash, baseCurrency)}
          </div>
          <div className="text-[10px] text-slate-400 mt-0.5">{t.overview.totalCashSub}</div>
        </div>

        <div className="p-3.5 rounded bg-white dark:bg-[#0F1420] border border-slate-200 dark:border-slate-800">
          <div className="text-[11px] text-slate-500">{t.overview.overallReturn}</div>
          <div className="text-base font-bold text-emerald-600 dark:text-emerald-400 mt-1 tabular-nums">
            {formatPercent(wealthSummary.overallReturnPct)}
          </div>
          <div className="text-[10px] text-slate-400 mt-0.5">{t.overview.totalROI}</div>
        </div>
      </div>

      {/* Filters Bar */}
      <div className="p-3 rounded bg-white dark:bg-[#0F1420] border border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3 text-xs">
        <div className="flex flex-wrap items-center gap-2.5">
          <select
            aria-label="Filter Holdings by Account"
            value={accountFilter}
            onChange={(e) => setAccountFilter(e.target.value)}
            className="px-2.5 py-1.5 rounded bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800"
          >
            <option value="ALL">{t.portfolio.filterAccount} {t.common.all}</option>
            <option value="acc-ibkr">{l('Interactive Brokers')}</option>
            <option value="acc-schwab">{l('Charles Schwab')}</option>
            <option value="acc-firstrade">{l('Firstrade')}</option>
            <option value="acc-eu-bank">{l('European Bank Depot')}</option>
          </select>

          <select
            aria-label="Filter Holdings by Market"
            value={marketFilter}
            onChange={(e) => setMarketFilter(e.target.value)}
            className="px-2.5 py-1.5 rounded bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800"
          >
            <option value="ALL">{t.portfolio.filterMarket} {t.common.all}</option>
            <option value="US">US Market (NYSE / NASDAQ)</option>
            <option value="EU">European Market (XETRA / ADR)</option>
            <option value="Global">Global (HKEX / UCITS)</option>
          </select>

          <select
            aria-label="Filter Holdings by Asset Class"
            value={assetTypeFilter}
            onChange={(e) => setAssetTypeFilter(e.target.value)}
            className="px-2.5 py-1.5 rounded bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800"
          >
            <option value="ALL">{t.portfolio.filterAsset} {t.common.all}</option>
            {ASSET_CLASSES.map((ac) => (
              <option key={ac} value={ac}>
                {l(ac)}
              </option>
            ))}
          </select>
        </div>

        <div className="flex items-center gap-2 font-mono">
          <span className="text-slate-400">Sort:</span>
          {(['marketValue', 'returnPct', 'unrealizedPnL'] as const).map((field) => (
            <button
              key={field}
              type="button"
              onClick={() => {
                if (sortBy === field) setSortDesc(!sortDesc);
                else {
                  setSortBy(field);
                  setSortDesc(true);
                }
              }}
              className={`px-2.5 py-1 rounded flex items-center gap-1 ${
                sortBy === field
                  ? 'bg-slate-900 text-white dark:bg-blue-600'
                  : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
              }`}
            >
              <span>
                {field === 'marketValue' ? t.portfolio.colMarketValue : field === 'returnPct' ? t.portfolio.colReturnPct : t.portfolio.colUnrealizedPnL}
              </span>
              <ArrowUpDown className="w-3 h-3" />
            </button>
          ))}
        </div>
      </div>

      {/* Holdings Table */}
      <div className="rounded bg-white dark:bg-[#0F1420] border border-slate-200 dark:border-slate-800 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 text-[11px] text-slate-500 dark:text-slate-400 bg-slate-50/50 dark:bg-slate-900/40">
                <th className="py-2.5 px-3 font-medium">{t.portfolio.colSymbol}</th>
                <th className="py-2.5 px-3 font-medium">{t.portfolio.colSecurity}</th>
                <th className="py-2.5 px-3 font-medium">{t.portfolio.colAssetType}</th>
                <th className="py-2.5 px-3 font-medium">{t.portfolio.colAccount}</th>
                <th className="py-2.5 px-3 font-medium text-right">{t.portfolio.colQuantity}</th>
                <th className="py-2.5 px-3 font-medium text-right">{t.portfolio.colAvgCost}</th>
                <th className="py-2.5 px-3 font-medium text-right">{t.portfolio.colCurrentPrice}</th>
                <th className="py-2.5 px-3 font-medium text-right">{t.portfolio.colMarketValue}</th>
                <th className="py-2.5 px-3 font-medium text-right">{t.portfolio.colUnrealizedPnL}</th>
                <th className="py-2.5 px-3 font-medium text-right">{t.portfolio.colReturnPct}</th>
                <th className="py-2.5 px-2 font-medium">Ccy</th>
                <th className="py-2.5 px-3 font-medium text-right">{t.portfolio.colAction}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
              {filteredHoldings.map((h) => (
                <tr
                  key={h.id}
                  onClick={() => setSelectedHolding(h)}
                  className="hover:bg-slate-50 dark:hover:bg-slate-800/40 cursor-pointer"
                >
                  <td className="py-2.5 px-3 font-mono font-bold text-blue-600 dark:text-blue-400 whitespace-nowrap">
                    {h.symbol}
                  </td>
                  <td className="py-2.5 px-3 font-medium text-slate-900 dark:text-slate-100">
                    <div>{h.securityName}</div>
                    <div className="text-[10px] text-slate-400">
                      {h.sector} · {h.country}
                    </div>
                  </td>
                  <td className="py-2.5 px-3 font-mono text-[11px] text-slate-600 dark:text-slate-400 whitespace-nowrap">
                    {h.assetType}
                  </td>
                  <td className="py-2.5 px-3 text-slate-600 dark:text-slate-300 whitespace-nowrap">
                    {h.institution}
                  </td>
                  <td className="py-2.5 px-3 font-mono text-right tabular-nums">{h.quantity}</td>
                  <td className="py-2.5 px-3 font-mono text-right tabular-nums">
                    {formatCurrency(h.averageCost, h.currency)}
                  </td>
                  <td className="py-2.5 px-3 font-mono text-right tabular-nums">
                    {formatCurrency(h.currentPrice, h.currency)}
                  </td>
                  <td className="py-2.5 px-3 font-mono text-right font-semibold text-slate-900 dark:text-white tabular-nums">
                    {formatCurrency(h.marketValue, h.currency)}
                  </td>
                  <td
                    className={`py-2.5 px-3 font-mono text-right font-semibold tabular-nums ${
                      h.unrealizedPnL >= 0
                        ? 'text-emerald-600 dark:text-emerald-400'
                        : 'text-rose-600 dark:text-rose-400'
                    }`}
                  >
                    {formatCurrency(h.unrealizedPnL, h.currency, { showSign: true })}
                  </td>
                  <td
                    className={`py-2.5 px-3 font-mono text-right font-semibold tabular-nums ${
                      h.returnPct >= 0
                        ? 'text-emerald-600 dark:text-emerald-400'
                        : 'text-rose-600 dark:text-rose-400'
                    }`}
                  >
                    {formatPercent(h.returnPct)}
                  </td>
                  <td className="py-2.5 px-2 font-mono text-[11px] text-slate-500">{h.currency}</td>
                  <td className="py-2.5 px-3 text-right">
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setSelectedHolding(h);
                      }}
                      className="text-blue-600 dark:text-blue-400 hover:underline inline-flex items-center gap-1 text-[11px]"
                    >
                      <Eye className="w-3 h-3" />
                      <span>Lots</span>
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Sub-Navigation for Deep Portfolio Analytics (Risk/Exposure, Dividend History, Historical Performance) */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 dark:border-slate-800 pb-2">
        <div className="flex items-center gap-2 text-xs font-mono">
          {[
            { id: 'risk', label: locale === 'zh' ? '1. 集中度风控、行业与币种敞口' : '1. Concentration Risk, Sector & Currency Exposure', icon: PieChart },
            { id: 'dividends', label: locale === 'zh' ? `2. 股息分红与跨境扣税 (${DIVIDEND_HISTORY_YTD.length})` : `2. Dividend Distribution History & Withholding Tax (${DIVIDEND_HISTORY_YTD.length})`, icon: DollarSign },
            { id: 'performance', label: locale === 'zh' ? '3. 12 个月历史业绩与基准归因' : '3. Historical Performance & Benchmark Attribution (12M)', icon: TrendingUp },
            { id: 'beancount', label: locale === 'zh' ? `4. Beancount TWR/XIRR、现金拖累与税损收割 (${beancountAnalytics.tlhCandidates.length})` : `4. Beancount TWR/XIRR, Cash Drag & TLH (${beancountAnalytics.tlhCandidates.length})`, icon: Scale },
            { id: 'optimizer', label: locale === 'zh' ? `5. HRP / Black-Litterman 优化与再平衡 (${optimizationResult.trades.length})` : `5. HRP / Black-Litterman & Rebalance (${optimizationResult.trades.length})`, icon: Sliders },
          ].map((tab) => {
            const Icon = tab.icon;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setAnalyticsTab(tab.id as typeof analyticsTab)}
                className={`px-3 py-1.5 rounded flex items-center gap-1.5 transition-colors ${
                  analyticsTab === tab.id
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
          Deterministic Portfolio Analytics · Base: {baseCurrency}
        </span>
      </div>

      {/* TAB 1: Risk, Concentration & Exposure Analytics */}
      {analyticsTab === 'risk' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          {/* Sector & Country Exposure (5 cols) */}
          <div className="lg:col-span-5 p-4 rounded bg-white dark:bg-[#0F1420] border border-slate-200 dark:border-slate-800 space-y-4">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
              Sector & Country Exposure (Simulated)
            </h2>

            <div className="h-48 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={sectorExposure.slice(0, 6)} layout="vertical" margin={{ left: 10, right: 16 }}>
                  <XAxis type="number" tick={{ fontSize: 10, fill: '#94A3B8' }} unit="%" />
                  <YAxis dataKey="name" type="category" width={135} tick={{ fontSize: 10, fill: '#94A3B8' }} />
                  <Tooltip
                    contentStyle={tooltipStyle}
                    formatter={(val: unknown) => `${val}%`}
                  />
                  <Bar dataKey="pct" fill="#3B82F6" radius={[0, 3, 3, 0]}>
                    {sectorExposure.slice(0, 6).map((entry, idx) => (
                      <Cell key={idx} fill={entry.pct > 40 ? '#F59E0B' : '#3B82F6'} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>

            <div className="pt-2 border-t border-slate-100 dark:border-slate-800 space-y-1.5 text-xs font-mono">
              <div className="text-[11px] font-semibold text-slate-400">Geographic & Currency Exposure</div>
              {countryExposure.map((c) => (
                <div key={c.name} className="flex items-center justify-between text-[11px]">
                  <span className="text-slate-600 dark:text-slate-300">{c.name}</span>
                  <span className="tabular-nums">
                    {formatCurrency(c.val, baseCurrency, { compact: true })} ({c.pct}%)
                  </span>
                </div>
              ))}
              <div className="pt-1.5 mt-1.5 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between text-[11px] text-blue-500">
                <span>Holdings Currency Split:</span>
                <span>
                  {currencyExposure.map((ce) => `${ce.ccy} ${ce.pct}%`).join(' · ')}
                </span>
              </div>
            </div>
          </div>

          {/* Top 10 Holdings Concentration (4 cols) */}
          <div className="lg:col-span-4 p-4 rounded bg-white dark:bg-[#0F1420] border border-slate-200 dark:border-slate-800 space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                Individual Position Concentration (Top 10)
              </h2>
              <span className="text-[11px] font-mono text-amber-500">Policy Cap: 12.0%</span>
            </div>

            <div className="space-y-2 text-xs font-mono">
              {topConcentrationHoldings.map(({ holding: h, weight, isOverCap }, i) => (
                <div key={h.id} className="flex items-center justify-between text-[11px]">
                  <span className="text-slate-700 dark:text-slate-300 truncate">
                    {i + 1}. <strong>{h.symbol}</strong> ({h.institution.split(' ')[0]})
                  </span>
                  <span
                    className={`tabular-nums ${
                      isOverCap
                        ? 'text-amber-600 dark:text-amber-400 font-bold'
                        : 'text-slate-900 dark:text-slate-100'
                    }`}
                  >
                    {weight}% {isOverCap ? '(!)' : ''}
                  </span>
                </div>
              ))}
            </div>
          </div>

          {/* Risk Telemetry & Correlation Overview (3 cols) */}
          <div className="lg:col-span-3 p-4 rounded bg-white dark:bg-[#0F1420] border border-slate-200 dark:border-slate-800 flex flex-col justify-between space-y-4">
            <div>
              <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                Risk & Correlation Metrics (SIMULATED)
              </h2>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                252-Day Historical Risk Estimates
              </p>
            </div>

            <div className="space-y-2.5 font-mono text-xs">
              <div className="p-2.5 rounded bg-slate-50 dark:bg-slate-900/70 border border-slate-200 dark:border-slate-800 flex justify-between">
                <span className="text-slate-500">Portfolio Volatility</span>
                <span className="font-bold">11.40% ann.</span>
              </div>
              <div className="p-2.5 rounded bg-slate-50 dark:bg-slate-900/70 border border-slate-200 dark:border-slate-800 flex justify-between">
                <span className="text-slate-500">Maximum Drawdown</span>
                <span className="font-bold text-rose-500">-4.82% (12M)</span>
              </div>
              <div className="p-2.5 rounded bg-slate-50 dark:bg-slate-900/70 border border-slate-200 dark:border-slate-800 flex justify-between">
                <span className="text-slate-500">Sharpe Ratio (Rf=4.5%)</span>
                <span className="font-bold text-emerald-500">1.74</span>
              </div>
              <div className="p-2.5 rounded bg-slate-50 dark:bg-slate-900/70 border border-slate-200 dark:border-slate-800 flex justify-between">
                <span className="text-slate-500">Beta vs S&P 500</span>
                <span className="font-bold">0.84</span>
              </div>
            </div>

            <div className="p-2.5 rounded bg-slate-50 dark:bg-slate-900/70 border border-slate-200 dark:border-slate-800 text-[11px] font-mono space-y-1">
              <div className="text-slate-400 font-semibold">Pairwise Correlation (Sim)</div>
              <div className="flex justify-between">
                <span>NVDA ↔ TSM:</span>
                <span className="text-amber-500">+0.78 (High)</span>
              </div>
              <div className="flex justify-between">
                <span>VOO ↔ TLT:</span>
                <span className="text-emerald-500">-0.31 (Diversifier)</span>
              </div>
              <div className="flex justify-between">
                <span>VOO ↔ GLD:</span>
                <span className="text-blue-400">+0.08 (Uncorrelated)</span>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: Dividend Distribution History & Withholding Tax Ledger */}
      {analyticsTab === 'dividends' && (
        <div className="p-4 rounded bg-white dark:bg-[#0F1420] border border-slate-200 dark:border-slate-800 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                {t.portfolio.dividendTitle}
              </h2>
              <p className="text-[11px] text-slate-500">
                {t.portfolio.dividendSubtitle}
              </p>
            </div>
            <span className="text-xs font-mono text-emerald-600 dark:text-emerald-400 font-semibold">
              {t.portfolio.totalDividends} ({baseCurrency}): {formatCurrency(portfolioMetrics.totalDividends, baseCurrency)}
            </span>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs font-mono">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-[11px] text-slate-500">
                  <th className="py-2 pr-3 font-medium">Dist ID</th>
                  <th className="py-2 px-3 font-medium">Ex-Date / Pay Date</th>
                  <th className="py-2 px-3 font-medium">{t.portfolio.colSymbol} & {t.portfolio.colSecurity}</th>
                  <th className="py-2 px-3 font-medium">{t.portfolio.colAccount}</th>
                  <th className="py-2 px-3 font-medium text-right">Gross Div</th>
                  <th className="py-2 px-3 font-medium text-right">Tax Withheld</th>
                  <th className="py-2 px-3 font-medium text-right">Net Cash</th>
                  <th className="py-2 pl-3 font-medium">{t.accounting.colAccount}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70 text-[11px]">
                {DIVIDEND_HISTORY_YTD.map((d) => (
                  <tr key={d.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                    <td className="py-2.5 pr-3 text-blue-600 dark:text-blue-400 font-bold">{d.id}</td>
                    <td className="py-2.5 px-3 text-slate-500">
                      {d.exDate} → {d.payDate}
                    </td>
                    <td className="py-2.5 px-3 font-sans">
                      <span className="font-mono font-bold text-slate-900 dark:text-white">{d.symbol}</span> ·{' '}
                      <span className="text-slate-600 dark:text-slate-300">{d.security}</span>
                    </td>
                    <td className="py-2.5 px-3 font-sans text-slate-600 dark:text-slate-300">{l(d.account)}</td>
                    <td className="py-2.5 px-3 text-right tabular-nums">
                      {formatCurrency(d.grossAmount, d.currency as CurrencyCode)} {d.currency}
                    </td>
                    <td className="py-2.5 px-3 text-right tabular-nums text-rose-500">
                      {d.withholdingTax > 0
                        ? `-${formatCurrency(d.withholdingTax, d.currency as CurrencyCode)}`
                        : '0.00'}
                    </td>
                    <td className="py-2.5 px-3 text-right tabular-nums font-bold text-emerald-600 dark:text-emerald-400">
                      +{formatCurrency(d.netAmount, d.currency as CurrencyCode)} {d.currency}
                    </td>
                    <td className="py-2.5 pl-3 text-slate-500">{d.ledgerAccount}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 3: 12-Month Historical Performance & Benchmark Attribution */}
      {analyticsTab === 'performance' && (
        <div className="p-4 rounded bg-white dark:bg-[#0F1420] border border-slate-200 dark:border-slate-800 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                12-Month Historical Portfolio Performance & Benchmark Attribution (SIMULATED)
              </h2>
              <p className="text-[11px] text-slate-500">
                Deterministic monthly progression of Investment Value, Cash Reserves, Cumulative Portfolio Return %, and Alpha vs. S&P 500 & Global 60/40.
              </p>
            </div>
            <span className="text-xs font-mono text-emerald-600 dark:text-emerald-400 font-semibold">
              12M Cumulative Portfolio Return: +24.80% (vs S&P 500 +18.90%)
            </span>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs font-mono">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-[11px] text-slate-500">
                  <th className="py-2 pr-3 font-medium">Month</th>
                  <th className="py-2 px-3 font-medium text-right">Investments (USD)</th>
                  <th className="py-2 px-3 font-medium text-right">Cash (USD)</th>
                  <th className="py-2 px-3 font-medium text-right">Net Worth (USD)</th>
                  <th className="py-2 px-3 font-medium text-right">Cum. Portfolio %</th>
                  <th className="py-2 px-3 font-medium text-right">S&P 500 %</th>
                  <th className="py-2 px-3 font-medium text-right">Global 60/40 %</th>
                  <th className="py-2 pl-3 font-medium text-right">Active Alpha vs S&P</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70 text-[11px]">
                {netWorthHistory.map((pt) => {
                  const alpha = Number((pt.portfolioReturnPct - pt.benchmarkReturnPct).toFixed(2));
                  return (
                    <tr key={pt.date} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                      <td className="py-2 pr-3 font-bold text-slate-800 dark:text-slate-200">{pt.label} ({pt.date})</td>
                      <td className="py-2 px-3 text-right tabular-nums text-blue-600 dark:text-blue-400">
                        {formatCurrency(pt.investmentsUSD, 'USD')}
                      </td>
                      <td className="py-2 px-3 text-right tabular-nums">
                        {formatCurrency(pt.cashUSD, 'USD')}
                      </td>
                      <td className="py-2 px-3 text-right tabular-nums font-bold text-slate-900 dark:text-white">
                        {formatCurrency(pt.netWorthUSD, 'USD')}
                      </td>
                      <td className="py-2 px-3 text-right tabular-nums text-emerald-600 dark:text-emerald-400 font-semibold">
                        {formatPercent(pt.portfolioReturnPct)}
                      </td>
                      <td className="py-2 px-3 text-right tabular-nums text-slate-500">
                        {formatPercent(pt.benchmarkReturnPct)}
                      </td>
                      <td className="py-2 px-3 text-right tabular-nums text-slate-500">
                        {formatPercent(Number((pt.benchmarkReturnPct * 0.85).toFixed(2)))}
                      </td>
                      <td className="py-2 pl-3 text-right tabular-nums font-semibold text-emerald-600 dark:text-emerald-400">
                        {formatPercent(alpha)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 4: P1 Beancount Performance Attribution (TWR / XIRR), Cash Drag & Tax-Loss Harvesting */}
      {analyticsTab === 'beancount' && (
        <div className="space-y-4">
          <div className="grid grid-cols-2 md:grid-cols-5 gap-3 font-mono">
            <div className="p-3.5 rounded bg-white dark:bg-[#0F1420] border border-slate-200 dark:border-slate-800">
              <div className="text-[11px] text-slate-500">Time-Weighted Return (TWR)</div>
              <div className="text-base font-bold text-emerald-600 dark:text-emerald-400 mt-1 tabular-nums">
                {formatPercent(beancountAnalytics.twrPct)}
              </div>
              <div className="text-[10px] text-slate-400 mt-0.5">Cashflow-Adjusted</div>
            </div>
            <div className="p-3.5 rounded bg-white dark:bg-[#0F1420] border border-slate-200 dark:border-slate-800">
              <div className="text-[11px] text-slate-500">Money-Weighted (XIRR)</div>
              <div className="text-base font-bold text-blue-600 dark:text-blue-400 mt-1 tabular-nums">
                {formatPercent(beancountAnalytics.xirrPct)}
              </div>
              <div className="text-[10px] text-slate-400 mt-0.5">Internal Transfers Excluded</div>
            </div>
            <div className="p-3.5 rounded bg-white dark:bg-[#0F1420] border border-slate-200 dark:border-slate-800">
              <div className="text-[11px] text-slate-500">Cash Drag Ratio</div>
              <div className="text-base font-bold text-amber-600 dark:text-amber-400 mt-1 tabular-nums">
                {beancountAnalytics.cashDragPct.toFixed(2)}%
              </div>
              <div className="text-[10px] text-slate-400 mt-0.5">
                Idle Cash: {formatCurrency(beancountAnalytics.totalCashInBase, baseCurrency, { compact: true })}
              </div>
            </div>
            <div className="p-3.5 rounded bg-white dark:bg-[#0F1420] border border-slate-200 dark:border-slate-800">
              <div className="text-[11px] text-slate-500">Est. Annual Cash Drag</div>
              <div className="text-base font-bold text-rose-600 dark:text-rose-400 mt-1 tabular-nums">
                {formatCurrency(beancountAnalytics.estimatedAnnualCashDragCost, baseCurrency)}
              </div>
              <div className="text-[10px] text-slate-400 mt-0.5">
                @ {beancountAnalytics.riskFreeRatePct}% Rf Benchmark
              </div>
            </div>
            <div className="p-3.5 rounded bg-white dark:bg-[#0F1420] border border-slate-200 dark:border-slate-800">
              <div className="text-[11px] text-slate-500">Est. TLH Tax Shield (25%)</div>
              <div className="text-base font-bold text-emerald-600 dark:text-emerald-400 mt-1 tabular-nums">
                {formatCurrency(beancountAnalytics.totalEstimatedTaxShield, baseCurrency)}
              </div>
              <div className="text-[10px] text-slate-400 mt-0.5">
                {beancountAnalytics.washSaleWarningCount} Wash-Sale Warning(s)
              </div>
            </div>
          </div>

          <div className="p-4 rounded bg-white dark:bg-[#0F1420] border border-slate-200 dark:border-slate-800 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                  Tax-Loss Harvesting (TLH) & 30-Day Wash-Sale Scanner
                </h2>
                <p className="text-[11px] text-slate-500">
                  Scans open cost-basis lots for unrealized losses and cross-account 30-day wash-sale windows.
                </p>
              </div>
              <span className="text-xs font-mono text-slate-500">
                {beancountAnalytics.tlhCandidates.length} Candidate Lot(s)
              </span>
            </div>

            {beancountAnalytics.tlhCandidates.length === 0 ? (
              <div className="p-4 rounded bg-slate-50 dark:bg-slate-900/60 text-xs font-mono text-slate-500">
                No unrealized loss lots currently qualify for Tax-Loss Harvesting.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs font-mono">
                  <thead>
                    <tr className="border-b border-slate-200 dark:border-slate-800 text-[11px] text-slate-500">
                      <th className="py-2 pr-3 font-medium">Symbol</th>
                      <th className="py-2 px-3 font-medium">Account</th>
                      <th className="py-2 px-3 font-medium text-right">Cost Basis</th>
                      <th className="py-2 px-3 font-medium text-right">Market Value</th>
                      <th className="py-2 px-3 font-medium text-right">Unrealized Loss</th>
                      <th className="py-2 px-3 font-medium text-right">Est. Tax Shield</th>
                      <th className="py-2 px-3 font-medium">Term</th>
                      <th className="py-2 pl-3 font-medium text-right">Wash-Sale Check</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70 text-[11px]">
                    {beancountAnalytics.tlhCandidates.map((cand) => (
                      <tr key={`${cand.symbol}-${cand.accountName}`} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                        <td className="py-2.5 pr-3 font-bold text-blue-600 dark:text-blue-400">
                          {cand.symbol}
                        </td>
                        <td className="py-2.5 px-3 font-sans text-slate-700 dark:text-slate-300">
                          {cand.accountName}
                        </td>
                        <td className="py-2.5 px-3 text-right tabular-nums">
                          {formatCurrency(cand.costBasisInBase, baseCurrency)}
                        </td>
                        <td className="py-2.5 px-3 text-right tabular-nums">
                          {formatCurrency(cand.marketValueInBase, baseCurrency)}
                        </td>
                        <td className="py-2.5 px-3 text-right tabular-nums text-rose-500 font-semibold">
                          {formatCurrency(cand.unrealizedLossInBase, baseCurrency)}
                        </td>
                        <td className="py-2.5 px-3 text-right tabular-nums text-emerald-600 dark:text-emerald-400 font-bold">
                          +{formatCurrency(cand.estimatedTaxShieldInBase, baseCurrency)}
                        </td>
                        <td className="py-2.5 px-3 text-slate-500">{cand.term}</td>
                        <td className="py-2.5 pl-3 text-right">
                          <span
                            title={cand.washSaleReason}
                            className={
                              cand.washSaleRisk
                                ? 'text-amber-600 dark:text-amber-400 font-bold'
                                : 'text-emerald-600 dark:text-emerald-400 font-semibold'
                            }
                          >
                            {cand.washSaleRisk ? 'WASH-SALE RISK' : 'CLEAR'}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 5: P2 Deterministic Portfolio Optimizer (HRP / Black-Litterman) & HITL Rebalance */}
      {analyticsTab === 'optimizer' && (
        <div className="space-y-4">
          <div className="p-4 rounded bg-white dark:bg-[#0F1420] border border-slate-200 dark:border-slate-800 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                  Deterministic Portfolio Optimizer & Discrete Share Rebalance (HITL)
                </h2>
                <p className="text-[11px] text-slate-500">
                  Computes target weights via Hierarchical Risk Parity (HRP) or Black-Litterman and stages cash-constrained dry-run trades to Approval Inbox.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2 text-xs font-mono">
                {(['hrp', 'black_litterman', 'inverse_volatility'] as PortfolioOptimizationMethod[]).map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => setOptMethod(m)}
                    className={`px-2.5 py-1 rounded transition-colors ${
                      optMethod === m
                        ? 'bg-blue-600 text-white font-semibold'
                        : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    {m === 'hrp' ? 'HRP' : m === 'black_litterman' ? 'Black-Litterman' : 'Inv-Vol'}
                  </button>
                ))}
                <label className="flex items-center gap-1.5 px-2 py-1 rounded bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
                  <span className="text-slate-400">Cap:</span>
                  <input
                    type="number"
                    min={8}
                    max={50}
                    value={optMaxWeightPct}
                    onChange={(e) => setOptMaxWeightPct(Math.max(8, Math.min(50, Number(e.target.value) || 15)))}
                    className="w-12 bg-transparent text-right font-bold focus:outline-none"
                  />
                  <span>%</span>
                </label>
              </div>
            </div>

            {optMethod === 'black_litterman' && (
              <div className="p-3 rounded bg-slate-50 dark:bg-slate-900/70 border border-slate-200 dark:border-slate-800 flex flex-wrap items-center gap-4 text-xs font-mono">
                <span className="text-slate-400 font-semibold">Subjective Annual Return Views:</span>
                {(['NVDA', 'VOO', 'TLT'] as const).map((sym) => (
                  <label key={sym} className="flex items-center gap-1.5">
                    <span className="font-bold text-blue-500">{sym}</span>
                    <input
                      type="number"
                      step={1}
                      value={Math.round((blViews[sym] ?? 0.1) * 100)}
                      onChange={(e) =>
                        setBlViews((prev) => ({ ...prev, [sym]: (Number(e.target.value) || 0) / 100 }))
                      }
                      className="w-14 px-1.5 py-0.5 rounded bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-right"
                    />
                    <span>%</span>
                  </label>
                ))}
              </div>
            )}

            <div className="grid grid-cols-2 md:grid-cols-5 gap-3 font-mono">
              <div className="p-3 rounded bg-slate-50 dark:bg-slate-900/70 border border-slate-200 dark:border-slate-800">
                <div className="text-[10px] text-slate-400">Ex-Ante Return</div>
                <div className="text-base font-bold text-emerald-500 tabular-nums">
                  {formatPercent(optimizationResult.expectedAnnualReturnPct)}
                </div>
              </div>
              <div className="p-3 rounded bg-slate-50 dark:bg-slate-900/70 border border-slate-200 dark:border-slate-800">
                <div className="text-[10px] text-slate-400">Ex-Ante Volatility</div>
                <div className="text-base font-bold tabular-nums">
                  {optimizationResult.expectedAnnualVolatilityPct.toFixed(2)}%
                </div>
              </div>
              <div className="p-3 rounded bg-slate-50 dark:bg-slate-900/70 border border-slate-200 dark:border-slate-800">
                <div className="text-[10px] text-slate-400">Expected Sharpe</div>
                <div className="text-base font-bold text-blue-500 tabular-nums">
                  {optimizationResult.expectedSharpeRatio.toFixed(2)}
                </div>
              </div>
              <div className="p-3 rounded bg-slate-50 dark:bg-slate-900/70 border border-slate-200 dark:border-slate-800">
                <div className="text-[10px] text-slate-400">Diversification Ratio</div>
                <div className="text-base font-bold text-indigo-500 tabular-nums">
                  {optimizationResult.diversificationRatio.toFixed(2)}x
                </div>
              </div>
              <div className="p-3 rounded bg-slate-50 dark:bg-slate-900/70 border border-slate-200 dark:border-slate-800">
                <div className="text-[10px] text-slate-400">Est. Turnover / Cash</div>
                <div className="text-xs font-bold tabular-nums mt-1">
                  {optimizationResult.estimatedTurnoverPct.toFixed(1)}% · {formatCurrency(optimizationResult.residualCashInBase, baseCurrency, { compact: true })}
                </div>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
            <div className="lg:col-span-5 p-4 rounded bg-white dark:bg-[#0F1420] border border-slate-200 dark:border-slate-800 space-y-2.5">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                Target vs Current Weights (Top 10)
              </h3>
              <div className="space-y-2 text-xs font-mono">
                {optimizationResult.allocations.slice(0, 10).map((row) => (
                  <div key={row.symbol} className="flex items-center justify-between text-[11px]">
                    <span className="font-bold text-slate-800 dark:text-slate-200 w-20">{row.symbol}</span>
                    <span className="text-slate-400 tabular-nums">Cur {row.currentWeightPct.toFixed(1)}%</span>
                    <span className="text-blue-500 font-bold tabular-nums">Tgt {row.targetWeightPct.toFixed(1)}%</span>
                    <span className={`tabular-nums w-16 text-right ${row.driftPct > 1 ? 'text-amber-500' : row.driftPct < -1 ? 'text-emerald-500' : 'text-slate-400'}`}>
                      {row.driftPct > 0 ? '+' : ''}{row.driftPct.toFixed(1)}%
                    </span>
                  </div>
                ))}
              </div>
            </div>

            <div className="lg:col-span-7 p-4 rounded bg-white dark:bg-[#0F1420] border border-slate-200 dark:border-slate-800 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                    Discrete Share Rebalance Orders ({optimizationResult.trades.length})
                  </h3>
                  <p className="text-[11px] text-slate-500">
                    Integer-lot dry-run proposals; requires explicit human approval in Approval Inbox.
                  </p>
                </div>
                <button
                  type="button"
                  disabled={isStagingRebalance || optimizationResult.trades.length === 0}
                  onClick={handleStageRebalance}
                  className="px-3 py-1.5 rounded bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white text-xs font-medium inline-flex items-center gap-1.5"
                >
                  <Send className="w-3.5 h-3.5" />
                  <span>{isStagingRebalance ? 'Staging...' : 'Stage Drafts to Approval Inbox (HITL)'}</span>
                </button>
              </div>

              <div className="overflow-x-auto max-h-64 overflow-y-auto">
                <table className="w-full text-left border-collapse text-xs font-mono">
                  <thead>
                    <tr className="border-b border-slate-200 dark:border-slate-800 text-[11px] text-slate-500">
                      <th className="py-2 pr-2 font-medium">Side</th>
                      <th className="py-2 px-2 font-medium">Symbol</th>
                      <th className="py-2 px-2 font-medium text-right">Shares</th>
                      <th className="py-2 px-2 font-medium text-right">Est. Price</th>
                      <th className="py-2 pl-2 font-medium text-right">Est. Value ({baseCurrency})</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70 text-[11px]">
                    {optimizationResult.trades.map((tr) => (
                      <tr key={`${tr.side}-${tr.symbol}`} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                        <td className={`py-2 pr-2 font-bold ${tr.side === 'BUY' ? 'text-emerald-500' : 'text-rose-500'}`}>
                          {tr.side}
                        </td>
                        <td className="py-2 px-2 font-bold text-slate-900 dark:text-white">{tr.symbol}</td>
                        <td className="py-2 px-2 text-right tabular-nums">{tr.shares}</td>
                        <td className="py-2 px-2 text-right tabular-nums">
                          {formatCurrency(tr.estimatedPrice, tr.currency)}
                        </td>
                        <td className="py-2 pl-2 text-right tabular-nums font-semibold">
                          {formatCurrency(tr.estimatedValueInBase, baseCurrency)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Holding Lot & Change History Modal (Unified) */}
      <Modal
        open={Boolean(selectedHolding)}
        onClose={() => setSelectedHolding(null)}
        title={selectedHolding ? `${selectedHolding.symbol} · ${selectedHolding.securityName}` : ''}
        subtitle={selectedHolding ? `${selectedHolding.accountName} · Last Price Update: ${selectedHolding.lastPriceUpdate}` : undefined}
      >
        {selectedHolding && (
          <div className="space-y-4">

            <div className="grid grid-cols-3 gap-2.5 text-xs font-mono bg-slate-50 dark:bg-slate-900 p-3 rounded border border-slate-200 dark:border-slate-800">
              <div>
                <span className="text-[10px] text-slate-400 block">Shares / Qty</span>
                <span className="font-bold">{selectedHolding.quantity}</span>
              </div>
              <div>
                <span className="text-[10px] text-slate-400 block">Average Cost</span>
                <span>
                  {formatCurrency(selectedHolding.averageCost, selectedHolding.currency)}{' '}
                  {selectedHolding.currency}
                </span>
              </div>
              <div>
                <span className="text-[10px] text-slate-400 block">Current Price (Sim)</span>
                <span className="font-bold">
                  {formatCurrency(selectedHolding.currentPrice, selectedHolding.currency)}{' '}
                  {selectedHolding.currency}
                </span>
              </div>
              <div>
                <span className="text-[10px] text-slate-400 block">Market Value</span>
                <span className="font-bold">
                  {formatCurrency(selectedHolding.marketValue, selectedHolding.currency)}
                </span>
              </div>
              <div>
                <span className="text-[10px] text-slate-400 block">Unrealized P&L</span>
                <span className="text-emerald-500 font-bold">
                  {formatCurrency(selectedHolding.unrealizedPnL, selectedHolding.currency, { showSign: true })}
                </span>
              </div>
              <div>
                <span className="text-[10px] text-slate-400 block">YTD Dividends</span>
                <span>{formatCurrency(selectedHolding.dividendsYTD, selectedHolding.currency)}</span>
              </div>
            </div>

            <div>
              <div className="text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                {t.portfolio.lotModalTitle}
              </div>
              <div className="space-y-1.5 font-mono text-xs">
                {selectedHolding.recentChanges.map((ch, idx) => (
                  <div
                    key={idx}
                    className="p-2 rounded bg-slate-50 dark:bg-slate-900/70 border border-slate-200 dark:border-slate-800 flex items-center justify-between"
                  >
                    <span>
                      {ch.date} · <strong>{l(ch.action)}</strong>
                    </span>
                    <span>
                      {ch.shares > 0 ? `${ch.shares} shares @ ` : '@ '}
                      {formatCurrency(ch.price, selectedHolding.currency)} {selectedHolding.currency}
                    </span>
                  </div>
                ))}
              </div>
            </div>

            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => setSelectedHolding(null)}
                className="px-4 py-1.5 rounded bg-slate-200 dark:bg-slate-800 text-slate-800 dark:text-slate-200 text-xs font-medium"
              >
                {t.portfolio.closeModal}
              </button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
};

import React, { useState, useMemo, useCallback } from 'react';
import { PieChart, DollarSign, TrendingUp, Scale, Sliders } from 'lucide-react';
import { usePreferences, useLedgerData, useGovernance } from '../../app/providers/OFinanceContext';
import { PortfolioHolding } from '../../types';
import { useI18n } from '../../i18n';
import { DIVIDEND_HISTORY_YTD, PortfolioAnalyticsTab } from './types';
import { usePortfolioAnalytics } from './hooks/usePortfolioAnalytics';
import { usePortfolioOptimizer } from './hooks/usePortfolioOptimizer';
import { PortfolioSummaryStrip } from './components/PortfolioSummaryStrip';
import { HoldingsTableSection } from './components/HoldingsTableSection';
import { RiskExposureTab } from './components/RiskExposureTab';
import { DividendsTab } from './components/DividendsTab';
import { PerformanceTab } from './components/PerformanceTab';
import { BeancountAttributionTab } from './components/BeancountAttributionTab';
import { PortfolioOptimizerTab } from './components/PortfolioOptimizerTab';
import { HoldingLotsModal } from './components/HoldingLotsModal';

export const PortfolioPage: React.FC = () => {
  const { t, locale } = useI18n();
  const { baseCurrency, settings, showToast } = usePreferences();
  const { accounts, holdings, transactions, wealthSummary, netWorthHistory } = useLedgerData();
  const { appendAuditLog } = useGovernance();

  const [selectedHolding, setSelectedHolding] = useState<PortfolioHolding | null>(null);
  const [analyticsTab, setAnalyticsTab] = useState<PortfolioAnalyticsTab>('risk');
  const handleCloseModal = useCallback(() => setSelectedHolding(null), []);

  const tooltipStyle = useMemo<React.CSSProperties>(
    () =>
      settings.theme === 'dark'
        ? { backgroundColor: '#0F172A', borderColor: '#334155', fontSize: '11px', color: '#F8FAFC', borderRadius: '6px' }
        : { backgroundColor: '#FFFFFF', borderColor: '#CBD5E1', fontSize: '11px', color: '#0F172A', borderRadius: '6px', boxShadow: '0 4px 12px rgba(15,23,42,0.08)' },
    [settings.theme]
  );

  const analytics = usePortfolioAnalytics({ accounts, holdings, transactions, baseCurrency });
  const optimizer = usePortfolioOptimizer({ accounts, holdings, baseCurrency, showToast, appendAuditLog });

  const tabs: { id: PortfolioAnalyticsTab; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
    { id: 'risk', label: locale === 'zh' ? '1. 集中度风控、行业与币种敞口' : '1. Concentration Risk, Sector & Currency Exposure', icon: PieChart },
    { id: 'dividends', label: locale === 'zh' ? `2. 股息分红与跨境扣税 (${DIVIDEND_HISTORY_YTD.length})` : `2. Dividend Distribution History & Withholding Tax (${DIVIDEND_HISTORY_YTD.length})`, icon: DollarSign },
    { id: 'performance', label: locale === 'zh' ? '3. 12 个月历史业绩与基准归因' : '3. Historical Performance & Benchmark Attribution (12M)', icon: TrendingUp },
    { id: 'beancount', label: locale === 'zh' ? `4. Beancount TWR/XIRR、现金拖累与税损收割 (${analytics.beancountAnalytics.tlhCandidates.length})` : `4. Beancount TWR/XIRR, Cash Drag & TLH (${analytics.beancountAnalytics.tlhCandidates.length})`, icon: Scale },
    { id: 'optimizer', label: locale === 'zh' ? `5. HRP / Black-Litterman 优化与再平衡 (${optimizer.optimizationResult.trades.length})` : `5. HRP / Black-Litterman & Rebalance (${optimizer.optimizationResult.trades.length})`, icon: Sliders },
  ];

  return (
    <div className="space-y-6">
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

      <PortfolioSummaryStrip
        portfolioMetrics={analytics.portfolioMetrics}
        wealthSummary={wealthSummary}
        baseCurrency={baseCurrency}
        activePositionsCount={holdings.length}
      />

      <HoldingsTableSection
        accounts={accounts}
        filteredHoldings={analytics.filteredHoldings}
        accountFilter={analytics.accountFilter}
        onAccountFilterChange={analytics.setAccountFilter}
        marketFilter={analytics.marketFilter}
        onMarketFilterChange={analytics.setMarketFilter}
        assetTypeFilter={analytics.assetTypeFilter}
        onAssetTypeFilterChange={analytics.setAssetTypeFilter}
        sortBy={analytics.sortBy}
        onToggleSort={analytics.toggleSort}
        onSelectHolding={setSelectedHolding}
      />

      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 dark:border-slate-800 pb-2">
        <div className="flex items-center gap-2 text-xs font-mono">
          {tabs.map((tab) => {
            const Icon = tab.icon;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setAnalyticsTab(tab.id)}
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

      {analyticsTab === 'risk' && (
        <RiskExposureTab
          sectorExposure={analytics.sectorExposure}
          countryExposure={analytics.countryExposure}
          currencyExposure={analytics.currencyExposure}
          topConcentrationHoldings={analytics.topConcentrationHoldings}
          baseCurrency={baseCurrency}
          tooltipStyle={tooltipStyle}
        />
      )}

      {analyticsTab === 'dividends' && (
        <DividendsTab totalDividends={analytics.portfolioMetrics.totalDividends} baseCurrency={baseCurrency} />
      )}

      {analyticsTab === 'performance' && <PerformanceTab netWorthHistory={netWorthHistory} />}

      {analyticsTab === 'beancount' && (
        <BeancountAttributionTab beancountAnalytics={analytics.beancountAnalytics} baseCurrency={baseCurrency} />
      )}

      {analyticsTab === 'optimizer' && (
        <PortfolioOptimizerTab
          optMethod={optimizer.optMethod}
          onOptMethodChange={optimizer.setOptMethod}
          optMaxWeightPct={optimizer.optMaxWeightPct}
          onOptMaxWeightPctChange={optimizer.setOptMaxWeightPct}
          blViews={optimizer.blViews}
          onUpdateBlView={optimizer.updateBlView}
          optimizationResult={optimizer.optimizationResult}
          isStagingRebalance={optimizer.isStagingRebalance}
          onStageRebalance={optimizer.handleStageRebalance}
          baseCurrency={baseCurrency}
        />
      )}

      <HoldingLotsModal holding={selectedHolding} onClose={handleCloseModal} />
    </div>
  );
};

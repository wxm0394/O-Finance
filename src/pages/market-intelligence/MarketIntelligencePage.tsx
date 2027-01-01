import React from 'react';
import { RefreshCw, TrendingUp } from 'lucide-react';
import { useMarketIntelligence } from './hooks/useMarketIntelligence';
import { HorizonBriefingPanels } from './components/HorizonBriefingPanels';
import { ConsensusSniperSection } from './components/ConsensusSniperSection';

export const MarketIntelligencePage: React.FC = () => {
  const mi = useMarketIntelligence();

  return (
    <div className="space-y-5 max-w-6xl mx-auto p-2">
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-base font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
            每日科技/金融简报 & 狙击点位推演台
            <span className="text-[11px] font-mono px-2 py-0.5 rounded bg-blue-600/10 text-blue-600 dark:text-blue-300 border border-blue-500/30">
              daily_stock_analysis v3.36.0 Synced
            </span>
          </h1>
          <p className="text-xs font-mono text-slate-500 dark:text-slate-400 mt-1">
            网关: {mi.gw.baseUrl} | 模型: {mi.gw.modelId} | 状态:{' '}
            <span className="text-emerald-600 dark:text-emerald-400">{mi.status}</span>
          </p>
          {mi.ledgerSlice && (
            <p className="text-[11px] font-mono text-slate-500 dark:text-slate-400 mt-1 bg-slate-50 dark:bg-slate-950/80 px-2.5 py-1 rounded border border-slate-200 dark:border-slate-800">
              {mi.ledgerSlice}
            </p>
          )}
        </div>
        <div className="flex gap-2">
          <button
            type="button"
            disabled={mi.busy}
            onClick={() => mi.runHorizonAction('briefing')}
            className="px-4 py-2 rounded bg-blue-600 hover:bg-blue-500 disabled:opacity-50 text-xs font-semibold text-white flex items-center gap-1.5"
          >
            <RefreshCw className="w-3.5 h-3.5" /> 1. 立即刷今日简报
          </button>
          <button
            type="button"
            disabled={mi.busy}
            onClick={() => mi.runHorizonAction('impact')}
            className="px-4 py-2 rounded bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-xs font-semibold text-white flex items-center gap-1.5"
          >
            <TrendingUp className="w-3.5 h-3.5" /> 2. 结合持仓推演影响
          </button>
        </div>
      </div>

      <HorizonBriefingPanels briefing={mi.briefing} impact={mi.impact} />

      <ConsensusSniperSection
        reports={mi.reports}
        connectorState={mi.connectorState}
        searchQuery={mi.searchQuery}
        loadingReports={mi.loadingReports}
        busy={mi.busy}
        onSearchChange={mi.onSearchChange}
        onInjectToImpact={mi.injectSniperCardToImpact}
      />
    </div>
  );
};

export default MarketIntelligencePage;

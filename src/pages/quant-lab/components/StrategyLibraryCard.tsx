import React from 'react';
import { Code2, FlaskConical } from 'lucide-react';
import { useI18n } from '../../../i18n';
import { QuantStrategy } from '../../../types';

interface StrategyLibraryCardProps {
  strategies: QuantStrategy[];
  selectedStrategyId: string;
  currentStrategy: QuantStrategy;
  onSelectStrategy: (strat: QuantStrategy) => void;
}

export const StrategyLibraryCard: React.FC<StrategyLibraryCardProps> = ({
  strategies,
  selectedStrategyId,
  currentStrategy,
  onSelectStrategy,
}) => {
  const { t, locale, l } = useI18n();

  return (
    <div className="lg:col-span-5 p-4 rounded bg-white dark:bg-[#0F1420] border border-slate-200 dark:border-slate-800 space-y-3 flex flex-col justify-between">
      <div className="space-y-2.5">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-semibold text-slate-900 dark:text-white flex items-center gap-1.5">
            <FlaskConical className="w-4 h-4 text-blue-500" />
            <span>
              {t.quant.strategyRegistry} ({strategies.length}{' '}
              {locale === 'zh' ? '个模型' : 'Models'})
            </span>
          </h2>
          <span className="text-[11px] font-mono text-slate-400">Polars / DuckDB Syntax</span>
        </div>

        <div className="space-y-1.5">
          {strategies.map((strat) => (
            <button
              key={strat.id}
              type="button"
              onClick={() => onSelectStrategy(strat)}
              className={`w-full text-left p-2.5 rounded border text-xs transition-colors ${
                selectedStrategyId === strat.id
                  ? 'bg-blue-600/10 border-blue-500/40 text-slate-900 dark:text-white'
                  : 'bg-slate-50 dark:bg-slate-900/60 border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <div className="flex items-center justify-between font-semibold">
                <span>{l(strat.name)}</span>
                <span className="font-mono text-[10px] text-blue-500">{l(strat.category)}</span>
              </div>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 line-clamp-1">
                {l(strat.description)}
              </p>
            </button>
          ))}
        </div>
      </div>

      <div className="pt-2">
        <div className="flex items-center justify-between text-[11px] font-mono text-slate-400 mb-1">
          <span className="flex items-center gap-1">
            <Code2 className="w-3.5 h-3.5" />
            <span>{t.quant.codeViewerTitle}</span>
          </span>
          <span>{currentStrategy.rebalanceFreq}</span>
        </div>
        <pre className="p-2.5 rounded bg-slate-950 text-emerald-400 font-mono text-[10px] overflow-x-auto">
          {currentStrategy.codeSnippet}
        </pre>
      </div>
    </div>
  );
};

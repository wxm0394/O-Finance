import React from 'react';
import { Play } from 'lucide-react';
import { useI18n } from '../../../i18n';
import { BacktestExperiment, QuantStrategy } from '../../../types';

const BACKTEST_SYMBOLS = ['SPY', 'QQQ', 'NVDA', 'MSFT', 'VWRA', 'VOO', 'TSM', 'ASML', 'GLD'];

interface BacktestConfigFormProps {
  strategies: QuantStrategy[];
  selectedStrategyId: string;
  symbol: string;
  benchmark: string;
  startDate: string;
  endDate: string;
  initialCapital: number;
  commissionBps: number;
  slippageBps: number;
  isRunning: boolean;
  activeExp: BacktestExperiment;
  onChangeStrategyId: (id: string) => void;
  onChangeSymbol: (val: string) => void;
  onChangeBenchmark: (val: string) => void;
  onChangeStartDate: (val: string) => void;
  onChangeEndDate: (val: string) => void;
  onChangeInitialCapital: (val: number) => void;
  onChangeCommissionBps: (val: number) => void;
  onChangeSlippageBps: (val: number) => void;
  onSubmit: (e: React.FormEvent) => void;
}

export const BacktestConfigForm: React.FC<BacktestConfigFormProps> = ({
  strategies,
  selectedStrategyId,
  symbol,
  benchmark,
  startDate,
  endDate,
  initialCapital,
  commissionBps,
  slippageBps,
  isRunning,
  activeExp,
  onChangeStrategyId,
  onChangeSymbol,
  onChangeBenchmark,
  onChangeStartDate,
  onChangeEndDate,
  onChangeInitialCapital,
  onChangeCommissionBps,
  onChangeSlippageBps,
  onSubmit,
}) => {
  const { t, locale, l } = useI18n();

  return (
    <form onSubmit={onSubmit} className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
      <div className="sm:col-span-2">
        <label className="block text-[11px] text-slate-500 mb-1">{t.quant.strategyLabel}</label>
        <select
          aria-label="Strategy Selector"
          value={selectedStrategyId}
          onChange={(e) => onChangeStrategyId(e.target.value)}
          className="w-full px-2.5 py-1.5 rounded bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 font-medium"
        >
          {strategies.map((s) => (
            <option key={s.id} value={s.id}>
              {l(s.name)}
            </option>
          ))}
        </select>
      </div>

      <div>
        <label className="block text-[11px] text-slate-500 mb-1">{t.quant.symbolLabel}</label>
        <select
          aria-label="Symbol Selector"
          value={symbol}
          onChange={(e) => onChangeSymbol(e.target.value)}
          className="w-full px-2.5 py-1.5 rounded bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 font-mono font-bold"
        >
          {BACKTEST_SYMBOLS.map((sym) => (
            <option key={sym} value={sym}>
              {sym}
            </option>
          ))}
        </select>
      </div>

      <div>
        <label className="block text-[11px] text-slate-500 mb-1">{t.quant.startDateLabel}</label>
        <input
          type="date"
          aria-label="Backtest Start Date"
          value={startDate}
          onChange={(e) => onChangeStartDate(e.target.value)}
          className="w-full px-2.5 py-1.5 rounded bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 font-mono"
        />
      </div>

      <div>
        <label className="block text-[11px] text-slate-500 mb-1">{t.quant.endDateLabel}</label>
        <input
          type="date"
          aria-label="Backtest End Date"
          value={endDate}
          onChange={(e) => onChangeEndDate(e.target.value)}
          className="w-full px-2.5 py-1.5 rounded bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 font-mono"
        />
      </div>

      <div>
        <label className="block text-[11px] text-slate-500 mb-1">{t.quant.benchmarkLabel}</label>
        <select
          aria-label="Benchmark Selector"
          value={benchmark}
          onChange={(e) => onChangeBenchmark(e.target.value)}
          className="w-full px-2.5 py-1.5 rounded bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 font-mono"
        >
          <option value="SPY">SPY (S&P 500)</option>
          <option value="QQQ">QQQ (NASDAQ-100)</option>
          <option value="VWRA">VWRA (FTSE All-World)</option>
        </select>
      </div>

      <div>
        <label className="block text-[11px] text-slate-500 mb-1">{t.quant.capitalLabel} (USD)</label>
        <input
          type="number"
          aria-label="Initial Capital"
          value={initialCapital}
          onChange={(e) => onChangeInitialCapital(Number(e.target.value))}
          className="w-full px-2.5 py-1.5 rounded bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 font-mono"
        />
      </div>

      <div>
        <label className="block text-[11px] text-slate-500 mb-1">{t.quant.commissionBps}</label>
        <input
          type="number"
          aria-label="Commission bps"
          value={commissionBps}
          onChange={(e) => onChangeCommissionBps(Number(e.target.value))}
          className="w-full px-2.5 py-1.5 rounded bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 font-mono"
        />
      </div>

      <div>
        <label className="block text-[11px] text-slate-500 mb-1">{t.quant.slippageBps}</label>
        <input
          type="number"
          aria-label="Slippage bps"
          value={slippageBps}
          onChange={(e) => onChangeSlippageBps(Number(e.target.value))}
          className="w-full px-2.5 py-1.5 rounded bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 font-mono"
        />
      </div>

      <div className="sm:col-span-3 flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
        <div className="flex flex-wrap items-center gap-2 text-[11px] font-mono">
          <span className="px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-900 text-slate-600 dark:text-slate-400">
            1. Parquet ({symbol})
          </span>
          <span className="px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-900 text-slate-600 dark:text-slate-400">
            2. {locale === 'zh' ? '向量化信号' : 'Vectorized Signal'}
          </span>
          <span className="px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-900 text-slate-600 dark:text-slate-400">
            3. {locale === 'zh' ? '摩擦成本' : 'Friction'}: {commissionBps + slippageBps} bps
          </span>
          <span
            className={`px-2 py-0.5 rounded font-semibold ${
              isRunning
                ? 'bg-blue-500/15 text-blue-500'
                : 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
            }`}
          >
            {isRunning
              ? t.quant.runningBacktest
              : `${activeExp.status} (${activeExp.executionTimeMs}ms)`}
          </span>
        </div>
        <button
          type="submit"
          disabled={isRunning}
          className="px-4 py-2 rounded bg-blue-600 hover:bg-blue-500 text-white font-medium text-xs flex items-center gap-1.5 transition-colors shadow-xs"
        >
          <Play className="w-3.5 h-3.5" />
          <span>{isRunning ? t.quant.runningBacktest : t.quant.runBacktestBtn}</span>
        </button>
      </div>
    </form>
  );
};

import React, { useMemo, useState } from 'react';
import { usePreferences, useQuantMarket } from '../../app/providers/OFinanceContext';
import { useI18n } from '../../i18n';
import { BacktestChartsGrid } from './components/BacktestChartsGrid';
import { BacktestConfigForm } from './components/BacktestConfigForm';
import { BacktestMetricsStrip } from './components/BacktestMetricsStrip';
import { ExperimentHistoryTable } from './components/ExperimentHistoryTable';
import { StrategyLibraryCard } from './components/StrategyLibraryCard';

export const QuantLabPage: React.FC = () => {
  const { t, locale } = useI18n();
  const { settings } = usePreferences();
  const { strategies, backtests, runSimulatedBacktest } = useQuantMarket();

  const tooltipStyle = useMemo(
    () =>
      settings.theme === 'dark'
        ? { backgroundColor: '#0F172A', borderColor: '#334155', fontSize: '11px', color: '#F8FAFC', borderRadius: '6px' }
        : {
            backgroundColor: '#FFFFFF',
            borderColor: '#CBD5E1',
            fontSize: '11px',
            color: '#0F172A',
            borderRadius: '6px',
            boxShadow: '0 4px 12px rgba(15,23,42,0.08)',
          },
    [settings.theme]
  );

  const [selectedStrategyId, setSelectedStrategyId] = useState(strategies[0].id);
  const [symbol, setSymbol] = useState('SPY');
  const [benchmark, setBenchmark] = useState('SPY');
  const [startDate, setStartDate] = useState('2025-11-01');
  const [endDate, setEndDate] = useState('2026-11-01');
  const [initialCapital, setInitialCapital] = useState(100000);
  const [commissionBps, setCommissionBps] = useState(5);
  const [slippageBps, setSlippageBps] = useState(2);
  const [activeExperimentId, setActiveExperimentId] = useState(backtests[0].id);
  const [isRunning, setIsRunning] = useState(false);

  const currentStrategy = strategies.find((s) => s.id === selectedStrategyId) || strategies[0];
  const activeExp = backtests.find((b) => b.id === activeExperimentId) || backtests[0];

  const handleRunBacktest = (e: React.FormEvent) => {
    e.preventDefault();
    setIsRunning(true);
    setTimeout(() => {
      const newExp = runSimulatedBacktest({
        strategyId: selectedStrategyId,
        symbol,
        benchmark,
        startDate,
        endDate,
        initialCapital: Number(initialCapital) || 100000,
        commissionBps: Number(commissionBps) || 0,
        slippageBps: Number(slippageBps) || 0,
      });
      setActiveExperimentId(newExp.id);
      setIsRunning(false);
    }, 320);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-display font-bold text-slate-900 dark:text-white">
            {t.quant.title}
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">{t.quant.subtitle}</p>
        </div>
        <span className="px-2.5 py-1 rounded bg-amber-500/10 border border-amber-500/30 text-amber-600 dark:text-amber-400 text-xs font-mono font-semibold">
          {locale === 'zh'
            ? '模拟回测引擎 · 无真实交易要约'
            : 'SIMULATED BACKTEST ENGINE · NO REAL TRADING PROMISE'}
        </span>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <StrategyLibraryCard
          strategies={strategies}
          selectedStrategyId={selectedStrategyId}
          currentStrategy={currentStrategy}
          onSelectStrategy={(strat) => {
            setSelectedStrategyId(strat.id);
            setSymbol(strat.defaultSymbol);
            setBenchmark(strat.defaultBenchmark);
          }}
        />

        <div className="lg:col-span-7 p-4 rounded bg-white dark:bg-[#0F1420] border border-slate-200 dark:border-slate-800 flex flex-col justify-between space-y-4">
          <div>
            <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
              {t.quant.createExperiment}
            </h2>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              {locale === 'zh'
                ? '配置初始本金、交易摩擦费率与回测时间区间，生成确定性回测实验记录。'
                : 'Configure capital, transaction costs, and date horizon to generate a reproducible experiment record.'}
            </p>
          </div>

          <BacktestConfigForm
            strategies={strategies}
            selectedStrategyId={selectedStrategyId}
            symbol={symbol}
            benchmark={benchmark}
            startDate={startDate}
            endDate={endDate}
            initialCapital={initialCapital}
            commissionBps={commissionBps}
            slippageBps={slippageBps}
            isRunning={isRunning}
            activeExp={activeExp}
            onChangeStrategyId={setSelectedStrategyId}
            onChangeSymbol={setSymbol}
            onChangeBenchmark={setBenchmark}
            onChangeStartDate={setStartDate}
            onChangeEndDate={setEndDate}
            onChangeInitialCapital={setInitialCapital}
            onChangeCommissionBps={setCommissionBps}
            onChangeSlippageBps={setSlippageBps}
            onSubmit={handleRunBacktest}
          />

          <BacktestMetricsStrip activeExp={activeExp} />
        </div>
      </div>

      <BacktestChartsGrid activeExp={activeExp} tooltipStyle={tooltipStyle} />

      <ExperimentHistoryTable
        backtests={backtests}
        activeExperimentId={activeExperimentId}
        onSelectExperiment={setActiveExperimentId}
      />
    </div>
  );
};

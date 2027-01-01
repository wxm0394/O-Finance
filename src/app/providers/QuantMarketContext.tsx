import React, { createContext, useContext, useState, useCallback, useMemo } from 'react';
import {
  INITIAL_WATCHLIST,
  INITIAL_RESEARCH_REPORTS,
  ECONOMIC_CALENDAR_EVENTS,
  INITIAL_STRATEGIES,
  INITIAL_BACKTESTS,
} from '../../mocks/reports';
import { runDeterministicBacktest } from '../../utils/finance';
import type {
  MarketWatchItem,
  ResearchReportItem,
  EconomicCalendarEvent,
  QuantStrategy,
  BacktestExperiment,
} from '../../types';
import type { QuantMarketContextValue } from './types';
import { usePreferences } from './PreferencesContext';
import { useGovernance } from './GovernanceContext';

const QuantMarketContext = createContext<QuantMarketContextValue | undefined>(undefined);

export const QuantMarketProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { showToast } = usePreferences();
  const { appendAuditLog } = useGovernance();

  const [watchlist] = useState<MarketWatchItem[]>(INITIAL_WATCHLIST);
  const [researchReports] = useState<ResearchReportItem[]>(INITIAL_RESEARCH_REPORTS);
  const [economicCalendar] = useState<EconomicCalendarEvent[]>(ECONOMIC_CALENDAR_EVENTS);
  const [strategies] = useState<QuantStrategy[]>(INITIAL_STRATEGIES);
  const [backtests, setBacktests] = useState<BacktestExperiment[]>(INITIAL_BACKTESTS);

  const runSimulatedBacktest = useCallback<QuantMarketContextValue['runSimulatedBacktest']>(
    (params) => {
      const strat = strategies.find((s) => s.id === params.strategyId) || strategies[0];
      const exp = runDeterministicBacktest({
        ...params,
        strategyName: strat.name,
      });
      setBacktests((prev) => [exp, ...prev]);
      appendAuditLog({
        category: 'Assistant Execution',
        actor: 'Quant Lab Simulator',
        action: `Executed simulated backtest ${exp.id} (${strat.name} on ${params.symbol})`,
        target: exp.id,
        severity: 'Info',
        details: `Total Return: ${exp.metrics.totalReturnPct}%, Sharpe: ${exp.metrics.sharpeRatio} (SIMULATED).`,
      });
      showToast(`Simulated Backtest ${exp.id} completed (${params.symbol})`, 'success');
      return exp;
    },
    [strategies, appendAuditLog, showToast]
  );

  const value = useMemo<QuantMarketContextValue>(
    () => ({
      watchlist,
      researchReports,
      economicCalendar,
      strategies,
      backtests,
      runSimulatedBacktest,
    }),
    [watchlist, researchReports, economicCalendar, strategies, backtests, runSimulatedBacktest]
  );

  return <QuantMarketContext.Provider value={value}>{children}</QuantMarketContext.Provider>;
};

export function useQuantMarket(): QuantMarketContextValue {
  const ctx = useContext(QuantMarketContext);
  if (!ctx) throw new Error('useQuantMarket must be used within a QuantMarketProvider');
  return ctx;
}

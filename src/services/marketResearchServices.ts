import { ApiClient } from './api/client';
import {
  INITIAL_WATCHLIST,
  INITIAL_RESEARCH_REPORTS,
  ECONOMIC_CALENDAR_EVENTS,
  INITIAL_STRATEGIES,
  INITIAL_BACKTESTS,
} from '../mocks/reports';
import { runDeterministicBacktest } from '../utils/finance';

export const MarketDataService = {
  getWatchlist: () => ApiClient.request('/api/v1/market/watchlist', () => INITIAL_WATCHLIST),
  getEconomicCalendar: () => ApiClient.request('/api/v1/market/calendar', () => ECONOMIC_CALENDAR_EVENTS),
};

export const ResearchService = {
  getReports: () => ApiClient.request('/api/v1/market-intelligence/reports', () => INITIAL_RESEARCH_REPORTS),
  getStrategies: () => ApiClient.request('/api/v1/quant/strategies', () => INITIAL_STRATEGIES),
  getBacktests: () => ApiClient.request('/api/v1/quant/backtests', () => INITIAL_BACKTESTS),
  executeBacktest: (params: Parameters<typeof runDeterministicBacktest>[0]) =>
    ApiClient.request('/api/v1/quant/backtest', () => runDeterministicBacktest(params), {
      method: 'POST',
      body: JSON.stringify({
        strategy_id: params.strategyId,
        symbols: params.symbol ? [params.symbol] : ['AAPL'],
        start_date: params.startDate || '2025-01-01',
        end_date: params.endDate || '2025-12-31',
        initial_capital: params.initialCapital ?? 100000.0,
        commission_bps: params.commissionBps ?? 5.0,
        slippage_bps: params.slippageBps ?? 2.0,
      }),
    }),
  optimizePortfolio: (payload: {
    method: 'hrp' | 'black_litterman' | 'inverse_volatility';
    symbols: string[];
    max_weight?: number;
    views?: Record<string, number>;
    current_holdings?: Record<string, { quantity: number; price: number }>;
    available_cash?: number;
  }) =>
    ApiClient.request(
      '/api/v1/quant/optimize-portfolio',
      () => ({
        method: payload.method,
        symbols: payload.symbols,
        target_weights: {},
        posterior_expected_returns_pct: {},
        expected_annual_return_pct: 0,
        expected_annual_volatility_pct: 0,
        expected_sharpe_ratio: 0,
        diversification_ratio: 1,
        herfindahl_index: 0,
        max_weight_cap_pct: (payload.max_weight ?? 0.25) * 100,
        rebalance_plan: { trades: [], estimated_turnover_pct: 0, residual_cash: payload.available_cash ?? 0 },
      }),
      {
        method: 'POST',
        body: JSON.stringify(payload),
      }
    ),
  stageRebalance: (payload: {
    method: string;
    trades: Array<{
      symbol: string;
      side: 'BUY' | 'SELL';
      shares: number;
      estimated_price: number;
      broker?: 'ibkr' | 'schwab';
      account_id?: string;
    }>;
  }) =>
    ApiClient.request(
      '/api/v1/quant/stage-rebalance',
      () => ({
        status: 'PENDING_APPROVAL',
        staged_count: payload.trades.length,
        approval_ids: payload.trades.map((_, idx) => `APR-REBAL-${Date.now().toString().slice(-4)}-${idx + 1}`),
        message: `Staged ${payload.trades.length} dry-run rebalance order draft(s) to Approval Inbox (Demo Mode).`,
      }),
      {
        method: 'POST',
        body: JSON.stringify(payload),
      }
    ),
  getDailyAnalysisConnectorStatus: () =>
    ApiClient.request('/api/v1/market-intelligence/connector-status', () => ({
      serviceName: 'Daily Analysis Connector (daily_stock_analysis)',
      apiBaseUrl: 'http://127.0.0.1:8090/api/v1/reports',
      connectionStatus: 'Not Connected',
      lastReportSync: 'Never (Placeholder Interface Only)',
      latestReportDate: 'N/A — External Service Independent',
      boundaryPolicy: 'Read-Only External API · Zero Code/DB Merge',
    })),
};

import { AssetClass, CurrencyCode, PortfolioHolding } from '../../types';
import {
  calculatePortfolioAttributionAndTLH,
  optimizePortfolioAllocationLocal,
} from '../../utils/finance';

export type PortfolioSortField = 'marketValue' | 'returnPct' | 'unrealizedPnL';

export type PortfolioAnalyticsTab =
  | 'risk'
  | 'dividends'
  | 'performance'
  | 'beancount'
  | 'optimizer';

export interface PortfolioMetrics {
  totalMarketVal: number;
  totalCostBasis: number;
  unrealizedPnL: number;
  returnPct: number;
  totalRealized: number;
  totalDividends: number;
}

export interface ExposureSlice {
  name: string;
  val: number;
  pct: number;
}

export interface CurrencyExposureSlice {
  ccy: string;
  val: number;
  pct: number;
}

export interface ConcentrationHolding {
  holding: PortfolioHolding;
  valBase: number;
  weight: string;
  isOverCap: boolean;
}

export interface DividendRecord {
  id: string;
  exDate: string;
  payDate: string;
  symbol: string;
  security: string;
  account: string;
  grossAmount: number;
  withholdingTax: number;
  netAmount: number;
  currency: CurrencyCode;
  ledgerAccount: string;
}

export type BeancountAttributionResult = ReturnType<typeof calculatePortfolioAttributionAndTLH>;
export type PortfolioOptimizationResult = ReturnType<typeof optimizePortfolioAllocationLocal>;

export const ASSET_CLASSES: AssetClass[] = [
  'US Equities',
  'International Equities',
  'ETFs',
  'Bonds',
  'REITs',
  'Crypto',
  'Other Assets',
];

export const DIVIDEND_HISTORY_YTD: DividendRecord[] = [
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

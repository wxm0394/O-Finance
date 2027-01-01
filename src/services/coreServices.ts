import { ApiClient } from './api/client';
import { INITIAL_ACCOUNTS, INITIAL_CONNECTORS } from '../mocks/accounts';
import { INITIAL_HOLDINGS } from '../mocks/portfolio';
import { INITIAL_TRANSACTIONS, INITIAL_JOURNAL_ENTRIES } from '../mocks/transactions';
import { NET_WORTH_HISTORY_12M, CASH_FLOW_12M } from '../mocks/reports';
import { CurrencyCode } from '../types';

export const AccountService = {
  getAccounts: () => ApiClient.request('/api/v1/accounts', () => INITIAL_ACCOUNTS),
  getConnectors: () => ApiClient.request('/api/v1/connectors', () => INITIAL_CONNECTORS),
};

export const TransactionService = {
  getTransactions: () => ApiClient.request('/api/v1/transactions', () => INITIAL_TRANSACTIONS),
};

export const LedgerService = {
  getJournalEntries: () => ApiClient.request('/api/v1/ledger/entries', () => INITIAL_JOURNAL_ENTRIES),
  getAnalytics: (baseCurrency: CurrencyCode = 'USD') =>
    ApiClient.request(`/api/v1/ledger/analytics?base_currency=${baseCurrency}`, () => ({
      base_currency: baseCurrency,
      ending_nav: 0,
      total_cash: 0,
      total_invested: 0,
      twr_pct: 0,
      xirr_pct: 0,
      cash_drag_pct: 0,
      risk_free_rate_pct: 4.5,
      estimated_annual_cash_drag_cost: 0,
      open_lots: [],
      tlh_candidates: [],
      wash_sale_warnings: [],
      total_estimated_tax_shield: 0,
    })),
  getFavaStatus: () =>
    ApiClient.request('/api/v1/ledger/status', () => ({
      serviceStatus: 'Placeholder Integration (Local Fava Not Running)',
      favaUrl: 'http://127.0.0.1:5000',
      ledgerFilePath: '~/o-finance/ledger/main.beancount (Simulated Path)',
      lastValidated: '2026-11-02 14:16:05 UTC',
      isBalanced: true,
    })),
  importCsvStatement: (rows: Array<Record<string, any>> | string) =>
    ApiClient.request(
      '/api/v1/ledger/import-csv',
      () => ({
        success: true,
        total_rows: Array.isArray(rows) ? rows.length : 1,
        directly_posted: Array.isArray(rows) ? rows.length : 1,
        pending_approval: 0,
      }),
      {
        method: 'POST',
        body: typeof rows === 'string' ? rows : JSON.stringify({ rows }),
      }
    ),
  postApprovedEntry: (payload: {
    approval_task_id: string;
    beancount_file_path?: string;
  }) =>
    ApiClient.request(
      '/api/v1/ledger/post-approved',
      () => ({
        success: true,
        message: 'Approved entry appended to Beancount file',
        task_id: payload.approval_task_id,
      }),
      {
        method: 'POST',
        body: JSON.stringify(payload),
      }
    ),
};

export const PortfolioService = {
  getHoldings: () => ApiClient.request('/api/v1/portfolio/holdings', () => INITIAL_HOLDINGS),
  getNetWorthHistory: () => ApiClient.request('/api/v1/portfolio/history', () => NET_WORTH_HISTORY_12M),
  getCashFlowHistory: () => ApiClient.request('/api/v1/portfolio/cashflow', () => CASH_FLOW_12M),
};

export const SyncService = {
  triggerSimulatedSync: (targetInstitution?: string) =>
    ApiClient.request('/api/v1/sync/trigger', () => ({
      timestamp: new Date().toISOString().replace('T', ' ').slice(0, 19) + ' UTC',
      status: 'Simulated Sync Completed — No Real Financial Institution Connected',
      target: targetInstitution || 'All Demo Accounts',
    })),
};

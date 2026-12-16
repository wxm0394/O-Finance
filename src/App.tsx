/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { Suspense, lazy } from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { I18nProvider } from './i18n';
import { OFinanceProvider } from './app/providers/OFinanceContext';
import { WorkstationShell } from './app/layout/WorkstationShell';
import { OverviewPage } from './pages/overview/OverviewPage';

const AccountsPage = lazy(() =>
  import('./pages/accounts/AccountsPage').then((m) => ({ default: m.AccountsPage }))
);
const TransactionsPage = lazy(() =>
  import('./pages/transactions/TransactionsPage').then((m) => ({ default: m.TransactionsPage }))
);
const AccountingPage = lazy(() =>
  import('./pages/accounting/AccountingPage').then((m) => ({ default: m.AccountingPage }))
);
const PortfolioPage = lazy(() =>
  import('./pages/portfolio/PortfolioPage').then((m) => ({ default: m.PortfolioPage }))
);
const MarketIntelligencePage = lazy(() =>
  import('./pages/market-intelligence/MarketIntelligencePage').then((m) => ({
    default: m.MarketIntelligencePage,
  }))
);
const QuantLabPage = lazy(() =>
  import('./pages/quant-lab/QuantLabPage').then((m) => ({ default: m.QuantLabPage }))
);
const AgentCenterPage = lazy(() =>
  import('./pages/agent-center/AgentCenterPage').then((m) => ({ default: m.AgentCenterPage }))
);
const ApprovalInboxPage = lazy(() =>
  import('./pages/approvals/ApprovalInboxPage').then((m) => ({ default: m.ApprovalInboxPage }))
);
const AuditSecurityPage = lazy(() =>
  import('./pages/audit/AuditSecurityPage').then((m) => ({ default: m.AuditSecurityPage }))
);
const SettingsPage = lazy(() =>
  import('./pages/settings/SettingsPage').then((m) => ({ default: m.SettingsPage }))
);

const RouteFallback: React.FC = () => (
  <div className="p-6 space-y-4 animate-pulse">
    <div className="h-6 w-48 rounded bg-slate-200 dark:bg-slate-800" />
    <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
      <div className="h-20 rounded bg-slate-200 dark:bg-slate-800" />
      <div className="h-20 rounded bg-slate-200 dark:bg-slate-800" />
      <div className="h-20 rounded bg-slate-200 dark:bg-slate-800" />
      <div className="h-20 rounded bg-slate-200 dark:bg-slate-800" />
    </div>
    <div className="h-64 rounded bg-slate-200 dark:bg-slate-800" />
  </div>
);

export default function App() {
  return (
    <I18nProvider>
      <OFinanceProvider>
        <BrowserRouter>
          <Suspense fallback={<RouteFallback />}>
            <Routes>
              <Route path="/" element={<WorkstationShell />}>
                <Route index element={<OverviewPage />} />
                <Route path="accounts" element={<AccountsPage />} />
                <Route path="transactions" element={<TransactionsPage />} />
                <Route path="accounting" element={<AccountingPage />} />
                <Route path="portfolio" element={<PortfolioPage />} />
                <Route path="market-intelligence" element={<MarketIntelligencePage />} />
                <Route path="quant-lab" element={<QuantLabPage />} />
                <Route path="agent-center" element={<AgentCenterPage />} />
                <Route path="approvals" element={<ApprovalInboxPage />} />
                <Route path="audit" element={<AuditSecurityPage />} />
                <Route path="settings" element={<SettingsPage />} />
                <Route path="*" element={<Navigate to="/" replace />} />
              </Route>
            </Routes>
          </Suspense>
        </BrowserRouter>
      </OFinanceProvider>
    </I18nProvider>
  );
}

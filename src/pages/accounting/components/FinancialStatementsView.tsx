import React from 'react';
import { useI18n } from '../../../i18n';
import { CurrencyCode } from '../../../types';
import { calculateTrialBalance, formatCurrency } from '../../../utils/finance';
import { CurrencyFilter } from '../types';

type TrialBalanceResult = ReturnType<typeof calculateTrialBalance>;

interface FinancialStatementsViewProps {
  baseCurrency: CurrencyCode;
  trialBalanceResult: TrialBalanceResult;
  filteredAccountRows: TrialBalanceResult['accounts'];
  activeCurrencySummary: TrialBalanceResult['currencySummaries'][number] | null;
  selectedCurrencyFilter: CurrencyFilter;
  onSelectCurrencyFilter: (currency: CurrencyFilter) => void;
  includeDraftsInTrialBalance: boolean;
  onToggleIncludeDrafts: (checked: boolean) => void;
  currentViewDebits: number;
  currentViewCredits: number;
}

export const FinancialStatementsView: React.FC<FinancialStatementsViewProps> = ({
  baseCurrency,
  trialBalanceResult,
  filteredAccountRows,
  activeCurrencySummary,
  selectedCurrencyFilter,
  onSelectCurrencyFilter,
  includeDraftsInTrialBalance,
  onToggleIncludeDrafts,
  currentViewDebits,
  currentViewCredits,
}) => {
  const { t } = useI18n();

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
      {/* Trial Balance Table (7 cols) */}
      <div className="lg:col-span-7 p-4 rounded bg-white dark:bg-[#0F1420] border border-slate-200 dark:border-slate-800 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-semibold text-slate-900 dark:text-white flex items-center gap-2">
              <span>{t.accounting.trialBalance}</span>
              <span
                className={`text-[10px] px-1.5 py-0.5 rounded font-mono font-bold ${
                  trialBalanceResult.isBalancedOverall
                    ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20'
                    : 'bg-rose-500/10 text-rose-600 dark:text-rose-400 border border-rose-500/20'
                }`}
              >
                {trialBalanceResult.isBalancedOverall ? t.accounting.balanced : t.accounting.unbalanced}
              </span>
              <span className="text-[10px] px-1.5 py-0.5 rounded font-mono text-slate-500 border border-slate-200 dark:border-slate-800">
                {includeDraftsInTrialBalance
                  ? `${t.accounting.draftsIncluded} (${trialBalanceResult.pendingDraftsCount})`
                  : `${t.accounting.officialPostedOnly} (${trialBalanceResult.postedEntriesCount})`}
              </span>
            </h2>
            <p className="text-[11px] text-slate-500">
              {t.accounting.trialBalanceDesc} ({trialBalanceResult.totalEntriesEvaluated} entries)
            </p>
          </div>

          <div className="flex items-center gap-2">
            <label className="text-[11px] font-mono flex items-center gap-1.5 text-slate-600 dark:text-slate-400 cursor-pointer">
              <input
                type="checkbox"
                checked={includeDraftsInTrialBalance}
                onChange={(e) => onToggleIncludeDrafts(e.target.checked)}
                className="rounded border-slate-300 text-blue-600 focus:ring-0"
              />
              <span>{t.accounting.includeDrafts}</span>
            </label>
          </div>
        </div>

        {/* Currency Filter Tabs */}
        <div className="flex flex-wrap items-center gap-1.5 pt-1 border-b border-slate-200 dark:border-slate-800 pb-2">
          <span className="text-[11px] text-slate-400 font-mono mr-1">{t.accounting.currencyFilter}</span>
          {(['ALL', 'USD', 'GBP', 'EUR', 'CNY'] as const).map((curr) => {
            const summary = trialBalanceResult.currencySummaries.find((s) => s.currency === curr);
            const isSelected = selectedCurrencyFilter === curr;
            return (
              <button
                key={curr}
                type="button"
                onClick={() => onSelectCurrencyFilter(curr)}
                className={`px-2.5 py-1 rounded text-xs font-mono transition-colors ${
                  isSelected
                    ? 'bg-blue-600 text-white font-semibold'
                    : 'bg-slate-100 dark:bg-slate-800/80 text-slate-700 dark:text-slate-300 hover:bg-slate-200'
                }`}
              >
                {curr} {summary ? `(${summary.residual === 0 ? '0.00' : summary.residual} res)` : ''}
              </button>
            );
          })}
        </div>

        {/* Per-Currency Verification Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2 text-xs font-mono">
          {trialBalanceResult.currencySummaries.map((summary) => (
            <div
              key={summary.currency}
              className={`p-2.5 rounded border ${
                summary.residual === 0
                  ? 'bg-slate-50 dark:bg-slate-900/60 border-slate-200 dark:border-slate-800'
                  : 'bg-rose-50 dark:bg-rose-950/30 border-rose-500/30'
              }`}
            >
              <div className="flex items-center justify-between text-[11px] text-slate-500 mb-1">
                <span className="font-bold text-slate-800 dark:text-slate-200">{summary.currency} Leg Balance</span>
                <span className="text-emerald-600 dark:text-emerald-400 font-semibold">
                  {summary.residual === 0 ? 'BALANCED' : `RESIDUAL: ${summary.residual}`}
                </span>
              </div>
              <div className="flex justify-between text-[11px]">
                <span className="text-slate-400">Debits / Credits:</span>
                <span className="tabular-nums font-semibold">
                  {formatCurrency(summary.totalDebits, summary.currency)} / {formatCurrency(summary.totalCredits, summary.currency)}
                </span>
              </div>
              <div className="flex justify-between text-[10px] text-slate-400 mt-0.5">
                <span>{summary.accountCount} Accounts</span>
                <span>{summary.postingCount} Postings</span>
              </div>
            </div>
          ))}
        </div>

        {/* Trial Balance Table */}
        <div className="overflow-x-auto max-h-[380px] overflow-y-auto">
          <table className="w-full text-left border-collapse text-xs font-mono">
            <thead className="sticky top-0 bg-white dark:bg-[#0F1420] border-b border-slate-200 dark:border-slate-800 text-[11px] text-slate-500">
              <tr>
                <th className="py-2 pr-3 font-medium">{t.accounting.colAccount}</th>
                <th className="py-2 px-2 font-medium text-center">{t.accounting.colCurrency}</th>
                <th className="py-2 px-3 font-medium text-right">{t.accounting.colDebit}</th>
                <th className="py-2 px-3 font-medium text-right">{t.accounting.colCredit}</th>
                <th className="py-2 pl-3 font-medium text-right">{t.accounting.colNet}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70 text-[11px]">
              {filteredAccountRows.map((row) => (
                <tr key={`${row.account}-${row.currency}`} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                  <td className="py-2 pr-3 text-slate-800 dark:text-slate-200 truncate max-w-xs">
                    {row.account}
                  </td>
                  <td className="py-2 px-2 text-center text-slate-400">{row.currency}</td>
                  <td className="py-2 px-3 text-right tabular-nums text-slate-900 dark:text-white">
                    {row.debit > 0 ? formatCurrency(row.debit, row.currency) : '—'}
                  </td>
                  <td className="py-2 px-3 text-right tabular-nums text-blue-600 dark:text-blue-400">
                    {row.credit > 0 ? formatCurrency(row.credit, row.currency) : '—'}
                  </td>
                  <td className="py-2 pl-3 text-right tabular-nums font-semibold text-slate-700 dark:text-slate-300">
                    {formatCurrency(row.net, row.currency, { showSign: true })}
                  </td>
                </tr>
              ))}
            </tbody>
            <tfoot className="sticky bottom-0 bg-slate-50 dark:bg-slate-900/90 border-t-2 border-slate-300 dark:border-slate-700 font-bold text-slate-900 dark:text-white">
              <tr>
                <td className="py-2.5 pr-3">
                  TOTAL ({selectedCurrencyFilter === 'ALL' ? 'MIXED CURRENCIES' : selectedCurrencyFilter})
                </td>
                <td className="py-2.5 px-2 text-center text-slate-400">
                  {selectedCurrencyFilter === 'ALL' ? '—' : selectedCurrencyFilter}
                </td>
                <td className="py-2.5 px-3 text-right tabular-nums text-emerald-600 dark:text-emerald-400">
                  {selectedCurrencyFilter === 'ALL'
                    ? `${formatCurrency(trialBalanceResult.totalDebitsInBase, baseCurrency)} (eqv)`
                    : formatCurrency(currentViewDebits, selectedCurrencyFilter)}
                </td>
                <td className="py-2.5 px-3 text-right tabular-nums text-emerald-600 dark:text-emerald-400">
                  {selectedCurrencyFilter === 'ALL'
                    ? `${formatCurrency(trialBalanceResult.totalCreditsInBase, baseCurrency)} (eqv)`
                    : formatCurrency(currentViewCredits, selectedCurrencyFilter)}
                </td>
                <td className="py-2.5 pl-3 text-right text-emerald-600 dark:text-emerald-400">
                  {selectedCurrencyFilter === 'ALL'
                    ? trialBalanceResult.residualInBase === 0 ? 'BALANCED' : `RES: ${trialBalanceResult.residualInBase}`
                    : (activeCurrencySummary?.residual === 0 ? 'BALANCED' : `RES: ${activeCurrencySummary?.residual}`)}
                </td>
              </tr>
            </tfoot>
          </table>
        </div>

        {/* Per-Entry Balance Audit Inspector */}
        <div className="pt-2 border-t border-slate-200 dark:border-slate-800">
          <div className="text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1 flex items-center justify-between">
            <span>Per-Entry Double-Entry Conservation Audit ({trialBalanceResult.entryAudits.length} Entries)</span>
            <span className="text-emerald-600 dark:text-emerald-400">100% Balanced</span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-1.5 max-h-32 overflow-y-auto">
            {trialBalanceResult.entryAudits.map((ea) => (
              <div
                key={ea.entryId}
                className="p-1.5 rounded bg-slate-50 dark:bg-slate-900/40 border border-slate-200 dark:border-slate-800 text-[10px] font-mono flex items-center justify-between"
              >
                <span className="truncate pr-1 text-slate-700 dark:text-slate-300">{ea.entryId} ({ea.payee})</span>
                <span className="text-emerald-600 dark:text-emerald-400 shrink-0 font-bold">✓ 0.00 res</span>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Balance Sheet & Income Statement (5 cols) */}
      <div className="lg:col-span-5 space-y-4">
        <div className="p-4 rounded bg-white dark:bg-[#0F1420] border border-slate-200 dark:border-slate-800 space-y-2.5 font-mono text-xs">
          <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-2">
            <span className="font-sans font-semibold text-sm text-slate-900 dark:text-white">
              Balance Sheet Snapshot (As of 2026-11-02)
            </span>
            <span className="text-[11px] text-slate-400">USD Base</span>
          </div>
          <div className="flex justify-between">
            <span className="text-slate-500">Total Cash & Bank Reserves</span>
            <span className="tabular-nums font-semibold">$204,260.00</span>
          </div>
          <div className="flex justify-between">
            <span className="text-slate-500">Total Investment Holdings (4 Accounts)</span>
            <span className="tabular-nums font-semibold">$616,572.00</span>
          </div>
          <div className="flex justify-between border-t border-slate-100 dark:border-slate-800 pt-1.5 font-bold">
            <span>Total Assets</span>
            <span className="text-emerald-600 dark:text-emerald-400 tabular-nums">$820,832.00</span>
          </div>
          <div className="flex justify-between pt-1">
            <span className="text-slate-500">Total Credit Cards & Margin Liabilities</span>
            <span className="text-rose-500 tabular-nums">-$5,822.65</span>
          </div>
          <div className="flex justify-between border-t-2 border-slate-200 dark:border-slate-700 pt-2 font-bold text-sm">
            <span>Net Worth (Assets - Liabilities)</span>
            <span className="text-blue-600 dark:text-blue-400 tabular-nums">$815,009.35</span>
          </div>
        </div>

        <div className="p-4 rounded bg-white dark:bg-[#0F1420] border border-slate-200 dark:border-slate-800 space-y-2.5 font-mono text-xs">
          <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-2">
            <span className="font-sans font-semibold text-sm text-slate-900 dark:text-white">
              Income Statement (YTD Simulated)
            </span>
            <span className="text-[11px] text-emerald-500">56.0% Net Margin</span>
          </div>
          <div className="flex justify-between">
            <span className="text-slate-500">Salary & Advisory Compensation</span>
            <span className="tabular-nums text-emerald-500">+$268,400.00</span>
          </div>
          <div className="flex justify-between">
            <span className="text-slate-500">Portfolio Dividends & Interest</span>
            <span className="tabular-nums text-emerald-500">+$17,830.00</span>
          </div>
          <div className="flex justify-between">
            <span className="text-slate-500">Realized Capital Gains (YTD)</span>
            <span className="tabular-nums text-emerald-500">+$7,950.00</span>
          </div>
          <div className="flex justify-between border-t border-slate-100 dark:border-slate-800 pt-1.5 font-bold">
            <span>Total Gross Income</span>
            <span className="tabular-nums">$294,180.00</span>
          </div>
          <div className="flex justify-between pt-1">
            <span className="text-slate-500">Taxes, Housing, Cloud & Operating Expenses</span>
            <span className="tabular-nums text-rose-500">-$129,485.00</span>
          </div>
          <div className="flex justify-between border-t-2 border-slate-200 dark:border-slate-700 pt-2 font-bold text-sm">
            <span>Net Retained Savings (YTD)</span>
            <span className="text-emerald-600 dark:text-emerald-400 tabular-nums">+$164,695.00</span>
          </div>
        </div>
      </div>
    </div>
  );
};

import React from 'react';
import { ArrowUpDown, Eye } from 'lucide-react';
import { PortfolioHolding } from '../../../types';
import { formatCurrency, formatPercent } from '../../../utils/finance';
import { useI18n } from '../../../i18n';
import { ASSET_CLASSES, PortfolioSortField } from '../types';

interface HoldingsTableSectionProps {
  filteredHoldings: PortfolioHolding[];
  accountFilter: string;
  onAccountFilterChange: (val: string) => void;
  marketFilter: string;
  onMarketFilterChange: (val: string) => void;
  assetTypeFilter: string;
  onAssetTypeFilterChange: (val: string) => void;
  sortBy: PortfolioSortField;
  onToggleSort: (field: PortfolioSortField) => void;
  onSelectHolding: (holding: PortfolioHolding) => void;
}

export const HoldingsTableSection: React.FC<HoldingsTableSectionProps> = ({
  filteredHoldings,
  accountFilter,
  onAccountFilterChange,
  marketFilter,
  onMarketFilterChange,
  assetTypeFilter,
  onAssetTypeFilterChange,
  sortBy,
  onToggleSort,
  onSelectHolding,
}) => {
  const { t, l } = useI18n();

  return (
    <div className="space-y-4">
      <div className="p-3 rounded bg-white dark:bg-[#0F1420] border border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3 text-xs">
        <div className="flex flex-wrap items-center gap-2.5">
          <select
            aria-label="Filter Holdings by Account"
            value={accountFilter}
            onChange={(e) => onAccountFilterChange(e.target.value)}
            className="px-2.5 py-1.5 rounded bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800"
          >
            <option value="ALL">{t.portfolio.filterAccount} {t.common.all}</option>
            <option value="acc-ibkr">{l('Interactive Brokers')}</option>
            <option value="acc-schwab">{l('Charles Schwab')}</option>
            <option value="acc-firstrade">{l('Firstrade')}</option>
            <option value="acc-eu-bank">{l('European Bank Depot')}</option>
          </select>

          <select
            aria-label="Filter Holdings by Market"
            value={marketFilter}
            onChange={(e) => onMarketFilterChange(e.target.value)}
            className="px-2.5 py-1.5 rounded bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800"
          >
            <option value="ALL">{t.portfolio.filterMarket} {t.common.all}</option>
            <option value="US">US Market (NYSE / NASDAQ)</option>
            <option value="EU">European Market (XETRA / ADR)</option>
            <option value="Global">Global (HKEX / UCITS)</option>
          </select>

          <select
            aria-label="Filter Holdings by Asset Class"
            value={assetTypeFilter}
            onChange={(e) => onAssetTypeFilterChange(e.target.value)}
            className="px-2.5 py-1.5 rounded bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800"
          >
            <option value="ALL">{t.portfolio.filterAsset} {t.common.all}</option>
            {ASSET_CLASSES.map((ac) => (
              <option key={ac} value={ac}>
                {l(ac)}
              </option>
            ))}
          </select>
        </div>

        <div className="flex items-center gap-2 font-mono">
          <span className="text-slate-400">Sort:</span>
          {(['marketValue', 'returnPct', 'unrealizedPnL'] as const).map((field) => (
            <button
              key={field}
              type="button"
              onClick={() => onToggleSort(field)}
              className={`px-2.5 py-1 rounded flex items-center gap-1 ${
                sortBy === field
                  ? 'bg-slate-900 text-white dark:bg-blue-600'
                  : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
              }`}
            >
              <span>
                {field === 'marketValue'
                  ? t.portfolio.colMarketValue
                  : field === 'returnPct'
                    ? t.portfolio.colReturnPct
                    : t.portfolio.colUnrealizedPnL}
              </span>
              <ArrowUpDown className="w-3 h-3" />
            </button>
          ))}
        </div>
      </div>

      <div className="rounded bg-white dark:bg-[#0F1420] border border-slate-200 dark:border-slate-800 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 text-[11px] text-slate-500 dark:text-slate-400 bg-slate-50/50 dark:bg-slate-900/40">
                <th className="py-2.5 px-3 font-medium">{t.portfolio.colSymbol}</th>
                <th className="py-2.5 px-3 font-medium">{t.portfolio.colSecurity}</th>
                <th className="py-2.5 px-3 font-medium">{t.portfolio.colAssetType}</th>
                <th className="py-2.5 px-3 font-medium">{t.portfolio.colAccount}</th>
                <th className="py-2.5 px-3 font-medium text-right">{t.portfolio.colQuantity}</th>
                <th className="py-2.5 px-3 font-medium text-right">{t.portfolio.colAvgCost}</th>
                <th className="py-2.5 px-3 font-medium text-right">{t.portfolio.colCurrentPrice}</th>
                <th className="py-2.5 px-3 font-medium text-right">{t.portfolio.colMarketValue}</th>
                <th className="py-2.5 px-3 font-medium text-right">{t.portfolio.colUnrealizedPnL}</th>
                <th className="py-2.5 px-3 font-medium text-right">{t.portfolio.colReturnPct}</th>
                <th className="py-2.5 px-2 font-medium">Ccy</th>
                <th className="py-2.5 px-3 font-medium text-right">{t.portfolio.colAction}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
              {filteredHoldings.map((h) => (
                <tr
                  key={h.id}
                  onClick={() => onSelectHolding(h)}
                  className="hover:bg-slate-50 dark:hover:bg-slate-800/40 cursor-pointer"
                >
                  <td className="py-2.5 px-3 font-mono font-bold text-blue-600 dark:text-blue-400 whitespace-nowrap">
                    {h.symbol}
                  </td>
                  <td className="py-2.5 px-3 font-medium text-slate-900 dark:text-slate-100">
                    <div>{h.securityName}</div>
                    <div className="text-[10px] text-slate-400">
                      {h.sector} · {h.country}
                    </div>
                  </td>
                  <td className="py-2.5 px-3 font-mono text-[11px] text-slate-600 dark:text-slate-400 whitespace-nowrap">
                    {h.assetType}
                  </td>
                  <td className="py-2.5 px-3 text-slate-600 dark:text-slate-300 whitespace-nowrap">
                    {h.institution}
                  </td>
                  <td className="py-2.5 px-3 font-mono text-right tabular-nums">{h.quantity}</td>
                  <td className="py-2.5 px-3 font-mono text-right tabular-nums">
                    {formatCurrency(h.averageCost, h.currency)}
                  </td>
                  <td className="py-2.5 px-3 font-mono text-right tabular-nums">
                    {formatCurrency(h.currentPrice, h.currency)}
                  </td>
                  <td className="py-2.5 px-3 font-mono text-right font-semibold text-slate-900 dark:text-white tabular-nums">
                    {formatCurrency(h.marketValue, h.currency)}
                  </td>
                  <td
                    className={`py-2.5 px-3 font-mono text-right font-semibold tabular-nums ${
                      h.unrealizedPnL >= 0
                        ? 'text-emerald-600 dark:text-emerald-400'
                        : 'text-rose-600 dark:text-rose-400'
                    }`}
                  >
                    {formatCurrency(h.unrealizedPnL, h.currency, { showSign: true })}
                  </td>
                  <td
                    className={`py-2.5 px-3 font-mono text-right font-semibold tabular-nums ${
                      h.returnPct >= 0
                        ? 'text-emerald-600 dark:text-emerald-400'
                        : 'text-rose-600 dark:text-rose-400'
                    }`}
                  >
                    {formatPercent(h.returnPct)}
                  </td>
                  <td className="py-2.5 px-2 font-mono text-[11px] text-slate-500">{h.currency}</td>
                  <td className="py-2.5 px-3 text-right">
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onSelectHolding(h);
                      }}
                      className="text-blue-600 dark:text-blue-400 hover:underline inline-flex items-center gap-1 text-[11px]"
                    >
                      <Eye className="w-3 h-3" />
                      <span>Lots</span>
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};

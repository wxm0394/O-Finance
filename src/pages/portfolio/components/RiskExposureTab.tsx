import React from 'react';
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, Cell } from 'recharts';
import { CurrencyCode } from '../../../types';
import { formatCurrency } from '../../../utils/finance';
import { ConcentrationHolding, CurrencyExposureSlice, ExposureSlice } from '../types';

interface RiskExposureTabProps {
  sectorExposure: ExposureSlice[];
  countryExposure: ExposureSlice[];
  currencyExposure: CurrencyExposureSlice[];
  topConcentrationHoldings: ConcentrationHolding[];
  baseCurrency: CurrencyCode;
  tooltipStyle: React.CSSProperties;
}

export const RiskExposureTab: React.FC<RiskExposureTabProps> = ({
  sectorExposure,
  countryExposure,
  currencyExposure,
  topConcentrationHoldings,
  baseCurrency,
  tooltipStyle,
}) => {
  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
      <div className="lg:col-span-5 p-4 rounded bg-white dark:bg-[#0F1420] border border-slate-200 dark:border-slate-800 space-y-4">
        <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
          Sector & Country Exposure (Simulated)
        </h2>

        <div className="h-48 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={sectorExposure.slice(0, 6)} layout="vertical" margin={{ left: 10, right: 16 }}>
              <XAxis type="number" tick={{ fontSize: 10, fill: '#94A3B8' }} unit="%" />
              <YAxis dataKey="name" type="category" width={135} tick={{ fontSize: 10, fill: '#94A3B8' }} />
              <Tooltip contentStyle={tooltipStyle} formatter={(val: unknown) => `${val}%`} />
              <Bar dataKey="pct" fill="#3B82F6" radius={[0, 3, 3, 0]}>
                {sectorExposure.slice(0, 6).map((entry, idx) => (
                  <Cell key={idx} fill={entry.pct > 40 ? '#F59E0B' : '#3B82F6'} />
                ))}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>

        <div className="pt-2 border-t border-slate-100 dark:border-slate-800 space-y-1.5 text-xs font-mono">
          <div className="text-[11px] font-semibold text-slate-400">Geographic & Currency Exposure</div>
          {countryExposure.map((c) => (
            <div key={c.name} className="flex items-center justify-between text-[11px]">
              <span className="text-slate-600 dark:text-slate-300">{c.name}</span>
              <span className="tabular-nums">
                {formatCurrency(c.val, baseCurrency, { compact: true })} ({c.pct}%)
              </span>
            </div>
          ))}
          <div className="pt-1.5 mt-1.5 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between text-[11px] text-blue-500">
            <span>Holdings Currency Split:</span>
            <span>{currencyExposure.map((ce) => `${ce.ccy} ${ce.pct}%`).join(' · ')}</span>
          </div>
        </div>
      </div>

      <div className="lg:col-span-4 p-4 rounded bg-white dark:bg-[#0F1420] border border-slate-200 dark:border-slate-800 space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
            Individual Position Concentration (Top 10)
          </h2>
          <span className="text-[11px] font-mono text-amber-500">Policy Cap: 12.0%</span>
        </div>

        <div className="space-y-2 text-xs font-mono">
          {topConcentrationHoldings.map(({ holding: h, weight, isOverCap }, i) => (
            <div key={h.id} className="flex items-center justify-between text-[11px]">
              <span className="text-slate-700 dark:text-slate-300 truncate">
                {i + 1}. <strong>{h.symbol}</strong> ({h.institution.split(' ')[0]})
              </span>
              <span
                className={`tabular-nums ${
                  isOverCap
                    ? 'text-amber-600 dark:text-amber-400 font-bold'
                    : 'text-slate-900 dark:text-slate-100'
                }`}
              >
                {weight}% {isOverCap ? '(!)' : ''}
              </span>
            </div>
          ))}
        </div>
      </div>

      <div className="lg:col-span-3 p-4 rounded bg-white dark:bg-[#0F1420] border border-slate-200 dark:border-slate-800 flex flex-col justify-between space-y-4">
        <div>
          <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
            Risk & Correlation Metrics (SIMULATED)
          </h2>
          <p className="text-[11px] text-slate-500 dark:text-slate-400">
            252-Day Historical Risk Estimates
          </p>
        </div>

        <div className="space-y-2.5 font-mono text-xs">
          <div className="p-2.5 rounded bg-slate-50 dark:bg-slate-900/70 border border-slate-200 dark:border-slate-800 flex justify-between">
            <span className="text-slate-500">Portfolio Volatility</span>
            <span className="font-bold">11.40% ann.</span>
          </div>
          <div className="p-2.5 rounded bg-slate-50 dark:bg-slate-900/70 border border-slate-200 dark:border-slate-800 flex justify-between">
            <span className="text-slate-500">Maximum Drawdown</span>
            <span className="font-bold text-rose-500">-4.82% (12M)</span>
          </div>
          <div className="p-2.5 rounded bg-slate-50 dark:bg-slate-900/70 border border-slate-200 dark:border-slate-800 flex justify-between">
            <span className="text-slate-500">Sharpe Ratio (Rf=4.5%)</span>
            <span className="font-bold text-emerald-500">1.74</span>
          </div>
          <div className="p-2.5 rounded bg-slate-50 dark:bg-slate-900/70 border border-slate-200 dark:border-slate-800 flex justify-between">
            <span className="text-slate-500">Beta vs S&P 500</span>
            <span className="font-bold">0.84</span>
          </div>
        </div>

        <div className="p-2.5 rounded bg-slate-50 dark:bg-slate-900/70 border border-slate-200 dark:border-slate-800 text-[11px] font-mono space-y-1">
          <div className="text-slate-400 font-semibold">Pairwise Correlation (Sim)</div>
          <div className="flex justify-between">
            <span>NVDA ↔ TSM:</span>
            <span className="text-amber-500">+0.78 (High)</span>
          </div>
          <div className="flex justify-between">
            <span>VOO ↔ TLT:</span>
            <span className="text-emerald-500">-0.31 (Diversifier)</span>
          </div>
          <div className="flex justify-between">
            <span>VOO ↔ GLD:</span>
            <span className="text-blue-400">+0.08 (Uncorrelated)</span>
          </div>
        </div>
      </div>
    </div>
  );
};

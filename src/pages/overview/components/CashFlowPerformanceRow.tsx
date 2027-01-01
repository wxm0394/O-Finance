import React from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { useI18n } from '../../../i18n';
import { CurrencyCode } from '../../../types';
import { AggregatedWealthSummary, formatCurrency } from '../../../utils/finance';
import { ScaledCashFlowPoint, ScaledHistoryPoint } from '../hooks/useOverviewMetrics';

interface CashFlowPerformanceRowProps {
  baseCurrency: CurrencyCode;
  scaledCashFlow: ScaledCashFlowPoint[];
  filteredHistory: ScaledHistoryPoint[];
  currencyExposure: AggregatedWealthSummary['currencyExposure'];
  tooltipStyle: React.CSSProperties;
}

export const CashFlowPerformanceRow: React.FC<CashFlowPerformanceRowProps> = ({
  baseCurrency,
  scaledCashFlow,
  filteredHistory,
  currencyExposure,
  tooltipStyle,
}) => {
  const { t } = useI18n();

  return (
    <>
      {/* 3. Cash Flow Trend (5 cols) */}
      <div className="lg:col-span-5 p-4 rounded bg-white dark:bg-[#0F1420] border border-slate-200 dark:border-slate-800">
        <div className="mb-3">
          <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
            {t.overview.monthlyCashFlow} ({baseCurrency})
          </h2>
          <p className="text-[11px] text-slate-500 dark:text-slate-400">
            {t.overview.monthlyCashFlowSub}
          </p>
        </div>
        <div className="h-56 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={scaledCashFlow} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#334155" opacity={0.25} />
              <XAxis dataKey="month" tick={{ fontSize: 10, fill: '#94A3B8' }} />
              <YAxis
                tick={{ fontSize: 10, fill: '#94A3B8' }}
                tickFormatter={(v) => formatCurrency(v, baseCurrency, { compact: true })}
              />
              <Tooltip
                contentStyle={tooltipStyle}
                formatter={(val: unknown) => formatCurrency(Number(val) || 0, baseCurrency)}
              />
              <Legend wrapperStyle={{ fontSize: '11px' }} />
              <Bar dataKey="Inflow" fill="#10B981" radius={[2, 2, 0, 0]} />
              <Bar dataKey="Outflow" fill="#EF4444" radius={[2, 2, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* 4. Investment Performance vs Benchmark (4 cols) */}
      <div className="lg:col-span-4 p-4 rounded bg-white dark:bg-[#0F1420] border border-slate-200 dark:border-slate-800">
        <div className="mb-3">
          <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
            {t.overview.portfolioVsBenchmark}
          </h2>
          <p className="text-[11px] text-slate-500 dark:text-slate-400">
            {t.overview.portfolioVsBenchmarkSub}
          </p>
        </div>
        <div className="h-56 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={filteredHistory} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#334155" opacity={0.25} />
              <XAxis dataKey="label" tick={{ fontSize: 10, fill: '#94A3B8' }} />
              <YAxis tick={{ fontSize: 10, fill: '#94A3B8' }} tickFormatter={(v) => `${v}%`} />
              <ReferenceLine y={0} stroke="#64748B" strokeDasharray="3 3" opacity={0.5} />
              <Tooltip contentStyle={tooltipStyle} formatter={(val: unknown) => `${val}%`} />
              <Legend wrapperStyle={{ fontSize: '11px' }} />
              <Line
                type="monotone"
                dataKey="portfolioReturnPct"
                name="O-Finance Portfolio"
                stroke="#3B82F6"
                strokeWidth={2}
                dot={false}
              />
              <Line
                type="monotone"
                dataKey="benchmarkReturnPct"
                name="Benchmark"
                stroke="#94A3B8"
                strokeDasharray="4 4"
                strokeWidth={1.5}
                dot={false}
              />
            </LineChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* 5. Currency Exposure (3 cols) */}
      <div className="lg:col-span-3 p-4 rounded bg-white dark:bg-[#0F1420] border border-slate-200 dark:border-slate-800 flex flex-col justify-between">
        <div>
          <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
            {t.overview.currencyExposure} ({baseCurrency})
          </h2>
          <p className="text-[11px] text-slate-500 dark:text-slate-400">
            {t.overview.currencyBreakdown}
          </p>
        </div>

        <div className="space-y-3 my-4">
          {currencyExposure.map((item) => (
            <div key={item.currency} className="space-y-1">
              <div className="flex items-center justify-between text-xs font-mono">
                <span className="font-semibold text-slate-800 dark:text-slate-200">{item.currency}</span>
                <span className="text-slate-600 dark:text-slate-400">
                  {formatCurrency(item.amountInBase, baseCurrency)} ({item.weightPct}%)
                </span>
              </div>
              <div className="w-full h-2 bg-slate-100 dark:bg-slate-800 rounded overflow-hidden">
                <div
                  className="h-full bg-blue-600 dark:bg-blue-500"
                  style={{ width: `${Math.min(100, item.weightPct)}%` }}
                />
              </div>
            </div>
          ))}
        </div>

        <div className="pt-2 border-t border-slate-100 dark:border-slate-800/80 text-[11px] text-slate-500 dark:text-slate-400 font-mono">
          {t.overview.hedgeRatio}
        </div>
      </div>
    </>
  );
};

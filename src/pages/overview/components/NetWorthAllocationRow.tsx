import React from 'react';
import {
  Area,
  AreaChart,
  CartesianGrid,
  Cell,
  Legend,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { useI18n } from '../../../i18n';
import { CurrencyCode, TimeRange } from '../../../types';
import { formatCurrency } from '../../../utils/finance';
import { AllocationSlice, ScaledHistoryPoint } from '../hooks/useOverviewMetrics';

const CHART_COLORS = ['#3B82F6', '#10B981', '#F59E0B', '#6366F1', '#EC4899', '#14B8A6', '#8B5CF6'];

interface NetWorthAllocationRowProps {
  selectedRange: TimeRange;
  baseCurrency: CurrencyCode;
  totalNetWorth: number;
  filteredHistory: ScaledHistoryPoint[];
  allocationData: AllocationSlice[];
  tooltipStyle: React.CSSProperties;
}

export const NetWorthAllocationRow: React.FC<NetWorthAllocationRowProps> = ({
  selectedRange,
  baseCurrency,
  totalNetWorth,
  filteredHistory,
  allocationData,
  tooltipStyle,
}) => {
  const { t, l } = useI18n();

  return (
    <>
      {/* 1. Net Worth History (8 cols) */}
      <div className="lg:col-span-8 p-4 rounded bg-white dark:bg-[#0F1420] border border-slate-200 dark:border-slate-800">
        <div className="flex items-center justify-between mb-3">
          <div>
            <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
              {t.overview.netWorthHistory} ({selectedRange} · {baseCurrency})
            </h2>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              {t.overview.netWorthHistorySub}
            </p>
          </div>
          <span className="text-xs font-mono text-slate-500 dark:text-slate-400">
            Latest: {formatCurrency(totalNetWorth, baseCurrency)}
          </span>
        </div>
        <div className="h-64 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={filteredHistory} margin={{ top: 8, right: 12, left: 8, bottom: 0 }}>
              <defs>
                <linearGradient id="gradInv" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#3B82F6" stopOpacity={0.35} />
                  <stop offset="95%" stopColor="#3B82F6" stopOpacity={0.03} />
                </linearGradient>
                <linearGradient id="gradCash" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#10B981" stopOpacity={0.35} />
                  <stop offset="95%" stopColor="#10B981" stopOpacity={0.03} />
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" stroke="#334155" opacity={0.2} />
              <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#94A3B8' }} />
              <YAxis
                tick={{ fontSize: 11, fill: '#94A3B8' }}
                tickFormatter={(v) => formatCurrency(v, baseCurrency, { compact: true })}
              />
              <Tooltip
                contentStyle={tooltipStyle}
                formatter={(val: unknown) => formatCurrency(Number(val) || 0, baseCurrency)}
              />
              <Legend wrapperStyle={{ fontSize: '11px' }} />
              <Area
                type="monotone"
                dataKey="investments"
                name={t.overview.investments}
                stackId="1"
                stroke="#3B82F6"
                strokeWidth={2}
                fill="url(#gradInv)"
              />
              <Area
                type="monotone"
                dataKey="cash"
                name={t.overview.cashReserves}
                stackId="1"
                stroke="#10B981"
                strokeWidth={2}
                fill="url(#gradCash)"
              />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* 2. Asset Allocation (4 cols) */}
      <div className="lg:col-span-4 p-4 rounded bg-white dark:bg-[#0F1420] border border-slate-200 dark:border-slate-800 flex flex-col justify-between">
        <div>
          <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
            {t.overview.assetAllocation} ({baseCurrency})
          </h2>
          <p className="text-[11px] text-slate-500 dark:text-slate-400">
            {t.overview.assetAllocationSub}
          </p>
        </div>
        <div className="h-44 w-full my-2">
          <ResponsiveContainer width="100%" height="100%">
            <PieChart>
              <Pie
                data={allocationData}
                dataKey="value"
                nameKey="name"
                cx="50%"
                cy="50%"
                innerRadius={42}
                outerRadius={70}
                paddingAngle={2}
              >
                {allocationData.map((_, idx) => (
                  <Cell key={idx} fill={CHART_COLORS[idx % CHART_COLORS.length]} />
                ))}
              </Pie>
              <Tooltip
                contentStyle={tooltipStyle}
                formatter={(val: unknown) => formatCurrency(Number(val) || 0, baseCurrency)}
              />
            </PieChart>
          </ResponsiveContainer>
        </div>
        <div className="space-y-1 text-xs">
          {allocationData.slice(0, 5).map((item, idx) => (
            <div key={item.name} className="flex items-center justify-between font-mono text-[11px]">
              <span className="text-slate-600 dark:text-slate-300 truncate">
                {idx + 1}. {l(item.name)}
              </span>
              <span className="text-slate-900 dark:text-slate-100 tabular-nums">
                {formatCurrency(item.value, baseCurrency, { compact: true })} ({item.pct}%)
              </span>
            </div>
          ))}
        </div>
      </div>
    </>
  );
};

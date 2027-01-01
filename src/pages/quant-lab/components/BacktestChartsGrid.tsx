import React from 'react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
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
import { BacktestExperiment } from '../../../types';
import { formatCurrency } from '../../../utils/finance';

interface BacktestChartsGridProps {
  activeExp: BacktestExperiment;
  tooltipStyle: React.CSSProperties;
}

export const BacktestChartsGrid: React.FC<BacktestChartsGridProps> = ({
  activeExp,
  tooltipStyle,
}) => {
  const { t, locale } = useI18n();

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
      {/* Equity Curve vs Benchmark (5 cols) */}
      <div className="lg:col-span-5 p-4 rounded bg-white dark:bg-[#0F1420] border border-slate-200 dark:border-slate-800">
        <div className="mb-2">
          <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
            {t.quant.equityCurve} ({activeExp.id})
          </h3>
          <p className="text-[11px] text-slate-500">
            {t.quant.capitalLabel}: {formatCurrency(activeExp.initialCapital, 'USD')}
          </p>
        </div>
        <div className="h-52 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={activeExp.equityCurve}>
              <CartesianGrid strokeDasharray="3 3" stroke="#334155" opacity={0.25} />
              <XAxis dataKey="date" tick={{ fontSize: 10, fill: '#94A3B8' }} />
              <YAxis
                tick={{ fontSize: 10, fill: '#94A3B8' }}
                tickFormatter={(v) => `$${(v / 1000).toFixed(0)}k`}
              />
              <Tooltip
                contentStyle={tooltipStyle}
                formatter={(val: unknown) => formatCurrency(Number(val) || 0, 'USD')}
              />
              <Legend wrapperStyle={{ fontSize: '11px' }} />
              <Line
                type="monotone"
                dataKey="strategyEquity"
                name={locale === 'zh' ? '策略净值 (模拟)' : 'Strategy (Sim)'}
                stroke="#3B82F6"
                strokeWidth={2}
                dot={false}
              />
              <Line
                type="monotone"
                dataKey="benchmarkEquity"
                name={`${locale === 'zh' ? '基准指数' : 'Benchmark'} (${activeExp.benchmark})`}
                stroke="#94A3B8"
                strokeDasharray="4 4"
                strokeWidth={1.5}
                dot={false}
              />
            </LineChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* Underwater Drawdown Curve (3 cols) */}
      <div className="lg:col-span-3 p-4 rounded bg-white dark:bg-[#0F1420] border border-slate-200 dark:border-slate-800">
        <div className="mb-2">
          <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
            {locale === 'zh' ? '回撤曲线 (动态模拟)' : 'Drawdown Curve (SIMULATED)'}
          </h3>
          <p className="text-[11px] text-slate-500">
            {locale === 'zh' ? '历史高点回撤幅度 %' : 'Peak-to-trough underwater %'}
          </p>
        </div>
        <div className="h-52 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={activeExp.equityCurve}>
              <defs>
                <linearGradient id="gradDD" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#EF4444" stopOpacity={0.35} />
                  <stop offset="95%" stopColor="#EF4444" stopOpacity={0.04} />
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" stroke="#334155" opacity={0.2} />
              <XAxis dataKey="date" tick={{ fontSize: 10, fill: '#94A3B8' }} />
              <YAxis tick={{ fontSize: 10, fill: '#94A3B8' }} unit="%" />
              <ReferenceLine y={0} stroke="#64748B" strokeDasharray="3 3" opacity={0.5} />
              <Tooltip contentStyle={tooltipStyle} formatter={(val: unknown) => `${val}%`} />
              <Area
                type="monotone"
                dataKey="drawdownPct"
                name={locale === 'zh' ? '回撤 %' : 'Drawdown %'}
                stroke="#EF4444"
                strokeWidth={2}
                fill="url(#gradDD)"
              />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* Monthly Returns Distribution (4 cols) */}
      <div className="lg:col-span-4 p-4 rounded bg-white dark:bg-[#0F1420] border border-slate-200 dark:border-slate-800">
        <div className="mb-2">
          <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
            {t.quant.monthlyReturns}
          </h3>
          <p className="text-[11px] text-slate-500">
            {locale === 'zh'
              ? `已扣除 ${activeExp.commissionBps}bps 佣金与 ${activeExp.slippageBps}bps 滑点`
              : `Net of ${activeExp.commissionBps}bps comm + ${activeExp.slippageBps}bps slip`}
          </p>
        </div>
        <div className="h-52 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={activeExp.monthlyReturns}>
              <CartesianGrid strokeDasharray="3 3" stroke="#334155" opacity={0.25} />
              <XAxis dataKey="month" tick={{ fontSize: 10, fill: '#94A3B8' }} />
              <YAxis tick={{ fontSize: 10, fill: '#94A3B8' }} unit="%" />
              <ReferenceLine y={0} stroke="#64748B" strokeDasharray="3 3" opacity={0.5} />
              <Tooltip contentStyle={tooltipStyle} formatter={(val: unknown) => `${val}%`} />
              <Bar
                dataKey="returnPct"
                name={locale === 'zh' ? '月度收益率 %' : 'Monthly Return %'}
              >
                {activeExp.monthlyReturns.map((entry, idx) => (
                  <Cell key={idx} fill={entry.returnPct >= 0 ? '#10B981' : '#EF4444'} />
                ))}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>
    </div>
  );
};

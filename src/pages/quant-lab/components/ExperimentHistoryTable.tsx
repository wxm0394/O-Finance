import React from 'react';
import { History } from 'lucide-react';
import { useI18n } from '../../../i18n';
import { BacktestExperiment } from '../../../types';
import { formatPercent } from '../../../utils/finance';

interface ExperimentHistoryTableProps {
  backtests: BacktestExperiment[];
  activeExperimentId: string;
  onSelectExperiment: (id: string) => void;
}

export const ExperimentHistoryTable: React.FC<ExperimentHistoryTableProps> = ({
  backtests,
  activeExperimentId,
  onSelectExperiment,
}) => {
  const { t, locale, l } = useI18n();

  return (
    <div className="p-4 rounded bg-white dark:bg-[#0F1420] border border-slate-200 dark:border-slate-800 space-y-3">
      <div className="flex items-center justify-between">
        <h2 className="text-sm font-semibold text-slate-900 dark:text-white flex items-center gap-1.5">
          <History className="w-4 h-4 text-blue-500" />
          <span>
            {locale === 'zh' ? '投研实验运行底稿' : 'Research Experiment Registry'} (
            {backtests.length}{' '}
            {locale === 'zh' ? '次模拟运行 · 点击行载入' : 'Simulated Runs · Click Row to Load'})
          </span>
        </h2>
        <span className="text-xs font-mono text-slate-400">
          {locale === 'zh'
            ? '存储目标: DuckDB + Parquet 底稿库'
            : 'Target Storage: DuckDB + Parquet Experiment Store'}
        </span>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full text-left border-collapse text-xs">
          <thead>
            <tr className="border-b border-slate-200 dark:border-slate-800 text-[11px] text-slate-500">
              <th className="py-2 pr-3 font-medium">{locale === 'zh' ? '实验编号' : 'Experiment ID'}</th>
              <th className="py-2 px-3 font-medium">{locale === 'zh' ? '策略名称' : 'Strategy'}</th>
              <th className="py-2 px-3 font-medium">{locale === 'zh' ? '代码' : 'Symbol'}</th>
              <th className="py-2 px-3 font-medium">{locale === 'zh' ? '回测参数' : 'Parameters'}</th>
              <th className="py-2 px-3 font-medium text-right">{t.quant.totalReturn}</th>
              <th className="py-2 px-3 font-medium text-right">{t.quant.sharpeRatio}</th>
              <th className="py-2 px-3 font-medium text-right">{t.quant.maxDrawdown}</th>
              <th className="py-2 px-3 font-medium text-right">{locale === 'zh' ? '耗时' : 'Exec Time'}</th>
              <th className="py-2 pl-3 font-medium text-right">{locale === 'zh' ? '状态' : 'Status'}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70 font-mono text-[11px]">
            {backtests.map((exp) => (
              <tr
                key={exp.id}
                onClick={() => onSelectExperiment(exp.id)}
                className={`cursor-pointer transition-colors ${
                  activeExperimentId === exp.id
                    ? 'bg-blue-600/10'
                    : 'hover:bg-slate-50 dark:hover:bg-slate-800/40'
                }`}
              >
                <td className="py-2.5 pr-3 font-bold text-blue-600 dark:text-blue-400 whitespace-nowrap">
                  {exp.id}
                </td>
                <td className="py-2.5 px-3 font-sans font-medium text-slate-900 dark:text-slate-100">
                  {l(exp.strategyName)}
                </td>
                <td className="py-2.5 px-3 font-bold">{exp.symbol}</td>
                <td className="py-2.5 px-3 text-slate-500 truncate max-w-[200px]">{exp.parameters}</td>
                <td className="py-2.5 px-3 text-right text-emerald-600 dark:text-emerald-400 font-bold tabular-nums">
                  {formatPercent(exp.metrics.totalReturnPct)}
                </td>
                <td className="py-2.5 px-3 text-right tabular-nums">
                  {exp.metrics.sharpeRatio.toFixed(2)}
                </td>
                <td className="py-2.5 px-3 text-right text-rose-500 tabular-nums">
                  {exp.metrics.maxDrawdownPct.toFixed(2)}%
                </td>
                <td className="py-2.5 px-3 text-right text-slate-500 tabular-nums">
                  {exp.executionTimeMs}ms
                </td>
                <td className="py-2.5 pl-3 text-right text-emerald-600 dark:text-emerald-400">
                  {exp.status}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
};

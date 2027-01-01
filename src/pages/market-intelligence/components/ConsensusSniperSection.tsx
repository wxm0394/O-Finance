import React from 'react';
import { Search, Target } from 'lucide-react';
import { QUICK_FILTER_TAGS, type DailyAnalysisReport } from '../types';
import { ConsensusSniperCard } from './ConsensusSniperCard';

interface ConsensusSniperSectionProps {
  reports: DailyAnalysisReport[];
  connectorState: string;
  searchQuery: string;
  loadingReports: boolean;
  busy: boolean;
  onSearchChange: (q: string) => void;
  onInjectToImpact: (report: DailyAnalysisReport) => void;
}

export const ConsensusSniperSection: React.FC<ConsensusSniperSectionProps> = ({
  reports,
  connectorState,
  searchQuery,
  loadingReports,
  busy,
  onSearchChange,
  onInjectToImpact,
}) => (
  <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4">
    <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 dark:border-slate-800 pb-3">
      <div>
        <h2 className="text-sm font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
          <Target className="w-4 h-4 text-amber-500" />
          多策略共识条与精确狙击点位看板 (Sniper Action Cards)
          <span className="text-[11px] font-mono px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
            {connectorState === 'connected'
              ? '🟢 127.0.0.1:8090 Live Connected'
              : '🛡️ v3.36.0 Embedded Loopback Engine'}
          </span>
        </h2>
        <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
          支持股票代码、中文名称与拼音首字母检索（如：输入{' '}
          <code className="text-amber-600 dark:text-amber-300">zsyh</code> 匹配招商银行、输入{' '}
          <code className="text-amber-600 dark:text-amber-300">ywd</code> 匹配英伟达 NVDA、输入{' '}
          <code className="text-amber-600 dark:text-amber-300">asm</code> 匹配阿斯麦 ASML）
        </p>
      </div>

      <div className="flex items-center gap-2">
        <div className="relative">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-2.5" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder="代码 / 中文名 / 拼音 (zsyh, NVDA...)"
            className="bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg pl-8 pr-3 py-1.5 text-xs text-slate-900 dark:text-slate-100 w-64 focus:outline-none focus:border-blue-500"
          />
        </div>
        {searchQuery && (
          <button
            type="button"
            onClick={() => onSearchChange('')}
            className="px-2.5 py-1.5 rounded bg-slate-100 dark:bg-slate-800 text-xs text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700"
          >
            重置
          </button>
        )}
      </div>
    </div>

    <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
      <span className="text-slate-500 dark:text-slate-400 mr-1">快捷筛选:</span>
      {QUICK_FILTER_TAGS.map((tag) => (
        <button
          key={tag.label}
          type="button"
          onClick={() => onSearchChange(tag.q)}
          className={`px-2.5 py-1 rounded border font-mono transition ${
            searchQuery === tag.q
              ? 'bg-blue-600/20 border-blue-500 text-blue-700 dark:text-blue-200'
              : 'bg-slate-50 dark:bg-slate-950 border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
          }`}
        >
          {tag.label}
        </button>
      ))}
    </div>

    {loadingReports ? (
      <div className="text-xs text-slate-400 py-8 text-center">正在检索多策略共识与狙击点位...</div>
    ) : reports.length === 0 ? (
      <div className="text-xs text-slate-400 py-8 text-center">
        未找到匹配「{searchQuery}」的标的，请尝试其他代码或拼音缩写。
      </div>
    ) : (
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {reports.map((rep) => (
          <ConsensusSniperCard
            key={rep.id}
            report={rep}
            busy={busy}
            onInjectToImpact={onInjectToImpact}
          />
        ))}
      </div>
    )}
  </div>
);

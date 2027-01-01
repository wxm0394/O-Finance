import React from 'react';
import { Sparkles, TrendingUp } from 'lucide-react';

interface HorizonBriefingPanelsProps {
  briefing: string;
  impact: string;
}

export const HorizonBriefingPanels: React.FC<HorizonBriefingPanelsProps> = ({
  briefing,
  impact,
}) => (
  <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
    <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-2">
      <h2 className="text-sm font-bold text-slate-900 dark:text-slate-100 flex items-center gap-1.5 border-b border-slate-200 dark:border-slate-800 pb-2">
        <Sparkles className="w-4 h-4 text-blue-500" /> 今日科技与金融简报 (Horizon)
      </h2>
      <div className="text-xs text-slate-700 dark:text-slate-200 whitespace-pre-wrap leading-relaxed min-h-[240px]">
        {briefing || '点击上方「1. 立即刷今日简报」实时拉取并生成。'}
      </div>
    </div>
    <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-2">
      <h2 className="text-sm font-bold text-slate-900 dark:text-slate-100 flex items-center gap-1.5 border-b border-slate-200 dark:border-slate-800 pb-2">
        <TrendingUp className="w-4 h-4 text-emerald-500" /> Beancount 持仓影响推演 (HelixHarness)
      </h2>
      <div className="text-xs text-slate-700 dark:text-slate-200 whitespace-pre-wrap leading-relaxed min-h-[240px]">
        {impact ||
          '点击上方「2. 结合持仓推演影响」或下方个股卡片「带入持仓推演」，结合本地账本持仓、除息日历与狙击点位输出风控建议。'}
      </div>
    </div>
  </div>
);

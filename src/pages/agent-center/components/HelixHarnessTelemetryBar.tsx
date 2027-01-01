import React from 'react';
import { Activity } from 'lucide-react';
import type { HarnessModelHealth } from '../types';

interface HelixHarnessTelemetryBarProps {
  harnessModels: HarnessModelHealth[];
}

export const HelixHarnessTelemetryBar: React.FC<HelixHarnessTelemetryBarProps> = ({
  harnessModels,
}) => {
  if (harnessModels.length === 0) return null;

  return (
    <div className="bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg p-3 space-y-2">
      <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400">
        <span className="flex items-center gap-1.5 font-semibold text-slate-700 dark:text-slate-300">
          <Activity className="w-3.5 h-3.5 text-emerald-500" />
          HelixHarness 三态熔断器 & Multi-Armed-Bandit (Decayed Beta-Bernoulli) 动态权重
        </span>
        <span className="font-mono">冷却窗口: 120s | 衰减因子 γ=0.95</span>
      </div>
      <div className="grid grid-cols-1 md:grid-cols-3 gap-2">
        {harnessModels.map((hm) => {
          const stateBadge =
            hm.circuit_state === 'closed'
              ? '🟢 CLOSED'
              : hm.circuit_state === 'half_open'
              ? '🟡 HALF-OPEN'
              : `🔴 OPEN (${hm.cooldown_remaining_sec}s)`;
          return (
            <div
              key={hm.model}
              className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded p-2 flex flex-col justify-between gap-1 font-mono text-[11px]"
            >
              <div className="flex items-center justify-between">
                <span className="font-bold text-slate-800 dark:text-slate-200 truncate">
                  {hm.model}
                </span>
                <span className="text-[10px] px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
                  {stateBadge}
                </span>
              </div>
              <div className="flex items-center justify-between text-slate-500 dark:text-slate-400 text-[10px]">
                <span>
                  MAB 权重: <b className="text-emerald-600 dark:text-emerald-300">{hm.weight_pct}%</b>
                </span>
                <span>
                  α={hm.alpha} / β={hm.beta}
                </span>
                <span>EMA: {hm.ema_latency_ms}ms</span>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};

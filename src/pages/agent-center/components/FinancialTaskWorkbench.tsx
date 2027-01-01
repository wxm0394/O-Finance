import React from 'react';
import { ShieldCheck, Terminal, CheckCircle2, AlertTriangle, Play } from 'lucide-react';
import { TASK_MODES, type TaskModeId, type ToolStepItem } from '../types';

interface FinancialTaskWorkbenchProps {
  activeMode: TaskModeId;
  prompt: string;
  setPrompt: (v: string) => void;
  toolSteps: ToolStepItem[];
  approvalRequired: boolean;
  out: string;
  busy: boolean;
  onSelectMode: (modeId: TaskModeId) => void;
  onRunTask: () => void;
}

export const FinancialTaskWorkbench: React.FC<FinancialTaskWorkbenchProps> = ({
  activeMode,
  prompt,
  setPrompt,
  toolSteps,
  approvalRequired,
  out,
  busy,
  onSelectMode,
  onRunTask,
}) => {
  const currentModeMeta = TASK_MODES.find((m) => m.id === activeMode) || TASK_MODES[0];

  return (
    <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="font-bold text-sm flex items-center gap-2 text-slate-900 dark:text-white">
          <ShieldCheck className="w-4 h-4 text-emerald-500" />
          2. 六大投研/财务任务模式与 Beancount 确定性工具链执行台
        </div>
        <span className="text-[11px] font-mono text-slate-500 dark:text-slate-400">
          Confidence Gate 阈值: 0.85 | 借贷守恒门禁: Active
        </span>
      </div>

      <div className="grid grid-cols-2 md:grid-cols-3 gap-2">
        {TASK_MODES.map((m) => {
          const selected = m.id === activeMode;
          const riskBadge =
            m.risk === 'HIGH'
              ? 'text-rose-600 dark:text-rose-300 border-rose-500/40 bg-rose-500/10'
              : m.risk === 'MEDIUM'
              ? 'text-amber-600 dark:text-amber-300 border-amber-500/40 bg-amber-500/10'
              : 'text-emerald-600 dark:text-emerald-300 border-emerald-500/40 bg-emerald-500/10';
          return (
            <button
              key={m.id}
              type="button"
              onClick={() => onSelectMode(m.id)}
              className={`p-2.5 rounded-lg border text-left transition flex flex-col justify-between gap-1.5 ${
                selected
                  ? 'bg-blue-600/10 border-blue-500 text-slate-900 dark:text-slate-100'
                  : 'bg-slate-50 dark:bg-slate-950 border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
              }`}
            >
              <div className="flex items-center justify-between gap-1">
                <span className="font-bold text-xs">{m.label}</span>
                <span className={`text-[10px] font-mono px-1.5 py-0.5 rounded border ${riskBadge}`}>
                  {m.risk}
                </span>
              </div>
              <div className="flex flex-wrap gap-1">
                {m.tools.map((tool) => (
                  <span
                    key={tool}
                    className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-800"
                  >
                    {tool}
                  </span>
                ))}
              </div>
            </button>
          );
        })}
      </div>

      <div className="flex gap-2">
        <input
          value={prompt}
          onChange={(e) => setPrompt(e.target.value)}
          placeholder={`[${currentModeMeta.label}] 输入投研或记账指令...`}
          className="flex-1 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded p-2.5 text-xs text-slate-900 dark:text-slate-100"
        />
        <button
          type="button"
          disabled={busy}
          onClick={onRunTask}
          className="px-4 py-2 bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white font-bold rounded flex items-center gap-1.5 shrink-0"
        >
          <Play className="w-3.5 h-3.5" /> 立即执行
        </button>
      </div>

      {toolSteps.length > 0 && (
        <div className="bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg p-3 space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
              <Terminal className="w-3.5 h-3.5 text-blue-500" />
              确定性工具调用时间线 ({activeMode} 模式白名单校验通过)
            </span>
            {approvalRequired ? (
              <span className="text-[11px] text-amber-500 flex items-center gap-1">
                <AlertTriangle className="w-3.5 h-3.5" /> 已触发 HITL 人工审批门禁
              </span>
            ) : (
              <span className="text-[11px] text-emerald-500 flex items-center gap-1">
                <CheckCircle2 className="w-3.5 h-3.5" /> 借贷守恒与权限门禁通过
              </span>
            )}
          </div>
          <div className="space-y-1.5">
            {toolSteps.map((step) => (
              <div
                key={step.step_number}
                className="bg-white dark:bg-slate-900/90 border border-slate-200 dark:border-slate-800 rounded p-2 flex flex-col gap-0.5 font-mono text-[11px]"
              >
                <div className="flex items-center justify-between text-slate-700 dark:text-slate-300">
                  <span>
                    <b>#{step.step_number}</b>{' '}
                    <span className="text-blue-500">{step.tool_name}</span>{' '}
                    <span className="text-slate-400">({step.call_signature})</span>
                  </span>
                  <span className="text-emerald-500">
                    {step.status} · {step.duration_ms}ms
                  </span>
                </div>
                <div className="text-slate-500 dark:text-slate-400 text-[11px]">{step.finding}</div>
              </div>
            ))}
          </div>
        </div>
      )}

      {out && (
        <div className="bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg p-3.5 whitespace-pre-wrap leading-relaxed text-xs text-slate-800 dark:text-slate-200">
          {out}
        </div>
      )}
    </div>
  );
};

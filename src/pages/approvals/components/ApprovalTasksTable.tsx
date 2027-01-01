import React from 'react';
import { CheckCircle2, XCircle, Edit3 } from 'lucide-react';
import { ApprovalTask } from '../../../types';
import { formatCurrency } from '../../../utils/finance';
import { useI18n } from '../../../i18n';

interface ApprovalTasksTableProps {
  tasks: ApprovalTask[];
  onDecide: (taskId: string, status: 'Approved' | 'Rejected') => void;
  onInspect: (task: ApprovalTask) => void;
}

export const ApprovalTasksTable: React.FC<ApprovalTasksTableProps> = ({
  tasks,
  onDecide,
  onInspect,
}) => {
  const { t, l } = useI18n();

  return (
    <div className="rounded bg-white dark:bg-[#0F1420] border border-slate-200 dark:border-slate-800 overflow-hidden shadow-sm">
      <div className="overflow-x-auto">
        <table className="w-full text-left border-collapse text-xs min-w-[920px]">
          <thead>
            <tr className="border-b border-slate-200 dark:border-slate-800 text-[11px] text-slate-500 bg-slate-50/70 dark:bg-slate-900/60">
              <th className="py-2.5 pl-3 pr-2 font-medium">{t.approvals.colTaskId}</th>
              <th className="py-2.5 px-2 font-medium">{t.approvals.colSource}</th>
              <th className="py-2.5 px-2 font-medium">{t.approvals.colDescription}</th>
              <th className="py-2.5 px-2 font-medium text-right">{t.approvals.colAmount}</th>
              <th className="py-2.5 px-1.5 font-medium text-right">{t.approvals.colConfidence}</th>
              <th className="py-2.5 px-2 font-medium">{t.approvals.colRisk}</th>
              <th className="py-2.5 px-2 font-medium">{t.approvals.colCreated}</th>
              <th className="py-2.5 px-2 font-medium">{t.approvals.colStatus}</th>
              <th className="sticky right-0 z-10 bg-slate-50 dark:bg-slate-900 border-l border-slate-200 dark:border-slate-800 py-2.5 px-3 text-right font-medium shadow-[-4px_0_6px_rgba(0,0,0,0.04)]">
                {t.approvals.colDecision}
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
            {tasks.map((task) => (
              <tr key={task.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                <td className="py-2.5 pl-3 pr-2 font-mono font-bold text-blue-600 dark:text-blue-400 whitespace-nowrap">
                  {task.id}
                </td>
                <td className="py-2.5 px-2 whitespace-nowrap">
                  <div className="font-semibold text-slate-900 dark:text-slate-100">
                    {task.source}
                  </div>
                  <div className="text-[10px] font-mono text-slate-400">
                    {task.assistantName} · {task.taskMode}
                  </div>
                </td>
                <td className="py-2.5 px-2 max-w-[270px]">
                  <div
                    className="font-semibold text-slate-900 dark:text-white truncate"
                    title={l(task.title)}
                  >
                    {l(task.title)}
                  </div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400 line-clamp-1 mt-0.5">
                    {l(task.description)}
                  </div>
                </td>
                <td className="py-2.5 px-2 font-mono text-right whitespace-nowrap tabular-nums">
                  {task.amount !== undefined && task.currency
                    ? `${formatCurrency(task.amount, task.currency)} ${task.currency}`
                    : '—'}
                </td>
                <td className="py-2.5 px-1.5 font-mono text-right whitespace-nowrap tabular-nums">
                  {(task.confidence * 100).toFixed(0)}%
                </td>
                <td className="py-2.5 px-2 font-mono text-[11px] whitespace-nowrap">
                  <span
                    className={
                      task.riskLevel === 'Critical' || task.riskLevel === 'High'
                        ? 'text-rose-600 dark:text-rose-400 font-bold'
                        : task.riskLevel === 'Medium'
                        ? 'text-amber-600 dark:text-amber-400 font-semibold'
                        : 'text-slate-500'
                    }
                  >
                    {task.riskLevel}
                  </span>
                </td>
                <td className="py-2.5 px-2 font-mono text-[11px] text-slate-500 whitespace-nowrap">
                  {task.createdAt.slice(5, 16)}
                </td>
                <td className="py-2.5 px-2 font-mono text-[11px] whitespace-nowrap">
                  <span
                    className={
                      task.status === 'Approved'
                        ? 'text-emerald-600 dark:text-emerald-400 font-bold'
                        : task.status === 'Rejected'
                        ? 'text-rose-600 dark:text-rose-400 font-bold'
                        : 'text-amber-600 dark:text-amber-400 font-bold'
                    }
                  >
                    {task.status}
                  </span>
                </td>
                <td className="sticky right-0 z-10 bg-white dark:bg-[#0F1420] border-l border-slate-100 dark:border-slate-800/80 py-2.5 px-3 text-right whitespace-nowrap shadow-[-4px_0_6px_rgba(0,0,0,0.04)]">
                  <div className="inline-flex items-center gap-1.5 justify-end">
                    {task.status === 'Pending' && (
                      <>
                        <button
                          type="button"
                          aria-label={`Approve ${task.id}`}
                          onClick={() => onDecide(task.id, 'Approved')}
                          className="px-2.5 py-1 rounded bg-emerald-600 hover:bg-emerald-500 text-white text-[11px] font-medium inline-flex items-center gap-1 shadow-xs transition-colors"
                        >
                          <CheckCircle2 className="w-3 h-3" />
                          <span>{t.approvals.approve}</span>
                        </button>
                        <button
                          type="button"
                          aria-label={`Reject ${task.id}`}
                          onClick={() => onDecide(task.id, 'Rejected')}
                          className="px-2.5 py-1 rounded bg-rose-600/15 border border-rose-500/30 text-rose-600 dark:text-rose-400 hover:bg-rose-600/25 text-[11px] font-medium inline-flex items-center gap-1 transition-colors"
                        >
                          <XCircle className="w-3 h-3" />
                          <span>{t.approvals.reject}</span>
                        </button>
                      </>
                    )}
                    <button
                      type="button"
                      onClick={() => onInspect(task)}
                      className="px-2.5 py-1 rounded bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-[11px] inline-flex items-center gap-1 transition-colors"
                    >
                      <Edit3 className="w-3 h-3" />
                      <span>{t.approvals.inspect}</span>
                    </button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
};

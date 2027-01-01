import React from 'react';
import { CheckCircle2, XCircle } from 'lucide-react';
import { JournalEntry } from '../../../types';
import { PIPELINE_STEPS } from '../constants';

interface BookkeepingPipelinePanelProps {
  pendingDrafts: JournalEntry[];
  onApproveDraft: (draftId: string) => void;
  onRejectDraft: (draftId: string) => void;
}

export const BookkeepingPipelinePanel: React.FC<BookkeepingPipelinePanelProps> = ({
  pendingDrafts,
  onApproveDraft,
  onRejectDraft,
}) => {
  return (
    <div className="p-4 rounded bg-white dark:bg-[#0F1420] border border-slate-200 dark:border-slate-800 space-y-3">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
            Automated Double-Entry Bookkeeping Pipeline
          </h2>
          <p className="text-[11px] text-slate-500 dark:text-slate-400">
            Deterministic normalization and OFinanceAssistant (Accounting Mode) classification with human-in-the-loop approval before ledger posting
          </p>
        </div>
        <span className="text-xs font-mono text-amber-600 dark:text-amber-400">
          {pendingDrafts.length} Journal Drafts Awaiting Approval
        </span>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2">
        {PIPELINE_STEPS.map((s, idx) => (
          <div
            key={s.step}
            className="p-2.5 rounded bg-slate-50 dark:bg-slate-900/80 border border-slate-200 dark:border-slate-800 text-xs"
          >
            <div className="font-mono font-semibold text-blue-600 dark:text-blue-400 text-[11px]">
              {s.step}
            </div>
            <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">{s.desc}</div>
            {idx === 5 && pendingDrafts.length > 0 && (
              <div className="mt-1 text-[10px] font-mono text-amber-600 dark:text-amber-400 font-semibold">
                {pendingDrafts.length} Queued
              </div>
            )}
          </div>
        ))}
      </div>

      {pendingDrafts.length > 0 && (
        <div className="pt-2 space-y-2">
          <div className="text-xs font-semibold text-slate-800 dark:text-slate-200">
            Pending Journal Drafts (Simulated In-Memory Approval — Does Not Write to Disk)
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {pendingDrafts.map((draft) => (
              <div
                key={draft.id}
                className="p-3 rounded bg-amber-500/5 border border-amber-500/30 space-y-2 text-xs"
              >
                <div className="flex items-center justify-between">
                  <span className="font-mono font-bold text-slate-900 dark:text-white">
                    {draft.id} · {draft.date} · {draft.payee}
                  </span>
                  <span className="font-mono text-[11px] text-amber-600 dark:text-amber-400">
                    Confidence: {((draft.confidence || 0.75) * 100).toFixed(0)}%
                  </span>
                </div>
                <p className="text-slate-600 dark:text-slate-300 text-[11px]">{draft.narration}</p>
                <pre className="p-2 rounded bg-slate-950 text-emerald-400 font-mono text-[10px] overflow-x-auto">
                  {draft.rawBeancount}
                </pre>
                <div className="flex items-center justify-end gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => onApproveDraft(draft.id)}
                    className="px-2.5 py-1 rounded bg-emerald-600 hover:bg-emerald-500 text-white font-medium text-[11px] flex items-center gap-1"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    <span>Approve & Post (Sim)</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onRejectDraft(draft.id)}
                    className="px-2.5 py-1 rounded bg-rose-600/15 border border-rose-500/30 text-rose-600 dark:text-rose-400 font-medium text-[11px] flex items-center gap-1"
                  >
                    <XCircle className="w-3.5 h-3.5" />
                    <span>Reject Draft</span>
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};

import React, { useState } from 'react';
import { ShieldAlert } from 'lucide-react';
import { useGovernance } from '../../app/providers/OFinanceContext';
import { useI18n } from '../../i18n';
import { ApprovalTask } from '../../types';
import { ApprovalTasksTable } from './components/ApprovalTasksTable';
import { ApprovalInspectorModal } from './components/ApprovalInspectorModal';

type StatusFilter = 'ALL' | 'Pending' | 'Approved' | 'Rejected';

export const ApprovalInboxPage: React.FC = () => {
  const { approvalTasks, decideApprovalTask } = useGovernance();
  const { t } = useI18n();

  const [statusFilter, setStatusFilter] = useState<StatusFilter>('ALL');
  const [selectedTask, setSelectedTask] = useState<ApprovalTask | null>(null);
  const [editedPayload, setEditedPayload] = useState<string>('');
  const [isEditing, setIsEditing] = useState(false);

  const filteredTasks = approvalTasks.filter(
    (task) => statusFilter === 'ALL' || task.status === statusFilter
  );

  const counts: Record<StatusFilter, number> = {
    ALL: approvalTasks.length,
    Pending: approvalTasks.filter((task) => task.status === 'Pending').length,
    Approved: approvalTasks.filter((task) => task.status === 'Approved').length,
    Rejected: approvalTasks.filter((task) => task.status === 'Rejected').length,
  };

  const openTaskModal = (task: ApprovalTask, editMode = false) => {
    setSelectedTask(task);
    setEditedPayload(task.rawPayload);
    setIsEditing(editMode);
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-display font-bold text-slate-900 dark:text-white">
            {t.approvals.title}
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            {t.approvals.subtitle}
          </p>
        </div>

        {/* Status Filter Tabs */}
        <div className="flex items-center bg-white dark:bg-[#0F1420] border border-slate-200 dark:border-slate-800 rounded p-0.5 text-xs font-mono">
          {(['ALL', 'Pending', 'Approved', 'Rejected'] as const).map((st) => (
            <button
              key={st}
              type="button"
              onClick={() => setStatusFilter(st)}
              className={`px-3 py-1.5 rounded transition-colors ${
                statusFilter === st
                  ? 'bg-slate-900 text-white dark:bg-blue-600'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              {st} ({counts[st]})
            </button>
          ))}
        </div>
      </div>

      {/* Notice */}
      <div className="p-3 rounded bg-amber-500/10 border border-amber-500/30 text-amber-800 dark:text-amber-300 text-xs font-mono flex items-center gap-2">
        <ShieldAlert className="w-4 h-4 shrink-0" />
        <span>
          DEMO GOVERNANCE NOTICE: Approving or rejecting items below updates O-Finance simulated
          state and appends an audit record. It never executes real transactions or modifies
          external accounts.
        </span>
      </div>

      <ApprovalTasksTable
        tasks={filteredTasks}
        onDecide={(taskId, status) => decideApprovalTask(taskId, status)}
        onInspect={(task) => openTaskModal(task, true)}
      />

      {selectedTask && (
        <ApprovalInspectorModal
          task={selectedTask}
          editedPayload={editedPayload}
          isEditing={isEditing}
          onPayloadChange={setEditedPayload}
          onToggleEdit={() => setIsEditing((prev) => !prev)}
          onClose={() => setSelectedTask(null)}
          onDecide={(status) => {
            decideApprovalTask(selectedTask.id, status, editedPayload);
            setSelectedTask(null);
          }}
        />
      )}
    </div>
  );
};

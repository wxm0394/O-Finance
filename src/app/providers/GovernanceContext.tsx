import React, {
  createContext,
  useContext,
  useState,
  useEffect,
  useCallback,
  useMemo,
  useRef,
} from 'react';
import { INITIAL_APPROVAL_TASKS, INITIAL_AUDIT_LOGS } from '../../mocks/audit';
import { ApprovalService } from '../../services';
import type { ApprovalTask, AuditLogEntry } from '../../types';
import type { ApprovalDecisionEffect, GovernanceContextValue } from './types';
import { usePreferences } from './PreferencesContext';

const GovernanceContext = createContext<GovernanceContextValue | undefined>(undefined);

export const GovernanceProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { settings, showToast } = usePreferences();
  const [approvalTasks, setApprovalTasks] = useState<ApprovalTask[]>(INITIAL_APPROVAL_TASKS);
  const [auditLogs, setAuditLogs] = useState<AuditLogEntry[]>(INITIAL_AUDIT_LOGS);
  const decisionEffectsRef = useRef<Set<ApprovalDecisionEffect>>(new Set());
  const prevSettingsRef = useRef(settings);

  const registerDecisionEffect = useCallback((effect: ApprovalDecisionEffect) => {
    decisionEffectsRef.current.add(effect);
    return () => {
      decisionEffectsRef.current.delete(effect);
    };
  }, []);

  const appendAuditLog = useCallback(
    (entry: Omit<AuditLogEntry, 'id' | 'timestamp' | 'verificationHash'>) => {
      const nowStr = new Date().toISOString().replace('T', ' ').slice(0, 19) + ' UTC';
      const randomHex = Math.floor(Math.random() * 0xffffff)
        .toString(16)
        .padStart(6, '0');
      setAuditLogs((prev) => [
        {
          ...entry,
          id: `AUD-${1021 + prev.length}`,
          timestamp: nowStr,
          verificationHash: `sha256:${randomHex}...demo`,
        },
        ...prev,
      ]);
    },
    []
  );

  // Record audit trail whenever system settings mutate (preserving original updateSettings behavior)
  useEffect(() => {
    const prev = prevSettingsRef.current;
    if (prev === settings) return;
    const changedKeys = (Object.keys(settings) as (keyof typeof settings)[]).filter(
      (k) => prev[k] !== settings[k]
    );
    prevSettingsRef.current = settings;
    if (changedKeys.length > 0) {
      appendAuditLog({
        category: 'Auth Event',
        actor: 'Local Workstation Operator',
        action: `Updated system settings (${changedKeys.join(', ')})`,
        target: 'Local Demo Configuration',
        severity: 'Info',
        details: 'Saved to local browser storage (VITE_DEMO_MODE=true). Zero API keys stored.',
      });
    }
  }, [settings, appendAuditLog]);

  const enqueueApprovalTask = useCallback((task: ApprovalTask) => {
    setApprovalTasks((prev) => [task, ...prev]);
  }, []);

  const approvalTasksRef = useRef(approvalTasks);
  approvalTasksRef.current = approvalTasks;

  const decideApprovalTask = useCallback(
    (taskId: string, decision: 'Approved' | 'Rejected', editedPayload?: string) => {
      const target = approvalTasksRef.current.find((t) => t.id === taskId);
      if (!target) return;

      setApprovalTasks((prev) =>
        prev.map((t) =>
          t.id === taskId
            ? {
                ...t,
                status: decision,
                rawPayload: editedPayload !== undefined ? editedPayload : t.rawPayload,
              }
            : t
        )
      );

      if (decision === 'Approved') {
        ApprovalService.approveTask(taskId, { editedPayload }).catch(() => {});
      } else {
        ApprovalService.rejectTask(taskId, { editedPayload }).catch(() => {});
      }

      for (const effect of decisionEffectsRef.current) {
        effect(target, decision, editedPayload);
      }

      appendAuditLog({
        category: 'Approval Decision',
        actor: 'Local Workstation Operator',
        action: `${decision} approval task ${taskId}: ${target.title}`,
        target: taskId,
        severity: decision === 'Rejected' ? 'Warning' : 'Info',
        details: `Human-in-the-loop decision recorded in Demo State (${decision}).`,
      });

      showToast(
        `Task ${taskId} marked as ${decision} (Simulated Demo State)`,
        decision === 'Approved' ? 'success' : 'warning'
      );
    },
    [appendAuditLog, showToast]
  );

  const value = useMemo<GovernanceContextValue>(
    () => ({
      approvalTasks,
      auditLogs,
      enqueueApprovalTask,
      decideApprovalTask,
      appendAuditLog,
      registerDecisionEffect,
    }),
    [
      approvalTasks,
      auditLogs,
      enqueueApprovalTask,
      decideApprovalTask,
      appendAuditLog,
      registerDecisionEffect,
    ]
  );

  return <GovernanceContext.Provider value={value}>{children}</GovernanceContext.Provider>;
};

export function useGovernance(): GovernanceContextValue {
  const ctx = useContext(GovernanceContext);
  if (!ctx) throw new Error('useGovernance must be used within a GovernanceProvider');
  return ctx;
}

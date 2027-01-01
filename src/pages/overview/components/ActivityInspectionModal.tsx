import React from 'react';
import { ExternalLink } from 'lucide-react';
import { Modal } from '../../../components/Modal';
import { ApiClient } from '../../../services/api/client';
import { formatCurrency } from '../../../utils/finance';
import { SelectedOverviewActivity } from '../hooks/useOverviewMetrics';

interface ActivityInspectionModalProps {
  activity: SelectedOverviewActivity | null;
  onClose: () => void;
  onNavigate: (path: string) => void;
}

export const ActivityInspectionModal: React.FC<ActivityInspectionModalProps> = ({
  activity,
  onClose,
  onNavigate,
}) => {
  return (
    <Modal
      open={Boolean(activity)}
      onClose={onClose}
      title={
        activity?.type === 'transaction'
          ? `Transaction Record · ${activity.tx?.id}`
          : `OFinanceAssistant Trace · ${activity?.log?.id}`
      }
      subtitle={ApiClient.isDemoMode ? 'DEMO MODE · SIMULATED FINANCIAL DATA' : 'LOCAL FASTAPI · LIVE DATA'}
    >
      {activity && (
        <>
          {activity.tx && (
            <div className="space-y-3 text-xs">
              <div className="grid grid-cols-2 gap-2 font-mono bg-slate-50 dark:bg-slate-900/80 p-3 rounded border border-slate-200 dark:border-slate-800">
                <div>
                  <span className="text-slate-400 block text-[10px]">Institution / Account</span>
                  <span>{activity.tx.accountName}</span>
                </div>
                <div>
                  <span className="text-slate-400 block text-[10px]">Amount & Currency</span>
                  <span className="font-bold">
                    {formatCurrency(activity.tx.amount, activity.tx.currency, { showSign: true })}{' '}
                    {activity.tx.currency}
                  </span>
                </div>
                <div>
                  <span className="text-slate-400 block text-[10px]">Beancount Category</span>
                  <span>{activity.tx.category}</span>
                </div>
                <div>
                  <span className="text-slate-400 block text-[10px]">Ledger Status</span>
                  <span>{activity.tx.ledgerStatus}</span>
                </div>
              </div>
              <div>
                <div className="text-[11px] font-semibold text-slate-500 mb-1">Raw Feed Source Payload</div>
                <pre className="p-2.5 rounded bg-slate-950 text-emerald-400 font-mono text-[11px] overflow-x-auto">
                  {activity.tx.rawSourceJson}
                </pre>
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onNavigate('/accounting');
                  }}
                  className="px-3 py-1.5 rounded bg-blue-600 text-white text-xs font-medium hover:bg-blue-500 flex items-center gap-1"
                >
                  <span>View in Beancount Ledger</span>
                  <ExternalLink className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={onClose}
                  className="px-3 py-1.5 rounded bg-slate-200 dark:bg-slate-800 text-slate-800 dark:text-slate-200 text-xs font-medium"
                >
                  Close
                </button>
              </div>
            </div>
          )}

          {activity.log && (
            <div className="space-y-3 text-xs">
              <div className="grid grid-cols-2 gap-2 font-mono bg-slate-50 dark:bg-slate-900/80 p-3 rounded border border-slate-200 dark:border-slate-800">
                <div>
                  <span className="text-slate-400 block text-[10px]">Assistant & Task Mode</span>
                  <span>
                    {activity.log.assistantName} ({activity.log.taskMode})
                  </span>
                </div>
                <div>
                  <span className="text-slate-400 block text-[10px]">Timestamp</span>
                  <span>{activity.log.timestamp}</span>
                </div>
                <div>
                  <span className="text-slate-400 block text-[10px]">Tools Invoked</span>
                  <span>{activity.log.toolsInvoked.join(', ')}</span>
                </div>
                <div>
                  <span className="text-slate-400 block text-[10px]">Status</span>
                  <span>{activity.log.status}</span>
                </div>
              </div>
              <div className="p-3 rounded bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
                <div className="font-semibold mb-1">{activity.log.taskSummary}</div>
                <p className="text-slate-600 dark:text-slate-300 font-mono text-[11px]">
                  {activity.log.outputPreview}
                </p>
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onNavigate('/agent-center');
                  }}
                  className="px-3 py-1.5 rounded bg-blue-600 text-white text-xs font-medium hover:bg-blue-500"
                >
                  Open AI Assistant Center
                </button>
                <button
                  type="button"
                  onClick={onClose}
                  className="px-3 py-1.5 rounded bg-slate-200 dark:bg-slate-800 text-slate-800 dark:text-slate-200 text-xs font-medium"
                >
                  Close
                </button>
              </div>
            </div>
          )}
        </>
      )}
    </Modal>
  );
};

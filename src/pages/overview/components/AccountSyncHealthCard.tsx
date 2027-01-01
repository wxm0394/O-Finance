import React from 'react';
import { ArrowUpRight, RefreshCw } from 'lucide-react';
import { useI18n } from '../../../i18n';
import { AccountHealthCounts } from '../hooks/useOverviewMetrics';

interface AccountSyncHealthCardProps {
  totalAccounts: number;
  failedSyncCount: number;
  lastGlobalSync: string;
  isSyncing: boolean;
  counts: AccountHealthCounts;
  onSync: () => void;
  onNavigate: (path: string) => void;
}

export const AccountSyncHealthCard: React.FC<AccountSyncHealthCardProps> = ({
  totalAccounts,
  failedSyncCount,
  lastGlobalSync,
  isSyncing,
  counts,
  onSync,
  onNavigate,
}) => {
  const { t } = useI18n();

  return (
    <div className="lg:col-span-4 p-4 rounded bg-white dark:bg-[#0F1420] border border-slate-200 dark:border-slate-800 flex flex-col justify-between space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
            {t.overview.accountSyncHealth}
          </h2>
          <p className="text-[11px] text-slate-500 dark:text-slate-400">
            {t.overview.accountSyncSub}
          </p>
        </div>
        <button
          type="button"
          onClick={onSync}
          disabled={isSyncing}
          className="px-2.5 py-1 text-xs font-mono rounded bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 flex items-center gap-1"
        >
          <RefreshCw className={`w-3 h-3 ${isSyncing ? 'animate-spin' : ''}`} />
          <span>Sync</span>
        </button>
      </div>

      <div className="grid grid-cols-2 gap-2.5 font-mono text-xs">
        <div className="p-2.5 rounded bg-slate-50 dark:bg-slate-900/70 border border-slate-200 dark:border-slate-800">
          <div className="text-[11px] text-slate-500 dark:text-slate-400">Demo Connected</div>
          <div className="text-base font-bold text-emerald-600 dark:text-emerald-400 mt-0.5">
            {counts.demoConnectedCount} / {totalAccounts}
          </div>
        </div>
        <div className="p-2.5 rounded bg-slate-50 dark:bg-slate-900/70 border border-slate-200 dark:border-slate-800">
          <div className="text-[11px] text-slate-500 dark:text-slate-400">Not Connected</div>
          <div className="text-base font-bold text-amber-600 dark:text-amber-400 mt-0.5">
            {counts.notConnectedCount}
          </div>
        </div>
        <div className="p-2.5 rounded bg-slate-50 dark:bg-slate-900/70 border border-slate-200 dark:border-slate-800">
          <div className="text-[11px] text-slate-500 dark:text-slate-400">Failed Sync Queue</div>
          <div className="text-base font-bold text-rose-600 dark:text-rose-400 mt-0.5">
            {failedSyncCount}
          </div>
        </div>
        <div className="p-2.5 rounded bg-slate-50 dark:bg-slate-900/70 border border-slate-200 dark:border-slate-800">
          <div className="text-[11px] text-slate-500 dark:text-slate-400">Pending Review Tx</div>
          <div className="text-base font-bold text-amber-600 dark:text-amber-400 mt-0.5">
            {counts.pendingReviewTxCount}
          </div>
        </div>
        <div className="p-2.5 rounded bg-slate-50 dark:bg-slate-900/70 border border-slate-200 dark:border-slate-800">
          <div className="text-[11px] text-slate-500 dark:text-slate-400">Anomalies Flagged</div>
          <div className="text-base font-bold text-rose-600 dark:text-rose-400 mt-0.5">
            {counts.anomalyCount}
          </div>
        </div>
        <div className="p-2.5 rounded bg-slate-50 dark:bg-slate-900/70 border border-slate-200 dark:border-slate-800">
          <div className="text-[11px] text-slate-500 dark:text-slate-400">Last Global Sync</div>
          <div className="text-[11px] font-semibold text-slate-800 dark:text-slate-200 mt-1 truncate">
            {lastGlobalSync.slice(5, 16)} UTC
          </div>
        </div>
      </div>

      <div className="flex items-center justify-between pt-2 border-t border-slate-100 dark:border-slate-800 text-xs">
        <button
          type="button"
          onClick={() => onNavigate('/accounts')}
          className="text-blue-600 dark:text-blue-400 hover:underline flex items-center gap-1"
        >
          <span>Manage Connectors</span>
          <ArrowUpRight className="w-3.5 h-3.5" />
        </button>
        <button
          type="button"
          onClick={() => onNavigate('/approvals')}
          className="text-amber-600 dark:text-amber-400 hover:underline flex items-center gap-1"
        >
          <span>Review {counts.pendingApprovalsCount} Approvals</span>
          <ArrowUpRight className="w-3.5 h-3.5" />
        </button>
      </div>
    </div>
  );
};

import React from 'react';
import { CheckCircle2 } from 'lucide-react';
import { SystemSettingsState } from '../../../types';
import { FailedSyncItem, SyncHistoryItem } from '../../../app/providers/types';

interface SyncManagementSectionProps {
  settings: SystemSettingsState;
  updateSettings: (partial: Partial<SystemSettingsState>) => void;
  lastGlobalSync: string;
  failedSyncQueue: FailedSyncItem[];
  syncHistory: SyncHistoryItem[];
  onRetryFailedSync: (id: string) => void;
}

export const SyncManagementSection: React.FC<SyncManagementSectionProps> = ({
  settings,
  updateSettings,
  lastGlobalSync,
  failedSyncQueue,
  syncHistory,
  onRetryFailedSync,
}) => {
  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
      {/* Left: Auto Sync Controls & Failed Queue (5 cols) */}
      <div className="lg:col-span-5 p-4 rounded bg-white dark:bg-[#0F1420] border border-slate-200 dark:border-slate-800 space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
              Automatic Sync Scheduler (Simulated)
            </h2>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              Simulated Sync — No Real Financial Institution Connected
            </p>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={settings.autoSyncEnabled}
            aria-label="Toggle Automatic Sync"
            onClick={() => updateSettings({ autoSyncEnabled: !settings.autoSyncEnabled })}
            className={`px-3 py-1 rounded text-xs font-mono font-semibold transition-colors ${
              settings.autoSyncEnabled
                ? 'bg-emerald-600 text-white'
                : 'bg-slate-200 dark:bg-slate-800 text-slate-600 dark:text-slate-400'
            }`}
          >
            {settings.autoSyncEnabled ? 'AUTO-SYNC: ON' : 'AUTO-SYNC: OFF'}
          </button>
        </div>

        <div className="grid grid-cols-2 gap-3 text-xs font-mono">
          <div className="p-2.5 rounded bg-slate-50 dark:bg-slate-900/70 border border-slate-200 dark:border-slate-800">
            <span className="text-[10px] text-slate-400 block">Sync Frequency</span>
            <select
              aria-label="Sync Frequency Selector"
              value={settings.syncFrequency}
              onChange={(e) =>
                updateSettings({ syncFrequency: e.target.value as SystemSettingsState['syncFrequency'] })
              }
              className="mt-1 bg-transparent font-semibold text-slate-900 dark:text-white focus:outline-none w-full"
            >
              <option value="15m" className="bg-slate-900 text-white">Every 15m</option>
              <option value="1h" className="bg-slate-900 text-white">Every 1h</option>
              <option value="6h" className="bg-slate-900 text-white">Every 6h</option>
              <option value="24h" className="bg-slate-900 text-white">Every 24h</option>
              <option value="Manual Only" className="bg-slate-900 text-white">Manual Only</option>
            </select>
          </div>
          <div className="p-2.5 rounded bg-slate-50 dark:bg-slate-900/70 border border-slate-200 dark:border-slate-800">
            <span className="text-[10px] text-slate-400 block">Next Scheduled Sync</span>
            <span className="font-semibold text-slate-900 dark:text-white mt-1 block">
              2026-11-02 20:00 UTC
            </span>
          </div>
        </div>

        <div className="space-y-2">
          <div className="text-xs font-semibold text-slate-800 dark:text-slate-200">
            Failed Sync Queue ({failedSyncQueue.length})
          </div>
          {failedSyncQueue.length === 0 ? (
            <div className="p-3 rounded bg-emerald-500/10 border border-emerald-500/20 text-emerald-600 dark:text-emerald-400 text-xs flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>Zero failed sync jobs in queue.</span>
            </div>
          ) : (
            failedSyncQueue.map((item) => (
              <div
                key={item.id}
                className="p-3 rounded bg-rose-500/10 border border-rose-500/30 text-xs space-y-2"
              >
                <div className="flex items-center justify-between font-semibold text-rose-700 dark:text-rose-300">
                  <span>{item.institution}</span>
                  <span className="font-mono text-[11px]">{item.timestamp.slice(11, 16)} UTC</span>
                </div>
                <p className="text-slate-600 dark:text-slate-300 font-mono text-[11px]">
                  {item.error}
                </p>
                <button
                  type="button"
                  onClick={() => onRetryFailedSync(item.id)}
                  className="px-2.5 py-1 rounded bg-rose-600 text-white font-mono text-[11px] hover:bg-rose-500"
                >
                  Retry Sync (Simulated)
                </button>
              </div>
            ))
          )}
        </div>
      </div>

      {/* Right: Sync History Log (7 cols) */}
      <div className="lg:col-span-7 p-4 rounded bg-white dark:bg-[#0F1420] border border-slate-200 dark:border-slate-800">
        <div className="flex items-center justify-between mb-3">
          <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
            Sync Execution History (DEMO)
          </h2>
          <span className="text-xs font-mono text-slate-500"> Last Sync: {lastGlobalSync}</span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 text-[11px] text-slate-500 dark:text-slate-400">
                <th className="py-2 pr-3 font-medium">Timestamp</th>
                <th className="py-2 px-3 font-medium">Connector / Institution</th>
                <th className="py-2 px-3 font-medium text-right">Records</th>
                <th className="py-2 px-3 font-medium text-right">Duration</th>
                <th className="py-2 pl-3 font-medium">Status & Verification Note</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70 font-mono text-[11px]">
              {syncHistory.map((sh) => (
                <tr key={sh.id}>
                  <td className="py-2.5 pr-3 text-slate-500 dark:text-slate-400 whitespace-nowrap">
                    {sh.timestamp}
                  </td>
                  <td className="py-2.5 px-3 text-slate-900 dark:text-slate-100 whitespace-nowrap">
                    {sh.institution}
                  </td>
                  <td className="py-2.5 px-3 text-right tabular-nums">{sh.recordsProcessed}</td>
                  <td className="py-2.5 px-3 text-right tabular-nums">{sh.durationMs}ms</td>
                  <td className="py-2.5 pl-3 text-slate-500 dark:text-slate-400">
                    <span
                      className={
                        sh.status === 'Simulated Success'
                          ? 'text-emerald-600 dark:text-emerald-400 font-semibold'
                          : 'text-amber-600 dark:text-amber-400 font-semibold'
                      }
                    >
                      {sh.status}
                    </span>{' '}
                    · {sh.note}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};

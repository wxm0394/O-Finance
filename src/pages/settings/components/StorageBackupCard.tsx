import React from 'react';
import { HardDrive } from 'lucide-react';
import { SystemSettingsState } from '../../../types';
import { useI18n } from '../../../i18n';

interface StorageBackupCardProps {
  formState: SystemSettingsState;
  onChange: (patch: Partial<SystemSettingsState>) => void;
  onExportSnapshot: () => void;
}

export const StorageBackupCard: React.FC<StorageBackupCardProps> = ({
  formState,
  onChange,
  onExportSnapshot,
}) => {
  const { locale, t } = useI18n();

  return (
    <div className="lg:col-span-6 p-4 rounded bg-white dark:bg-[#0F1420] border border-slate-200 dark:border-slate-800 space-y-4">
      <h2 className="text-sm font-semibold text-slate-900 dark:text-white border-b border-slate-200 dark:border-slate-800 pb-2 flex items-center gap-1.5">
        <HardDrive className="w-4 h-4 text-blue-500" />
        <span>{t.settings.storage}</span>
      </h2>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div>
          <label className="block text-[11px] text-slate-500 mb-1">
            {t.settings.fieldRetentionDays}
          </label>
          <input
            type="number"
            aria-label="Data Retention Days"
            value={formState.dataRetentionDays}
            onChange={(e) => onChange({ dataRetentionDays: Number(e.target.value) })}
            className="w-full px-2.5 py-1.5 rounded bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 font-mono"
          />
        </div>

        <div>
          <label className="block text-[11px] text-slate-500 mb-1">
            {locale === 'zh' ? '当前运行时存储适配器' : 'Current Runtime Storage Adapter'}
          </label>
          <input
            type="text"
            readOnly
            value={
              locale === 'zh'
                ? '模拟适配器 + LocalStorage (演示模式)'
                : 'Mock Adapter + LocalStorage (DEMO)'
            }
            className="w-full px-2.5 py-1.5 rounded bg-slate-100 dark:bg-slate-900/50 border border-slate-200 dark:border-slate-800 font-mono text-slate-500"
          />
        </div>
      </div>

      <div className="p-3 rounded bg-slate-50 dark:bg-slate-900/70 border border-slate-200 dark:border-slate-800 space-y-1.5 font-mono text-[11px] text-slate-600 dark:text-slate-400">
        <div>
          {locale === 'zh'
            ? '• 主交易流水与审计数据库 (目标架构): PostgreSQL 16 (本地宿主机)'
            : '• Main Transactional & Audit DB (Target): PostgreSQL 16 (Local Machine)'}
        </div>
        <div>
          {locale === 'zh'
            ? '• 分析与量化投研存储 (目标架构): DuckDB + Apache Parquet'
            : '• Analytical & Quant Research Store (Target): DuckDB + Apache Parquet'}
        </div>
        <div>
          {locale === 'zh'
            ? '• 权威会计底稿账本 (目标架构): Beancount 纯文本 Git 版本库'
            : '• Authoritative Accounting Ledger (Target): Beancount Plain-Text Git Repo'}
        </div>
      </div>

      <div className="flex items-center justify-end gap-2 pt-1">
        <button
          type="button"
          onClick={onExportSnapshot}
          className="px-3 py-1.5 rounded bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 font-mono text-[11px] transition-colors"
        >
          {locale === 'zh' ? '导出演示快照 (JSON)' : 'Export Demo Snapshot (JSON)'}
        </button>
        <button
          type="submit"
          className="px-4 py-1.5 rounded bg-blue-600 hover:bg-blue-500 text-white font-medium text-xs shadow-xs transition-colors"
        >
          {locale === 'zh' ? '保存所有偏好' : 'Save All Settings'}
        </button>
      </div>
    </div>
  );
};

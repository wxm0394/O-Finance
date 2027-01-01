import React, { useState } from 'react';
import { Save, RotateCcw } from 'lucide-react';
import { usePreferences } from '../../app/providers/OFinanceContext';
import { useI18n } from '../../i18n';
import { SystemSettingsState } from '../../types';
import { RuntimeArchitectureBanner } from './components/RuntimeArchitectureBanner';
import { GeneralAppearanceCard } from './components/GeneralAppearanceCard';
import { EndpointsConnectorsCard } from './components/EndpointsConnectorsCard';
import { GovernanceBudgetsCard } from './components/GovernanceBudgetsCard';
import { StorageBackupCard } from './components/StorageBackupCard';

export const SettingsPage: React.FC = () => {
  const { locale, t } = useI18n();
  const { settings, updateSettings, showToast } = usePreferences();

  const [formState, setFormState] = useState<SystemSettingsState>(settings);

  const patchFormState = (patch: Partial<SystemSettingsState>) => {
    setFormState((prev) => ({ ...prev, ...patch }));
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    updateSettings(formState);
    showToast(t.settings.saveToast, 'success');
  };

  const handleResetDemo = () => {
    localStorage.removeItem('ofinance_demo_settings_v1');
    showToast(t.settings.resetToast, 'info');
  };

  const handleExportSnapshot = () => {
    showToast(
      locale === 'zh'
        ? '已模拟导出加密状态快照: ofinance-demo-snapshot-20261102.json'
        : 'Simulated encrypted snapshot exported: ofinance-demo-snapshot-20261102.json',
      'success'
    );
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-display font-bold text-slate-900 dark:text-white">
            {t.settings.title}
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            {t.settings.subtitle}
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleResetDemo}
            className="px-3 py-1.5 rounded bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-200 text-xs font-medium flex items-center gap-1.5 hover:bg-slate-300 dark:hover:bg-slate-700 transition-colors"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>{t.settings.resetBtn}</span>
          </button>
          <button
            type="button"
            onClick={handleSave}
            className="px-4 py-1.5 rounded bg-blue-600 hover:bg-blue-500 text-white text-xs font-medium flex items-center gap-1.5 shadow-xs transition-colors"
          >
            <Save className="w-3.5 h-3.5" />
            <span>{t.settings.saveBtn}</span>
          </button>
        </div>
      </div>

      <RuntimeArchitectureBanner />

      <form onSubmit={handleSave} className="grid grid-cols-1 lg:grid-cols-12 gap-4 text-xs">
        <GeneralAppearanceCard formState={formState} onChange={patchFormState} />
        <EndpointsConnectorsCard formState={formState} onChange={patchFormState} />
        <GovernanceBudgetsCard formState={formState} onChange={patchFormState} />
        <StorageBackupCard
          formState={formState}
          onChange={patchFormState}
          onExportSnapshot={handleExportSnapshot}
        />
      </form>
    </div>
  );
};

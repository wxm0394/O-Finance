import React from 'react';
import { Globe } from 'lucide-react';
import { CurrencyCode, SystemSettingsState } from '../../../types';
import { useI18n } from '../../../i18n';

interface GeneralAppearanceCardProps {
  formState: SystemSettingsState;
  onChange: (patch: Partial<SystemSettingsState>) => void;
}

export const GeneralAppearanceCard: React.FC<GeneralAppearanceCardProps> = ({
  formState,
  onChange,
}) => {
  const { locale, setLocale, t } = useI18n();

  return (
    <div className="lg:col-span-6 p-4 rounded bg-white dark:bg-[#0F1420] border border-slate-200 dark:border-slate-800 space-y-4">
      <h2 className="text-sm font-semibold text-slate-900 dark:text-white border-b border-slate-200 dark:border-slate-800 pb-2">
        {t.settings.general}
      </h2>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div>
          <label className="block text-[11px] text-slate-500 mb-1 flex items-center gap-1">
            <Globe className="w-3 h-3 text-blue-500" />
            <span>{t.settings.fieldLanguage}</span>
          </label>
          <select
            aria-label={t.settings.fieldLanguage}
            value={locale}
            onChange={(e) => setLocale(e.target.value as 'en' | 'zh')}
            className="w-full px-2.5 py-1.5 rounded bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 font-medium"
          >
            <option value="zh">简体中文 (Simplified Chinese)</option>
            <option value="en">English (US)</option>
          </select>
        </div>

        <div>
          <label className="block text-[11px] text-slate-500 mb-1">
            {t.settings.fieldCurrency}
          </label>
          <select
            aria-label={t.settings.fieldCurrency}
            value={formState.defaultCurrency}
            onChange={(e) => onChange({ defaultCurrency: e.target.value as CurrencyCode })}
            className="w-full px-2.5 py-1.5 rounded bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 font-mono"
          >
            <option value="USD">USD ($) — US Dollar</option>
            <option value="GBP">GBP (£) — British Pound</option>
            <option value="EUR">EUR (€) — Euro</option>
            <option value="CNY">CNY (¥) — Chinese Yuan / 人民币</option>
          </select>
        </div>

        <div>
          <label className="block text-[11px] text-slate-500 mb-1">{t.settings.fieldTheme}</label>
          <select
            aria-label={t.settings.fieldTheme}
            value={formState.theme}
            onChange={(e) => onChange({ theme: e.target.value as 'dark' | 'light' })}
            className="w-full px-2.5 py-1.5 rounded bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800"
          >
            <option value="dark">
              {locale === 'zh'
                ? '机构深色主题 (默认推荐)'
                : 'Institutional Dark Theme (Default)'}
            </option>
            <option value="light">
              {locale === 'zh' ? '高对比日间浅色主题' : 'High-Contrast Daylight Theme'}
            </option>
          </select>
        </div>

        <div>
          <label className="block text-[11px] text-slate-500 mb-1">
            {t.settings.fieldTimezone}
          </label>
          <select
            aria-label={t.settings.fieldTimezone}
            value={formState.timezone}
            onChange={(e) => onChange({ timezone: e.target.value })}
            className="w-full px-2.5 py-1.5 rounded bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 font-mono"
          >
            <option value="UTC (Coordinated Universal Time)">
              {locale === 'zh' ? 'UTC (协调世界时)' : 'UTC (Coordinated Universal Time)'}
            </option>
            <option value="America/New_York (EST/EDT)">
              {locale === 'zh' ? 'America/New_York (纽交所 / 美东)' : 'America/New_York (NYSE)'}
            </option>
            <option value="Europe/London (GMT/BST)">
              {locale === 'zh' ? 'Europe/London (伦交所 / 伦敦)' : 'Europe/London (LSE)'}
            </option>
            <option value="Europe/Berlin (CET/CEST)">
              {locale === 'zh' ? 'Europe/Berlin (德交所 / 法兰克福)' : 'Europe/Berlin (XETRA)'}
            </option>
            <option value="Asia/Shanghai (CST)">
              {locale === 'zh'
                ? 'Asia/Shanghai (上交所 / 深交所 / 港交所)'
                : 'Asia/Shanghai (SSE / SZSE / HKEX)'}
            </option>
          </select>
        </div>

        <div className="sm:col-span-2">
          <label className="block text-[11px] text-slate-500 mb-1">
            {t.settings.fieldSyncFreq}
          </label>
          <select
            aria-label={t.settings.fieldSyncFreq}
            value={formState.syncFrequency}
            onChange={(e) =>
              onChange({
                syncFrequency: e.target.value as SystemSettingsState['syncFrequency'],
              })
            }
            className="w-full px-2.5 py-1.5 rounded bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 font-mono"
          >
            <option value="15m">{locale === 'zh' ? '每 15 分钟' : 'Every 15 Minutes'}</option>
            <option value="1h">{locale === 'zh' ? '每 1 小时' : 'Every 1 Hour'}</option>
            <option value="6h">
              {locale === 'zh' ? '每 6 小时 (推荐)' : 'Every 6 Hours (Recommended)'}
            </option>
            <option value="24h">
              {locale === 'zh' ? '每日快照 (24小时)' : 'Daily Snapshot (24h)'}
            </option>
            <option value="Manual Only">
              {locale === 'zh' ? '仅手动触发' : 'Manual Trigger Only'}
            </option>
          </select>
        </div>
      </div>
    </div>
  );
};

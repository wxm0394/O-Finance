import React from 'react';
import { Server, AlertTriangle } from 'lucide-react';
import { SystemSettingsState } from '../../../types';
import { useI18n } from '../../../i18n';

interface EndpointsConnectorsCardProps {
  formState: SystemSettingsState;
  onChange: (patch: Partial<SystemSettingsState>) => void;
}

export const EndpointsConnectorsCard: React.FC<EndpointsConnectorsCardProps> = ({
  formState,
  onChange,
}) => {
  const { locale, t } = useI18n();

  return (
    <div className="lg:col-span-6 p-4 rounded bg-white dark:bg-[#0F1420] border border-slate-200 dark:border-slate-800 space-y-4">
      <div className="border-b border-slate-200 dark:border-slate-800 pb-2">
        <h2 className="text-sm font-semibold text-slate-900 dark:text-white flex items-center gap-1.5">
          <Server className="w-4 h-4 text-blue-500" />
          <span>{t.settings.endpoints}</span>
        </h2>
        <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
          {t.settings.backendWarningDesc}
        </p>
      </div>

      <div className="p-2.5 rounded bg-amber-500/5 border border-amber-500/20 text-[11px] text-amber-700 dark:text-amber-300 font-mono flex items-center gap-2">
        <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
        <span>{t.settings.backendWarningTitle}</span>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 font-mono">
        <div>
          <div className="flex items-center justify-between mb-1">
            <label className="block text-[11px] font-sans text-slate-500">
              {t.settings.fieldBackendUrl}
            </label>
            <span className="text-[9px] text-slate-400 font-sans">
              {locale === 'zh' ? '仅浏览器端' : 'Browser Only'}
            </span>
          </div>
          <input
            type="text"
            aria-label="Local Backend URL"
            value={formState.localBackendUrl}
            onChange={(e) => onChange({ localBackendUrl: e.target.value })}
            className="w-full px-2.5 py-1.5 rounded bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-[11px]"
          />
          <span className="text-[10px] text-slate-400 font-sans block mt-0.5">
            {locale === 'zh' ? '默认: http://127.0.0.1:8000' : 'Default: http://127.0.0.1:8000'}
          </span>
        </div>

        <div>
          <div className="flex items-center justify-between mb-1">
            <label className="block text-[11px] font-sans text-slate-500">
              {t.settings.fieldFavaUrl}
            </label>
            <span className="text-[9px] text-slate-400 font-sans">
              {locale === 'zh' ? '仅浏览器端' : 'Browser Only'}
            </span>
          </div>
          <input
            type="text"
            aria-label="Fava Server URL"
            value={formState.favaUrl}
            onChange={(e) => onChange({ favaUrl: e.target.value })}
            className="w-full px-2.5 py-1.5 rounded bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-[11px]"
          />
          <span className="text-[10px] text-slate-400 font-sans block mt-0.5">
            {locale === 'zh' ? '默认: http://127.0.0.1:5000' : 'Default: http://127.0.0.1:5000'}
          </span>
        </div>

        <div>
          <div className="flex items-center justify-between mb-1">
            <label className="block text-[11px] font-sans text-slate-500">
              {t.settings.fieldBeancountPath}
            </label>
            <span className="text-[9px] text-slate-400 font-sans">
              {locale === 'zh' ? '仅展示' : 'Display Only'}
            </span>
          </div>
          <input
            type="text"
            aria-label="Beancount File Path"
            value={formState.beancountFilePath}
            onChange={(e) => onChange({ beancountFilePath: e.target.value })}
            className="w-full px-2.5 py-1.5 rounded bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-[11px]"
          />
          <span className="text-[10px] text-slate-400 font-sans block mt-0.5">
            {locale === 'zh'
              ? '启动 Fava 时配置本地绝对路径'
              : 'Actual file path is set when starting Fava'}
          </span>
        </div>

        <div>
          <div className="flex items-center justify-between mb-1">
            <label className="block text-[11px] font-sans text-slate-500">
              {t.settings.fieldDailyApiUrl}
            </label>
            <span className="text-[9px] text-slate-400 font-sans">
              {locale === 'zh' ? '外部服务端口' : 'External Service'}
            </span>
          </div>
          <input
            type="text"
            aria-label="Daily Analysis Connector URL"
            value={formState.dailyAnalysisApiUrl}
            onChange={(e) => onChange({ dailyAnalysisApiUrl: e.target.value })}
            className="w-full px-2.5 py-1.5 rounded bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-[11px]"
          />
          <span className="text-[10px] text-slate-400 font-sans block mt-0.5">
            {locale === 'zh' ? '独立投研分析服务端口' : 'External independent service port'}
          </span>
        </div>
      </div>
    </div>
  );
};

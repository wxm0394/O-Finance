import React from 'react';
import { Shield } from 'lucide-react';
import { SystemSettingsState } from '../../../types';
import { useI18n } from '../../../i18n';

interface GovernanceBudgetsCardProps {
  formState: SystemSettingsState;
  onChange: (patch: Partial<SystemSettingsState>) => void;
}

export const GovernanceBudgetsCard: React.FC<GovernanceBudgetsCardProps> = ({
  formState,
  onChange,
}) => {
  const { locale, t } = useI18n();

  return (
    <div className="lg:col-span-6 p-4 rounded bg-white dark:bg-[#0F1420] border border-slate-200 dark:border-slate-800 space-y-4">
      <div className="border-b border-slate-200 dark:border-slate-800 pb-2">
        <h2 className="text-sm font-semibold text-slate-900 dark:text-white flex items-center gap-1.5">
          <Shield className="w-4 h-4 text-blue-500" />
          <span>{t.settings.budgets}</span>
        </h2>
        <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
          {locale === 'zh'
            ? '客户端前端预算限制。在实装模式下，后端将在调用云端 Gemini 前严格校验硬性支出限额。'
            : 'Client-side budget limits. In Phase 2, hard spending caps are verified on the FastAPI backend before executing Gemini tasks.'}
        </p>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div>
          <label className="block text-[11px] text-slate-500 mb-1">
            {t.settings.fieldBudgetCap}
          </label>
          <input
            type="number"
            aria-label="Global Daily Assistant Budget Cap"
            value={formState.assistantDailyBudgetUSD}
            onChange={(e) => onChange({ assistantDailyBudgetUSD: Number(e.target.value) })}
            className="w-full px-2.5 py-1.5 rounded bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 font-mono"
          />
        </div>

        <div>
          <label className="block text-[11px] text-slate-500 mb-1">
            {t.settings.fieldMaxSteps}
          </label>
          <input
            type="number"
            aria-label="Max Steps per Run"
            value={formState.assistantMaxStepsPerRun}
            onChange={(e) => onChange({ assistantMaxStepsPerRun: Number(e.target.value) })}
            className="w-full px-2.5 py-1.5 rounded bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 font-mono"
          />
        </div>
      </div>

      <div className="space-y-2 pt-1 font-mono text-[11px]">
        <div className="p-2.5 rounded bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex items-center justify-between">
          <span>
            {locale === 'zh'
              ? '严格人机协同门禁 (置信度 < 0.85)'
              : 'Strict Human-in-the-Loop Gate (Confidence < 0.85)'}
          </span>
          <span className="text-emerald-500 font-bold">
            {locale === 'zh' ? '强制生效 (ENFORCED)' : 'ENFORCED'}
          </span>
        </div>
        <div className="p-2.5 rounded bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex items-center justify-between">
          <span>
            {locale === 'zh'
              ? '银行与券商只读连接器隔离模式'
              : 'Read-Only Bank & Brokerage Connector Mode'}
          </span>
          <span className="text-emerald-500 font-bold">
            {locale === 'zh' ? '只读锁定 (LOCKED READ-ONLY)' : 'LOCKED READ-ONLY'}
          </span>
        </div>
        <div className="p-2.5 rounded bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex items-center justify-between">
          <span>
            {locale === 'zh'
              ? '前端浏览器客户端 API 密钥存储'
              : 'Client-Side API Keys / Secrets Storage'}
          </span>
          <span className="text-emerald-500 font-bold">
            {locale === 'zh' ? '严禁存储 (浏览器端 0 密钥)' : 'PROHIBITED (0 KEYS IN BROWSER)'}
          </span>
        </div>
      </div>
    </div>
  );
};

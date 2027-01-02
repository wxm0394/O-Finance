import React from 'react';
import { Calendar, ChevronLeft, ChevronRight, X } from 'lucide-react';
import { parseTimeFilter, stepTimeFilter } from '../utils/timeFilter';
import { useI18n } from '../i18n';

interface TimeFilterInputProps {
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  className?: string;
  ariaLabel?: string;
}

export const TimeFilterInput: React.FC<TimeFilterInputProps> = ({
  value,
  onChange,
  placeholder,
  className = '',
  ariaLabel = 'Filter by time period',
}) => {
  const { t } = useI18n();
  const parsed = parseTimeFilter(value);
  const canStep = parsed.status === 'valid' && parsed.isSinglePeriod;
  const isInvalid = parsed.status === 'invalid';

  const handleStep = (delta: -1 | 1) => {
    const next = stepTimeFilter(value, delta);
    if (next) {
      onChange(next);
    }
  };

  return (
    <div className={`flex flex-col ${className}`}>
      <div className="flex items-center gap-1">
        <button
          type="button"
          onClick={() => handleStep(-1)}
          disabled={!canStep}
          aria-label={t.timeFilter.prevPeriod}
          title={canStep ? t.timeFilter.prevPeriod : t.timeFilter.stepHint}
          className="p-1.5 rounded bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 disabled:opacity-40 disabled:cursor-not-allowed text-slate-600 dark:text-slate-300 shrink-0"
        >
          <ChevronLeft className="w-3.5 h-3.5" />
        </button>

        <div className="relative flex-1 min-w-0">
          <Calendar
            className={`w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none ${
              isInvalid
                ? 'text-rose-500'
                : parsed.status === 'valid'
                ? 'text-blue-500'
                : 'text-slate-400'
            }`}
          />
          <input
            type="text"
            value={value}
            onChange={(e) => onChange(e.target.value)}
            aria-label={ariaLabel}
            aria-invalid={isInvalid}
            placeholder={placeholder ?? t.timeFilter.placeholder}
            title={
              parsed.status === 'valid'
                ? `${t.timeFilter.activeRange}: ${parsed.start ?? '…'} ~ ${parsed.end ?? '…'}`
                : isInvalid
                ? parsed.error
                : t.timeFilter.examplesHint
            }
            className={`w-full pl-8 pr-7 py-1.5 rounded bg-slate-50 dark:bg-slate-900 border font-mono text-xs text-slate-900 dark:text-white focus:outline-none transition-colors ${
              isInvalid
                ? 'border-rose-500 dark:border-rose-500/80 focus:border-rose-500'
                : parsed.status === 'valid'
                ? 'border-blue-500/70 dark:border-blue-500/60 focus:border-blue-500'
                : 'border-slate-200 dark:border-slate-800 focus:border-blue-500'
            }`}
          />
          {value && (
            <button
              type="button"
              onClick={() => onChange('')}
              aria-label={t.timeFilter.clear}
              title={t.timeFilter.clear}
              className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
            >
              <X className="w-3 h-3" />
            </button>
          )}
        </div>

        <button
          type="button"
          onClick={() => handleStep(1)}
          disabled={!canStep}
          aria-label={t.timeFilter.nextPeriod}
          title={canStep ? t.timeFilter.nextPeriod : t.timeFilter.stepHint}
          className="p-1.5 rounded bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 disabled:opacity-40 disabled:cursor-not-allowed text-slate-600 dark:text-slate-300 shrink-0"
        >
          <ChevronRight className="w-3.5 h-3.5" />
        </button>
      </div>

      {isInvalid && (
        <span role="alert" className="mt-1 text-[10px] font-mono text-rose-600 dark:text-rose-400">
          {parsed.error}
        </span>
      )}
    </div>
  );
};

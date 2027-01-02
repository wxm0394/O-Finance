import React, { useState } from 'react';
import { BookOpen, ChevronDown, ChevronRight, Layers } from 'lucide-react';
import { JournalEntry } from '../../../types';
import { formatCurrency } from '../../../utils/finance';
import { JournalEntryGroup, JournalGroupInterval } from '../../../utils/timeFilter';
import { TimeFilterInput } from '../../../components/TimeFilterInput';
import { useI18n } from '../../../i18n';
import { AccountTreeGroup } from '../types';

interface LedgerHierarchyViewProps {
  accountTree: AccountTreeGroup[];
  journalEntries: JournalEntry[];
  groupedEntries: JournalEntryGroup[];
  timeFilter: string;
  onTimeFilterChange: (value: string) => void;
  groupInterval: JournalGroupInterval;
  onGroupIntervalChange: (interval: JournalGroupInterval) => void;
  expandedEntryId: string | null;
  onToggleExpand: (entryId: string) => void;
  onRunBeanCheck: () => void;
}

export const LedgerHierarchyView: React.FC<LedgerHierarchyViewProps> = ({
  accountTree,
  journalEntries,
  groupedEntries,
  timeFilter,
  onTimeFilterChange,
  groupInterval,
  onGroupIntervalChange,
  expandedEntryId,
  onToggleExpand,
  onRunBeanCheck,
}) => {
  const { t } = useI18n();
  const [collapsedGroups, setCollapsedGroups] = useState<Record<string, boolean>>({});

  const isGrouped = groupInterval !== 'none';

  const intervalOptions: { id: JournalGroupInterval; label: string }[] = [
    { id: 'none', label: t.accounting.groupFlat },
    { id: 'month', label: t.accounting.groupMonth },
    { id: 'quarter', label: t.accounting.groupQuarter },
    { id: 'year', label: t.accounting.groupYear },
  ];

  const toggleGroupCollapse = (groupKey: string) => {
    setCollapsedGroups((prev) => ({
      ...prev,
      [groupKey]: !prev[groupKey],
    }));
  };

  const setAllGroupsCollapsed = (collapsed: boolean) => {
    const next: Record<string, boolean> = {};
    for (const g of groupedEntries) {
      next[g.key] = collapsed;
    }
    setCollapsedGroups(next);
  };

  const renderEntryRow = (je: JournalEntry) => {
    const isExpanded = expandedEntryId === je.id;
    const firstPosting = je.postings[0];
    return (
      <React.Fragment key={je.id}>
        <tr
          onClick={() => onToggleExpand(je.id)}
          className="hover:bg-slate-50 dark:hover:bg-slate-800/40 cursor-pointer"
        >
          <td className="py-2.5 pr-2 font-mono text-[11px] text-blue-600 dark:text-blue-400 whitespace-nowrap">
            <div className="flex items-center gap-1">
              {isExpanded ? (
                <ChevronDown className="w-3.5 h-3.5" />
              ) : (
                <ChevronRight className="w-3.5 h-3.5" />
              )}
              <span>{je.id}</span>
            </div>
          </td>
          <td className="py-2.5 px-2 font-mono text-[11px] text-slate-500 whitespace-nowrap">
            {je.date}
          </td>
          <td className="py-2.5 px-2">
            <div className="font-medium text-slate-900 dark:text-slate-100">
              {je.flag} "{je.payee}"
            </div>
            <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate max-w-xs">
              {je.narration}
            </div>
          </td>
          <td className="py-2.5 px-2 font-mono text-[11px] text-slate-600 dark:text-slate-300 truncate max-w-[180px]">
            {firstPosting?.account}
          </td>
          <td className="py-2.5 px-2 font-mono text-right whitespace-nowrap tabular-nums">
            {firstPosting
              ? `${formatCurrency(firstPosting.amount, firstPosting.currency, { showSign: true })} ${firstPosting.currency}`
              : '—'}
          </td>
          <td className="py-2.5 pl-2 font-mono text-[11px] text-right whitespace-nowrap">
            <span
              className={
                je.status === 'Posted'
                  ? 'text-emerald-600 dark:text-emerald-400'
                  : je.status === 'Rejected'
                  ? 'text-rose-600 dark:text-rose-400'
                  : 'text-amber-600 dark:text-amber-400 font-semibold'
              }
            >
              {je.status}
            </span>
          </td>
        </tr>

        {isExpanded && (
          <tr className="bg-slate-50/70 dark:bg-slate-900/60">
            <td colSpan={6} className="p-3 space-y-2">
              <div className="flex items-center justify-between text-[11px] font-mono text-slate-500">
                <span>Source Document: {je.sourceDocument}</span>
                <span>Confidence: {((je.confidence || 0.99) * 100).toFixed(0)}%</span>
              </div>
              <pre className="p-3 rounded bg-slate-950 text-emerald-400 font-mono text-xs overflow-x-auto">
                {je.rawBeancount}
              </pre>
            </td>
          </tr>
        )}
      </React.Fragment>
    );
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
      {/* Dynamic Account Hierarchy Tree */}
      <div className="lg:col-span-4 p-4 rounded bg-white dark:bg-[#0F1420] border border-slate-200 dark:border-slate-800 space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-semibold text-slate-900 dark:text-white flex items-center gap-1.5">
            <BookOpen className="w-4 h-4 text-blue-500" />
            <span>{t.accounting.chartOfAccounts}</span>
          </h2>
          <span className="text-[11px] font-mono text-slate-400">
            {accountTree.length} {t.accounting.rootClasses}
          </span>
        </div>

        <div className="space-y-3 text-xs font-mono">
          {accountTree.length === 0 ? (
            <div className="p-4 text-center text-slate-500 dark:text-slate-400 rounded bg-slate-50 dark:bg-slate-900/70 border border-slate-200 dark:border-slate-800">
              {t.accounting.emptyAccounts}
            </div>
          ) : (
            accountTree.map((group) => (
              <div
                key={group.root}
                className="p-2.5 rounded bg-slate-50 dark:bg-slate-900/70 border border-slate-200 dark:border-slate-800"
              >
                <div className="flex items-center justify-between font-bold text-slate-900 dark:text-white pb-1.5 border-b border-slate-200 dark:border-slate-800">
                  <span>{group.root}</span>
                  <span className="tabular-nums">{group.balanceFormatted}</span>
                </div>
                <div className="mt-1.5 space-y-1 pl-2">
                  {group.children.map((child) => (
                    <div
                      key={child.name}
                      className="flex items-center justify-between text-[11px] text-slate-600 dark:text-slate-400"
                    >
                      <span className="truncate pr-2" title={child.name}>
                        {child.name}
                      </span>
                      <span className="text-slate-800 dark:text-slate-200 shrink-0 tabular-nums">
                        {child.balance}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            ))
          )}
        </div>
      </div>

      {/* Double-Entry Ledger View */}
      <div className="lg:col-span-8 p-4 rounded bg-white dark:bg-[#0F1420] border border-slate-200 dark:border-slate-800 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
              {t.accounting.journalEntries} ({journalEntries.length})
            </h2>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              {t.accounting.conservationHint}
            </p>
          </div>
          <button
            type="button"
            onClick={onRunBeanCheck}
            className="px-2.5 py-1 rounded bg-slate-100 dark:bg-slate-800 text-xs font-mono text-slate-700 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-slate-700"
          >
            {t.accounting.runBeanCheck}
          </button>
        </div>

        {/* Time Filter & Interval Grouping Controls */}
        <div className="flex flex-wrap items-start justify-between gap-2.5 pt-1 pb-2 border-b border-slate-100 dark:border-slate-800/80">
          <TimeFilterInput
            value={timeFilter}
            onChange={onTimeFilterChange}
            className="w-full sm:w-72"
            ariaLabel={t.accounting.journalEntries}
          />

          <div className="flex flex-wrap items-center gap-2 text-xs font-mono">
            <span className="text-[11px] text-slate-500 flex items-center gap-1">
              <Layers className="w-3.5 h-3.5" />
              {t.accounting.groupBy}
            </span>
            <div className="inline-flex rounded border border-slate-200 dark:border-slate-800 overflow-hidden">
              {intervalOptions.map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => onGroupIntervalChange(opt.id)}
                  className={`px-2.5 py-1 text-[11px] transition-colors ${
                    groupInterval === opt.id
                      ? 'bg-slate-900 text-white dark:bg-blue-600'
                      : 'bg-slate-50 dark:bg-slate-900 text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>

            {isGrouped && groupedEntries.length > 0 && (
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => setAllGroupsCollapsed(false)}
                  className="px-2 py-1 rounded bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-[11px] text-slate-600 dark:text-slate-300"
                >
                  {t.accounting.expandAll}
                </button>
                <button
                  type="button"
                  onClick={() => setAllGroupsCollapsed(true)}
                  className="px-2 py-1 rounded bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-[11px] text-slate-600 dark:text-slate-300"
                >
                  {t.accounting.collapseAll}
                </button>
              </div>
            )}
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 text-[11px] text-slate-500 dark:text-slate-400">
                <th className="py-2 pr-2 font-medium">{t.accounting.colEntryId}</th>
                <th className="py-2 px-2 font-medium">{t.accounting.colDate}</th>
                <th className="py-2 px-2 font-medium">{t.accounting.colPayeeNarration}</th>
                <th className="py-2 px-2 font-medium">{t.accounting.colPrimaryAccount}</th>
                <th className="py-2 px-2 font-medium text-right">{t.accounting.colDebitCredit}</th>
                <th className="py-2 pl-2 font-medium text-right">{t.accounting.colStatus}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
              {journalEntries.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-8 text-center text-slate-500 dark:text-slate-400 font-mono">
                    <div>{t.accounting.emptyFiltered}</div>
                    {timeFilter && (
                      <button
                        type="button"
                        onClick={() => onTimeFilterChange('')}
                        className="mt-2 px-2.5 py-1 rounded bg-blue-600 hover:bg-blue-500 text-white text-[11px]"
                      >
                        {t.accounting.clearTimeFilter}
                      </button>
                    )}
                  </td>
                </tr>
              ) : !isGrouped ? (
                journalEntries.map((je) => renderEntryRow(je))
              ) : (
                groupedEntries.map((group) => {
                  const isCollapsed = !!collapsedGroups[group.key];
                  return (
                    <React.Fragment key={group.key}>
                      <tr
                        onClick={() => toggleGroupCollapse(group.key)}
                        className="bg-slate-100/90 dark:bg-slate-800/70 hover:bg-slate-200/70 dark:hover:bg-slate-800 cursor-pointer select-none"
                      >
                        <td colSpan={6} className="py-2 px-2.5">
                          <div className="flex flex-wrap items-center justify-between gap-2 font-mono text-[11px]">
                            <div className="flex items-center gap-1.5 font-semibold text-slate-800 dark:text-slate-100">
                              {isCollapsed ? (
                                <ChevronRight className="w-3.5 h-3.5 text-slate-500" />
                              ) : (
                                <ChevronDown className="w-3.5 h-3.5 text-slate-500" />
                              )}
                              <span>{group.label}</span>
                              <span className="px-1.5 py-0.5 rounded bg-slate-200 dark:bg-slate-700 text-[10px] font-normal text-slate-600 dark:text-slate-300">
                                {group.entryCount}{' '}
                                {group.entryCount === 1
                                  ? t.accounting.entrySingular
                                  : t.accounting.entryPlural}
                              </span>
                            </div>
                            <div className="flex flex-wrap items-center gap-2 text-slate-600 dark:text-slate-300 tabular-nums">
                              {group.currencyTotals.map((ct) => (
                                <span
                                  key={ct.currency}
                                  className="px-1.5 py-0.5 rounded bg-white/80 dark:bg-slate-900/70 border border-slate-200 dark:border-slate-700"
                                >
                                  {t.accounting.volumePrefix} {formatCurrency(ct.debitTotal, ct.currency)}{' '}
                                  {ct.currency}
                                </span>
                              ))}
                            </div>
                          </div>
                        </td>
                      </tr>
                      {!isCollapsed && group.entries.map((je) => renderEntryRow(je))}
                    </React.Fragment>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};

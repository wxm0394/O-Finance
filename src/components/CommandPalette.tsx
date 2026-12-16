import React, { useState, useEffect, useMemo, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Search,
  CornerDownLeft,
  Compass,
  Landmark,
  PieChart,
  ArrowLeftRight,
  Sparkles,
  X,
} from 'lucide-react';
import { useOFinanceData, useOFinanceUI } from '../app/providers/OFinanceContext';
import { useI18n } from '../i18n';
import { CurrencyCode } from '../types';

interface CommandItem {
  id: string;
  group: 'Navigation' | 'Quick Action' | 'Account' | 'Holding' | 'Transaction';
  title: string;
  subtitle?: string;
  rightBadge?: string;
  onSelect: () => void;
}

interface CommandPaletteProps {
  open: boolean;
  onClose: () => void;
}

export const CommandPalette: React.FC<CommandPaletteProps> = ({ open, onClose }) => {
  const { t, locale, setLocale } = useI18n();
  const {
    accounts,
    holdings,
    transactions,
    settings,
    updateSettings,
    setBaseCurrency,
    triggerSimulatedSync,
  } = useOFinanceData();
  const { privacyMode, togglePrivacyMode } = useOFinanceUI();
  const navigate = useNavigate();

  const [query, setQuery] = useState('');
  const [activeIndex, setActiveIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (open) {
      setQuery('');
      setActiveIndex(0);
      setTimeout(() => inputRef.current?.focus(), 10);
    }
  }, [open]);

  const items = useMemo<CommandItem[]>(() => {
    const q = query.trim().toLowerCase();
    const list: CommandItem[] = [];

    const routes = [
      { path: '/', label: t.nav.overview.main, sub: t.nav.overview.sub },
      { path: '/accounts', label: t.nav.accounts.main, sub: t.nav.accounts.sub },
      { path: '/transactions', label: t.nav.transactions.main, sub: t.nav.transactions.sub },
      { path: '/accounting', label: t.nav.accounting.main, sub: t.nav.accounting.sub },
      { path: '/portfolio', label: t.nav.portfolio.main, sub: t.nav.portfolio.sub },
      { path: '/market-intelligence', label: t.nav.market.main, sub: t.nav.market.sub },
      { path: '/quant-lab', label: t.nav.quant.main, sub: t.nav.quant.sub },
      { path: '/agent-center', label: t.nav.assistant.main, sub: t.nav.assistant.sub },
      { path: '/approvals', label: t.nav.approvals.main, sub: t.nav.approvals.sub },
      { path: '/audit', label: t.nav.audit.main, sub: t.nav.audit.sub },
      { path: '/settings', label: t.nav.settings.main, sub: t.nav.settings.sub },
    ];

    for (const r of routes) {
      if (!q || r.label.toLowerCase().includes(q) || r.sub.toLowerCase().includes(q) || r.path.includes(q)) {
        list.push({
          id: `route-${r.path}`,
          group: 'Navigation',
          title: r.label,
          subtitle: r.sub,
          rightBadge: r.path,
          onSelect: () => {
            navigate(r.path);
            onClose();
          },
        });
      }
    }

    const actions: CommandItem[] = [
      {
        id: 'act-privacy',
        group: 'Quick Action',
        title: privacyMode
          ? locale === 'zh' ? '关闭隐私模糊模式 (显示金额)' : 'Disable Privacy Mode (Show Amounts)'
          : locale === 'zh' ? '开启隐私模糊模式 (隐藏金额)' : 'Enable Privacy Mode (Blur Amounts)',
        subtitle: 'Shift + P',
        rightBadge: privacyMode ? 'ON' : 'OFF',
        onSelect: () => {
          togglePrivacyMode();
          onClose();
        },
      },
      {
        id: 'act-theme',
        group: 'Quick Action',
        title: settings.theme === 'dark'
          ? locale === 'zh' ? '切换至日间浅色主题' : 'Switch to Daylight Light Theme'
          : locale === 'zh' ? '切换至机构深色主题' : 'Switch to Institutional Dark Theme',
        rightBadge: settings.theme.toUpperCase(),
        onSelect: () => {
          updateSettings({ theme: settings.theme === 'dark' ? 'light' : 'dark' });
          onClose();
        },
      },
      {
        id: 'act-lang',
        group: 'Quick Action',
        title: locale === 'zh' ? 'Switch UI Language to English' : '切换界面语言为简体中文',
        rightBadge: locale === 'zh' ? 'EN' : '中文',
        onSelect: () => {
          setLocale(locale === 'zh' ? 'en' : 'zh');
          onClose();
        },
      },
      {
        id: 'act-sync',
        group: 'Quick Action',
        title: locale === 'zh' ? '立即执行账户同步' : 'Trigger Global Account Sync',
        rightBadge: 'SYNC',
        onSelect: () => {
          triggerSimulatedSync();
          onClose();
        },
      },
      ...(['USD', 'GBP', 'EUR', 'CNY'] as CurrencyCode[]).map((ccy) => ({
        id: `act-ccy-${ccy}`,
        group: 'Quick Action' as const,
        title: locale === 'zh' ? `切换基准货币为 ${ccy}` : `Set Base Currency to ${ccy}`,
        rightBadge: ccy,
        onSelect: () => {
          setBaseCurrency(ccy);
          onClose();
        },
      })),
    ];

    for (const act of actions) {
      if (!q || act.title.toLowerCase().includes(q) || (act.rightBadge || '').toLowerCase().includes(q)) {
        list.push(act);
      }
    }

    if (q) {
      for (const acc of accounts) {
        if (
          acc.accountName.toLowerCase().includes(q) ||
          acc.institution.toLowerCase().includes(q) ||
          acc.currency.toLowerCase().includes(q)
        ) {
          list.push({
            id: `acc-${acc.id}`,
            group: 'Account',
            title: acc.accountName,
            subtitle: acc.institution,
            rightBadge: acc.currency,
            onSelect: () => {
              navigate('/accounts');
              onClose();
            },
          });
        }
      }
      for (const h of holdings) {
        if (
          h.symbol.toLowerCase().includes(q) ||
          h.securityName.toLowerCase().includes(q) ||
          h.sector.toLowerCase().includes(q)
        ) {
          list.push({
            id: `hold-${h.id}`,
            group: 'Holding',
            title: `${h.symbol} · ${h.securityName}`,
            subtitle: `${h.institution} · ${h.sector}`,
            rightBadge: `${h.quantity} sh`,
            onSelect: () => {
              navigate('/portfolio');
              onClose();
            },
          });
        }
      }
      for (const tx of transactions.slice(0, 20)) {
        if (
          tx.description.toLowerCase().includes(q) ||
          tx.payee.toLowerCase().includes(q) ||
          (tx.symbol && tx.symbol.toLowerCase().includes(q))
        ) {
          list.push({
            id: `tx-${tx.id}`,
            group: 'Transaction',
            title: tx.description,
            subtitle: `${tx.date} · ${tx.payee}`,
            rightBadge: `${tx.amount} ${tx.currency}`,
            onSelect: () => {
              navigate('/transactions');
              onClose();
            },
          });
        }
      }
    }

    return list.slice(0, 18);
  }, [
    query,
    t.nav,
    locale,
    privacyMode,
    settings.theme,
    accounts,
    holdings,
    transactions,
    navigate,
    onClose,
    togglePrivacyMode,
    updateSettings,
    setLocale,
    triggerSimulatedSync,
    setBaseCurrency,
  ]);

  useEffect(() => {
    setActiveIndex(0);
  }, [query]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      } else if (e.key === 'ArrowDown') {
        e.preventDefault();
        setActiveIndex((prev) => (items.length ? (prev + 1) % items.length : 0));
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        setActiveIndex((prev) => (items.length ? (prev - 1 + items.length) % items.length : 0));
      } else if (e.key === 'Enter' && items[activeIndex]) {
        e.preventDefault();
        items[activeIndex].onSelect();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, items, activeIndex, onClose]);

  if (!open) return null;

  const groupIcon = (group: CommandItem['group']) => {
    switch (group) {
      case 'Navigation':
        return <Compass className="w-3.5 h-3.5 text-blue-500 shrink-0" />;
      case 'Quick Action':
        return <Sparkles className="w-3.5 h-3.5 text-amber-500 shrink-0" />;
      case 'Account':
        return <Landmark className="w-3.5 h-3.5 text-emerald-500 shrink-0" />;
      case 'Holding':
        return <PieChart className="w-3.5 h-3.5 text-indigo-500 shrink-0" />;
      case 'Transaction':
        return <ArrowLeftRight className="w-3.5 h-3.5 text-slate-400 shrink-0" />;
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Command Palette"
      onClick={onClose}
      className="fixed inset-0 z-50 bg-black/60 backdrop-blur-[2px] flex items-start justify-center pt-[12vh] px-4"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-xl bg-white dark:bg-[#111726] border border-slate-200 dark:border-slate-700 rounded-md shadow-2xl overflow-hidden"
      >
        <div className="flex items-center gap-2.5 px-4 py-3 border-b border-slate-200 dark:border-slate-800">
          <Search className="w-4 h-4 text-slate-400 shrink-0" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={
              locale === 'zh'
                ? '输入页面名称、股票代码、账户或快捷命令 (↑↓ 选择，Enter 执行)...'
                : 'Jump to page, ticker, account, or run quick action (↑↓ navigate, Enter select)...'
            }
            className="flex-1 bg-transparent text-xs text-slate-900 dark:text-slate-100 placeholder-slate-400 focus:outline-none"
          />
          <button
            type="button"
            onClick={onClose}
            aria-label="Close command palette"
            className="p-1 text-slate-400 hover:text-slate-200"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="max-h-[52vh] overflow-y-auto p-2 space-y-0.5 text-xs">
          {items.length === 0 ? (
            <div className="py-8 text-center text-slate-500">
              {locale === 'zh' ? '未找到匹配命令或金融实体' : 'No matching commands or entities found.'}
            </div>
          ) : (
            items.map((item, idx) => (
              <button
                key={item.id}
                type="button"
                onMouseEnter={() => setActiveIndex(idx)}
                onClick={item.onSelect}
                className={`w-full flex items-center justify-between gap-3 px-3 py-2 rounded text-left transition-colors ${
                  idx === activeIndex
                    ? 'bg-blue-600/15 text-slate-900 dark:text-white'
                    : 'text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800/60'
                }`}
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  {groupIcon(item.group)}
                  <div className="min-w-0">
                    <div className="font-medium truncate">{item.title}</div>
                    {item.subtitle && (
                      <div className="text-[10px] text-slate-500 truncate">{item.subtitle}</div>
                    )}
                  </div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  {item.rightBadge && (
                    <span className="font-mono text-[10px] px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400">
                      {item.rightBadge}
                    </span>
                  )}
                  {idx === activeIndex && <CornerDownLeft className="w-3 h-3 text-blue-500" />}
                </div>
              </button>
            ))
          )}
        </div>

        <div className="px-4 py-2 border-t border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/60 flex items-center justify-between text-[10px] font-mono text-slate-500">
          <span>↑↓ Navigate · Enter Select · Esc Close</span>
          <span>O-Finance Command Palette (⌘K / Ctrl+K)</span>
        </div>
      </div>
    </div>
  );
};

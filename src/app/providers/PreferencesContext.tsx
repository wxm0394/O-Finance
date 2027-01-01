import React, {
  createContext,
  useContext,
  useState,
  useEffect,
  useCallback,
  useMemo,
  useRef,
} from 'react';
import type { CurrencyCode, SystemSettingsState } from '../../types';
import type { PreferencesContextValue, ToastPayload } from './types';

const SETTINGS_STORAGE_KEY = 'ofinance_demo_settings_v1';
const PRIVACY_STORAGE_KEY = 'ofinance_privacy_mode';

const DEFAULT_SETTINGS: SystemSettingsState = {
  defaultCurrency: 'USD',
  timezone: 'UTC (Coordinated Universal Time)',
  theme: 'dark',
  autoSyncEnabled: true,
  syncFrequency: '6h',
  localBackendUrl: import.meta.env.VITE_API_BASE_URL || 'http://127.0.0.1:8000',
  favaUrl: import.meta.env.VITE_FAVA_URL || 'http://127.0.0.1:5000',
  beancountFilePath: '~/o-finance/ledger/main.beancount',
  dailyAnalysisApiUrl: 'http://127.0.0.1:8090/api/v1/reports',
  assistantDailyBudgetUSD: 25.0,
  assistantMaxStepsPerRun: 8,
  strictHumanInTheLoop: true,
  readOnlyConnectorsEnforced: true,
  dataRetentionDays: 3650,
};

const PreferencesContext = createContext<PreferencesContextValue | undefined>(undefined);

export const PreferencesProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [settings, setSettings] = useState<SystemSettingsState>(() => {
    try {
      const saved = localStorage.getItem(SETTINGS_STORAGE_KEY);
      if (saved) return { ...DEFAULT_SETTINGS, ...JSON.parse(saved) };
    } catch {
      // ignore storage errors
    }
    return DEFAULT_SETTINGS;
  });

  const [baseCurrency, setBaseCurrencyState] = useState<CurrencyCode>(settings.defaultCurrency);
  const [globalSearchQuery, setGlobalSearchQuery] = useState('');
  const [toastMessage, setToastMessage] = useState<ToastPayload | null>(null);
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const [privacyMode, setPrivacyMode] = useState<boolean>(() => {
    try {
      return localStorage.getItem(PRIVACY_STORAGE_KEY) === 'true';
    } catch {
      return false;
    }
  });

  useEffect(() => {
    const root = document.documentElement;
    if (settings.theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
  }, [settings.theme]);

  useEffect(() => {
    const root = document.documentElement;
    if (privacyMode) {
      root.classList.add('privacy-blur');
    } else {
      root.classList.remove('privacy-blur');
    }
    try {
      localStorage.setItem(PRIVACY_STORAGE_KEY, String(privacyMode));
    } catch {
      // ignore
    }
  }, [privacyMode]);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    };
  }, []);

  const dismissToast = useCallback(() => {
    if (toastTimerRef.current) {
      clearTimeout(toastTimerRef.current);
      toastTimerRef.current = null;
    }
    setToastMessage(null);
  }, []);

  const showToast = useCallback((text: string, type: ToastPayload['type'] = 'info') => {
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    setToastMessage({ text, type });
    toastTimerRef.current = setTimeout(() => {
      setToastMessage((prev) => (prev?.text === text ? null : prev));
      toastTimerRef.current = null;
    }, 3800);
  }, []);

  const togglePrivacyMode = useCallback(() => {
    setPrivacyMode((prev) => !prev);
  }, []);

  const setBaseCurrency = useCallback(
    (c: CurrencyCode) => {
      setBaseCurrencyState(c);
      setSettings((prev) => {
        const next = { ...prev, defaultCurrency: c };
        try {
          localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(next));
        } catch {
          // ignore
        }
        return next;
      });
      showToast(`Display Base Currency switched to ${c} (Deterministic Simulated FX applied)`, 'info');
    },
    [showToast]
  );

  const updateSettings = useCallback(
    (partial: Partial<SystemSettingsState>) => {
      setSettings((prev) => {
        const next = { ...prev, ...partial };
        if (partial.defaultCurrency) {
          setBaseCurrencyState(partial.defaultCurrency);
        }
        try {
          localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(next));
        } catch {
          // ignore
        }
        return next;
      });
      showToast('System settings saved to local Demo state.', 'success');
    },
    [showToast]
  );

  const value = useMemo<PreferencesContextValue>(
    () => ({
      baseCurrency,
      setBaseCurrency,
      settings,
      updateSettings,
      globalSearchQuery,
      setGlobalSearchQuery,
      toastMessage,
      showToast,
      dismissToast,
      privacyMode,
      togglePrivacyMode,
    }),
    [
      baseCurrency,
      setBaseCurrency,
      settings,
      updateSettings,
      globalSearchQuery,
      toastMessage,
      showToast,
      dismissToast,
      privacyMode,
      togglePrivacyMode,
    ]
  );

  return <PreferencesContext.Provider value={value}>{children}</PreferencesContext.Provider>;
};

export function usePreferences(): PreferencesContextValue {
  const ctx = useContext(PreferencesContext);
  if (!ctx) throw new Error('usePreferences must be used within a PreferencesProvider');
  return ctx;
}

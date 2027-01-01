import React from 'react';

interface FavaIntegrationModalProps {
  favaUrl: string;
  beancountFilePath: string;
  onClose: () => void;
}

export const FavaIntegrationModal: React.FC<FavaIntegrationModalProps> = ({
  favaUrl,
  beancountFilePath,
  onClose,
}) => {
  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Fava Integration Status"
      className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4"
    >
      <div className="bg-white dark:bg-[#111726] border border-slate-200 dark:border-slate-700 rounded max-w-lg w-full p-5 space-y-4 shadow-2xl">
        <h3 className="text-sm font-display font-bold text-slate-900 dark:text-white">
          Fava Local Web UI Integration (Placeholder Mode)
        </h3>
        <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
          In O-Finance’s architecture, <strong>Beancount</strong> is the authoritative plain-text double-entry ledger and <strong>Fava</strong> serves as the dedicated accounting report interface running locally at <code className="font-mono text-blue-400">{favaUrl}</code>.
        </p>
        <div className="p-3 rounded bg-amber-500/10 border border-amber-500/30 text-amber-700 dark:text-amber-300 text-xs font-mono space-y-1">
          <div>Fava Service Status: Offline (Cloud Demo Environment)</div>
          <div>Ledger File Path: {beancountFilePath}</div>
          <div>Local Command: fava ~/o-finance/ledger/main.beancount --port 5000</div>
        </div>
        <div className="flex justify-end">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-1.5 rounded bg-blue-600 text-white text-xs font-medium"
          >
            Understood
          </button>
        </div>
      </div>
    </div>
  );
};

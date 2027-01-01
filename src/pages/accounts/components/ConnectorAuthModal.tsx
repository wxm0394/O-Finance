import React from 'react';
import { ShieldAlert, X, Lock } from 'lucide-react';
import { ConnectorConfig } from '../../../types';

interface ConnectorAuthModalProps {
  connector: ConnectorConfig;
  onClose: () => void;
  onConfirmGrant: (connectorId: string) => void;
}

export const ConnectorAuthModal: React.FC<ConnectorAuthModalProps> = ({
  connector,
  onClose,
  onConfirmGrant,
}) => {
  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Simulated Connector Authorization"
      className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4"
    >
      <div className="bg-white dark:bg-[#111726] border border-slate-200 dark:border-slate-700 rounded max-w-lg w-full p-5 space-y-4 shadow-2xl">
        <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-3">
          <div className="flex items-center gap-2">
            <ShieldAlert className="w-4 h-4 text-amber-500" />
            <h3 className="text-sm font-display font-bold text-slate-900 dark:text-white">
              Simulated Read-Only Authorization · {connector.institution} (DEMO)
            </h3>
          </div>
          <button
            type="button"
            aria-label="Close authorization modal"
            onClick={onClose}
            className="text-slate-400 hover:text-slate-200"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-3 rounded bg-amber-500/10 border border-amber-500/30 text-amber-700 dark:text-amber-300 text-xs font-mono">
          DEMO SIMULATION ONLY — This dialog does NOT connect to {connector.institution} or collect any banking credentials. In production local deployment, OAuth / Flex tokens are stored exclusively in the local Python FastAPI vault.
        </div>

        <div className="space-y-2 text-xs font-mono bg-slate-50 dark:bg-slate-900 p-3 rounded border border-slate-200 dark:border-slate-800">
          <div>
            <span className="text-slate-400">Planned Adapter:</span> {connector.plannedConnector}
          </div>
          <div>
            <span className="text-slate-400">Permission Scope:</span> {connector.permissionsScope}
          </div>
          <div className="flex items-center gap-1.5 text-emerald-600 dark:text-emerald-400 pt-1">
            <Lock className="w-3.5 h-3.5" />
            <span>Zero Write / Trading / Transfer Permissions Requested</span>
          </div>
        </div>

        <div className="flex justify-end gap-2 pt-2">
          <button
            type="button"
            onClick={onClose}
            className="px-3 py-1.5 rounded bg-slate-200 dark:bg-slate-800 text-slate-800 dark:text-slate-200 text-xs font-medium"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={() => {
              onConfirmGrant(connector.id);
              onClose();
            }}
            className="px-4 py-1.5 rounded bg-blue-600 hover:bg-blue-500 text-white text-xs font-medium"
          >
            Simulate Read-Only Grant (DEMO)
          </button>
        </div>
      </div>
    </div>
  );
};

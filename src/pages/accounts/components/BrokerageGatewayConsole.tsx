import React from 'react';
import { RefreshCw, Link2, Unlink, Loader2, Play } from 'lucide-react';
import { ApprovalTask } from '../../../types';
import { BrokerageStatusState, StagingOrderFormState } from '../types';

interface BrokerageGatewayConsoleProps {
  brokerageStatus: BrokerageStatusState;
  stagingOrder: StagingOrderFormState;
  setStagingOrder: React.Dispatch<React.SetStateAction<StagingOrderFormState>>;
  isStagingOrder: boolean;
  gatewayBusyAction: string | null;
  stagingError: string | null;
  approvedBrokerageTasks: ApprovalTask[];
  onGatewayControl: (action: string) => void;
  onSchwabAuthUrl: () => void;
  onStageOrder: () => void;
  onExecuteApprovedOrder: (payload: { approval_id: string; order_payload: Record<string, any> }) => void;
}

export const BrokerageGatewayConsole: React.FC<BrokerageGatewayConsoleProps> = ({
  brokerageStatus,
  stagingOrder,
  setStagingOrder,
  isStagingOrder,
  gatewayBusyAction,
  stagingError,
  approvedBrokerageTasks,
  onGatewayControl,
  onSchwabAuthUrl,
  onStageOrder,
  onExecuteApprovedOrder,
}) => {
  return (
    <div className="rounded bg-white dark:bg-[#0F1420] border border-slate-200 dark:border-slate-800 overflow-hidden">
      <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
        <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
          Embedded Brokerage Gateway & Order Staging
        </h2>
        <div className="flex items-center gap-2 text-xs">
          <span className="text-slate-500 dark:text-slate-400">Port:</span>
          <span className="font-mono text-slate-400 dark:text-slate-200">{brokerageStatus.port}</span>
        </div>
      </div>

      <div className="px-4 py-4 space-y-4">
        {/* Gateway Control Panel */}
        <div className="bg-slate-50 dark:bg-slate-900/70 border border-slate-200 dark:border-slate-700 rounded p-4">
          <h3 className="text-xs font-semibold text-slate-600 dark:text-slate-400 mb-3">Gateway Control</h3>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => onGatewayControl('start')}
              disabled={brokerageStatus.gateway_status === 'RUNNING' || gatewayBusyAction !== null}
              className="flex-1 min-w-[130px] justify-center py-1.5 px-3 rounded bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white text-xs font-medium flex items-center gap-1.5"
              aria-label="Start Brokerage Gateway"
            >
              {gatewayBusyAction === 'start' ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Play className="w-3.5 h-3.5" />} Start Gateway
            </button>
            <button
              type="button"
              onClick={() => onGatewayControl('stop')}
              disabled={brokerageStatus.gateway_status === 'STOPPED' || gatewayBusyAction !== null}
              className="flex-1 min-w-[130px] justify-center py-1.5 px-3 rounded bg-rose-600 hover:bg-rose-500 disabled:opacity-50 text-white text-xs font-medium flex items-center gap-1.5"
              aria-label="Stop Brokerage Gateway"
            >
              {gatewayBusyAction === 'stop' ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Unlink className="w-3.5 h-3.5" />} Stop Gateway
            </button>
            <button
              type="button"
              onClick={() => onGatewayControl('tickle')}
              disabled={brokerageStatus.gateway_status === 'STOPPED' || gatewayBusyAction !== null}
              className="flex-1 min-w-[130px] justify-center py-1.5 px-3 rounded bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-white text-xs font-medium flex items-center gap-1.5"
              aria-label="Keepalive Tickle Gateway"
            >
              {gatewayBusyAction === 'tickle' ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <RefreshCw className="w-3.5 h-3.5" />} Keepalive Tickle
            </button>
          </div>
        </div>

        {/* Schwab OAuth Login */}
        <div className="bg-slate-50 dark:bg-slate-900/70 border border-slate-200 dark:border-slate-700 rounded p-4">
          <h3 className="text-xs font-semibold text-slate-600 dark:text-slate-400 mb-3">Schwab OAuth</h3>
          <div className="space-y-2">
            {brokerageStatus.schwab_oauth_status === 'UNCONFIGURED' ? (
              <button
                type="button"
                onClick={onSchwabAuthUrl}
                className="w-full py-1.5 px-2 rounded bg-slate-900 dark:bg-blue-600 text-white text-xs font-medium hover:opacity-90 flex items-center justify-center gap-1.5"
                aria-label="Initiate Schwab OAuth flow"
              >
                <Link2 className="w-3.5 h-3.5" /> Initiate Schwab OAuth
              </button>
            ) : brokerageStatus.schwab_oauth_status === 'AUTHENTICATED' ? (
              <div className="p-2 rounded bg-emerald-500/10 border border-emerald-500/30 text-emerald-400 dark:text-emerald-300 text-xs font-mono">
                <span className="font-medium">Connected:</span> {brokerageStatus.schwab_config.account_id}
              </div>
            ) : (
              <div className="p-2 rounded bg-rose-500/10 border border-rose-500/30 text-rose-400 dark:text-rose-300 text-xs font-mono">
                <span className="font-medium">Auth Required:</span> {brokerageStatus.schwab_oauth_status}
              </div>
            )}
          </div>
        </div>

        {/* IBKR Config Status */}
        <div className="bg-slate-50 dark:bg-slate-900/70 border border-slate-200 dark:border-slate-700 rounded p-4">
          <h3 className="text-xs font-semibold text-slate-600 dark:text-slate-400 mb-3">IBKR Configuration</h3>
          <div className="grid grid-cols-2 gap-2 text-xs">
            <div>
              <span className="text-slate-500 dark:text-slate-400 block">Gateway URL</span>
              <div className="mt-1 font-mono text-slate-800 dark:text-slate-200 overflow-x-auto whitespace-nowrap">
                {brokerageStatus.ibkr_config.gateway_url}
              </div>
            </div>
            <div>
              <span className="text-slate-500 dark:text-slate-400 block">Account ID</span>
              <div className="mt-1 font-mono text-slate-800 dark:text-slate-200 overflow-x-auto whitespace-nowrap">
                {brokerageStatus.ibkr_config.account_id}
              </div>
            </div>
          </div>
        </div>

        {/* Embedded Monospace Terminal - Real-time Circular Logs */}
        <div className="bg-slate-900 dark:bg-slate-900 rounded p-4 max-h-[200px] overflow-y-auto">
          <h3 className="text-xs font-semibold text-slate-400 dark:text-slate-500 mb-2">
            Gateway Console Logs (circular buffer: 200 lines)
          </h3>
          <div className="font-mono text-[10px] text-slate-400 dark:text-slate-500 whitespace-pre-wrap overflow-auto">
            {brokerageStatus.console_logs.map((log, idx) => (
              <div key={idx} className="mb-0.5 text-slate-400 dark:text-slate-500">
                {log}
              </div>
            ))}
            {brokerageStatus.console_logs.length === 0 && (
              <div className="italic text-slate-500 dark:text-slate-400">
                No logs yet. Start the gateway to see real-time logs.
              </div>
            )}
          </div>
        </div>

        {/* Approved Brokerage Orders Ready for Execution */}
        {approvedBrokerageTasks.length > 0 && (
          <div className="bg-slate-50 dark:bg-slate-900/70 border border-slate-200 dark:border-slate-700 rounded p-4">
            <h3 className="text-xs font-semibold text-slate-600 dark:text-slate-400 mb-3">
              Approved Brokerage Orders Ready for Execution ({approvedBrokerageTasks.length})
            </h3>
            <div className="space-y-3">
              {approvedBrokerageTasks.map((task) => {
                let orderPayload: Record<string, any> = {};
                try {
                  orderPayload = JSON.parse(task.rawPayload);
                } catch {
                  orderPayload = { raw: task.rawPayload };
                }
                const isExecuted = brokerageStatus.console_logs.some((log) => log.includes(task.id));
                return (
                  <div
                    key={task.id}
                    className="p-3 rounded bg-slate-900 dark:bg-slate-800 border border-slate-700 flex flex-col md:flex-row md:items-center justify-between gap-3"
                  >
                    <div>
                      <div className="font-mono text-xs font-bold text-blue-400">
                        {task.id} · {task.title}
                      </div>
                      <div className="text-[11px] text-slate-400 mt-0.5">{task.proposedAction}</div>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        onExecuteApprovedOrder({ approval_id: task.id, order_payload: orderPayload })
                      }
                      disabled={isExecuted}
                      className={`px-3 py-1.5 rounded text-xs font-medium inline-flex items-center gap-1.5 shrink-0 ${
                        isExecuted
                          ? 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/30'
                          : 'bg-emerald-600 hover:bg-emerald-500 text-white'
                      }`}
                    >
                      <Play className="w-3.5 h-3.5" />
                      <span>{isExecuted ? 'Executed' : 'Execute Order & Commit Ledger'}</span>
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* HITL Order Intent Staging Form */}
        <div className="bg-slate-50 dark:bg-slate-900/70 border border-slate-200 dark:border-slate-700 rounded p-4">
          <h3 className="text-xs font-semibold text-slate-600 dark:text-slate-400 mb-3">
            Stage Brokerage Order Intent
          </h3>
          <p className="text-[10px] text-slate-500 dark:text-slate-400 mb-3">
            Step A: Stage order intent to Approval Inbox (portfolio_analysis mode, EXECUTE_BROKERAGE_ORDER action). Creates APR-* task.
          </p>
          <form
            className="space-y-3"
            onSubmit={(e) => {
              e.preventDefault();
              onStageOrder();
            }}
          >
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="text-[10px] text-slate-600 dark:text-slate-400 block mb-1">Broker</label>
                <select
                  value={stagingOrder.broker}
                  onChange={(e) => setStagingOrder({ ...stagingOrder, broker: e.target.value })}
                  className="w-full py-1 px-2 rounded bg-slate-900 dark:bg-slate-800 text-slate-100 dark:text-slate-200"
                >
                  <option value="IBKR">IBKR</option>
                  <option value="SCHWAB">Charles Schwab</option>
                </select>
              </div>
              <div>
                <label className="text-[10px] text-slate-600 dark:text-slate-400 block mb-1">Account ID</label>
                <input
                  type="text"
                  value={stagingOrder.account_id}
                  onChange={(e) => setStagingOrder({ ...stagingOrder, account_id: e.target.value })}
                  className="w-full py-1 px-2 rounded bg-slate-900 dark:bg-slate-800 text-slate-100 dark:text-slate-200"
                  placeholder="e.g. U12345678"
                />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="text-[10px] text-slate-600 dark:text-slate-400 block mb-1">Symbol</label>
                <input
                  type="text"
                  value={stagingOrder.symbol}
                  onChange={(e) => setStagingOrder({ ...stagingOrder, symbol: e.target.value })}
                  className="w-full py-1 px-2 rounded bg-slate-900 dark:bg-slate-800 text-slate-100 dark:text-slate-200"
                  placeholder="e.g. AAPL"
                />
              </div>
              <div>
                <label className="text-[10px] text-slate-600 dark:text-slate-400 block mb-1">Side</label>
                <select
                  value={stagingOrder.side}
                  onChange={(e) => setStagingOrder({ ...stagingOrder, side: e.target.value })}
                  className="w-full py-1 px-2 rounded bg-slate-900 dark:bg-slate-800 text-slate-100 dark:text-slate-200"
                >
                  <option value="BUY">BUY</option>
                  <option value="SELL">SELL</option>
                </select>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="text-[10px] text-slate-600 dark:text-slate-400 block mb-1">Quantity</label>
                <input
                  type="number"
                  value={stagingOrder.quantity}
                  onChange={(e) => setStagingOrder({ ...stagingOrder, quantity: Number(e.target.value) })}
                  className="w-full py-1 px-2 rounded bg-slate-900 dark:bg-slate-800 text-slate-100 dark:text-slate-200"
                />
              </div>
              <div>
                <label className="text-[10px] text-slate-600 dark:text-slate-400 block mb-1">Order Type</label>
                <select
                  value={stagingOrder.order_type}
                  onChange={(e) => setStagingOrder({ ...stagingOrder, order_type: e.target.value })}
                  className="w-full py-1 px-2 rounded bg-slate-900 dark:bg-slate-800 text-slate-100 dark:text-slate-200"
                >
                  <option value="MARKET">MARKET</option>
                  <option value="LIMIT">LIMIT</option>
                  <option value="STOP">STOP</option>
                </select>
              </div>
            </div>
            {stagingOrder.order_type === 'LIMIT' || stagingOrder.order_type === 'STOP' ? (
              <div>
                <label className="text-[10px] text-slate-600 dark:text-slate-400 block mb-1">
                  Limit Price (optional)
                </label>
                <input
                  type="number"
                  value={stagingOrder.limit_price ?? ''}
                  onChange={(e) =>
                    setStagingOrder({
                      ...stagingOrder,
                      limit_price:
                        stagingOrder.order_type === 'LIMIT'
                          ? Number(e.target.value)
                          : stagingOrder.limit_price,
                    })
                  }
                  className="w-full py-1 px-2 rounded bg-slate-900 dark:bg-slate-800 text-slate-100 dark:text-slate-200"
                  placeholder="e.g. 195.50"
                />
              </div>
            ) : null}
            <div>
              <label className="text-[10px] text-slate-600 dark:text-slate-400 block mb-1">Dry Run</label>
              <select
                value={String(stagingOrder.dry_run ?? true)}
                onChange={(e) => setStagingOrder({ ...stagingOrder, dry_run: e.target.value === 'true' })}
                className="w-full py-1 px-2 rounded bg-slate-900 dark:bg-slate-800 text-slate-100 dark:text-slate-200"
              >
                <option value="true">Yes (simulation only)</option>
                <option value="false">No (real execution if approved)</option>
              </select>
            </div>
            <div className="flex flex-col sm:flex-row sm:items-center gap-2">
              <button
                type="submit"
                className="flex-1 justify-center py-1.5 px-3 rounded bg-blue-600 hover:bg-blue-500 disabled:opacity-50 text-white text-xs font-medium flex items-center gap-1.5"
                disabled={isStagingOrder || !stagingOrder.account_id || !stagingOrder.symbol}
              >
                {isStagingOrder ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Play className="w-3.5 h-3.5" />}
                <span>{isStagingOrder ? 'Staging Draft...' : 'Stage Order Intent (HITL)'}</span>
              </button>
              {stagingError && (
                <span className="text-rose-500 dark:text-rose-400 text-xs font-mono">{stagingError}</span>
              )}
            </div>
          </form>
        </div>
      </div>
    </div>
  );
};

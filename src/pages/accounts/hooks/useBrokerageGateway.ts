import { useState, useEffect, useCallback, useMemo } from 'react';
import { ApprovalTask } from '../../../types';
import { BrokerageService } from '../../../services';
import { ApiClient } from '../../../services/api/client';
import {
  BrokerageStatusState,
  DEFAULT_BROKERAGE_STATUS,
  DEFAULT_STAGING_ORDER,
  StagingOrderFormState,
} from '../types';

function normalizeBrokerageStatus(status: Partial<BrokerageStatusState>): BrokerageStatusState {
  return {
    gateway_status: status.gateway_status || 'STOPPED',
    port: status.port || 5055,
    session_authenticated: status.session_authenticated || false,
    schwab_oauth_status: status.schwab_oauth_status || 'UNCONFIGURED',
    ibkr_config: status.ibkr_config || DEFAULT_BROKERAGE_STATUS.ibkr_config,
    schwab_config: status.schwab_config || DEFAULT_BROKERAGE_STATUS.schwab_config,
    console_logs: status.console_logs || [],
  };
}

interface UseBrokerageGatewayParams {
  approvalTasks: ApprovalTask[];
  showToast: (message: string, type?: 'success' | 'info' | 'warning') => void;
}

export function useBrokerageGateway({ approvalTasks, showToast }: UseBrokerageGatewayParams) {
  const [brokerageStatus, setBrokerageStatus] = useState<BrokerageStatusState>(DEFAULT_BROKERAGE_STATUS);
  const [stagingOrder, setStagingOrder] = useState<StagingOrderFormState>(DEFAULT_STAGING_ORDER);
  const [isStagingOrder, setIsStagingOrder] = useState(false);
  const [gatewayBusyAction, setGatewayBusyAction] = useState<string | null>(null);
  const [stagingError, setStagingError] = useState<string | null>(null);

  useEffect(() => {
    const fetchStatus = async () => {
      if (typeof document !== 'undefined' && document.hidden) return;
      try {
        const status = await BrokerageService.getStatus();
        setBrokerageStatus(normalizeBrokerageStatus(status));
      } catch (e) {
        console.error('Failed to fetch brokerage status:', e);
      }
    };
    fetchStatus();
    if (ApiClient.isDemoMode) return;
    const interval = setInterval(fetchStatus, 5000);
    return () => clearInterval(interval);
  }, []);

  const handleGatewayControl = useCallback(
    async (action: string) => {
      setStagingError(null);
      setGatewayBusyAction(action);
      try {
        await BrokerageService.controlGateway(action);
        const status = await BrokerageService.getStatus();
        setBrokerageStatus(normalizeBrokerageStatus(status));
        showToast(`Gateway command '${action}' completed.`, 'success');
      } catch (e) {
        const msg = e instanceof Error ? e.message : 'Failed to execute gateway control command';
        setStagingError(msg);
        showToast(msg, 'warning');
      } finally {
        setGatewayBusyAction(null);
      }
    },
    [showToast]
  );

  const handleSchwabAuthUrl = useCallback(async () => {
    setStagingError(null);
    try {
      const result = await BrokerageService.getAuthUrl();
      window.open(result.auth_url || '', '_blank', 'noopener,noreferrer');
    } catch {
      const msg = 'Failed to generate Schwab auth URL';
      setStagingError(msg);
      showToast(msg, 'warning');
    }
  }, [showToast]);

  const handleStageOrder = useCallback(async () => {
    setStagingError(null);
    setIsStagingOrder(true);
    try {
      const res = await BrokerageService.stageOrder({
        broker: stagingOrder.broker,
        account_id: stagingOrder.account_id,
        symbol: stagingOrder.symbol,
        side: stagingOrder.side,
        quantity: stagingOrder.quantity,
        order_type: stagingOrder.order_type,
        limit_price: stagingOrder.limit_price,
        dry_run: stagingOrder.dry_run,
      });
      showToast(res.message || `Order draft staged to Approval Inbox (${stagingOrder.symbol}).`, 'success');
    } catch (e) {
      const msg = e instanceof Error ? e.message : 'Failed to stage brokerage order intent';
      setStagingError(msg);
      showToast(msg, 'warning');
    } finally {
      setIsStagingOrder(false);
    }
  }, [stagingOrder, showToast]);

  const handleExecuteApprovedOrder = useCallback(
    async (payload: { approval_id: string; order_payload: Record<string, any> }) => {
      setStagingError(null);
      try {
        await BrokerageService.executeApprovedOrder(payload);
        showToast(`Approved order ${payload.approval_id} executed (dry-run simulation) & logged.`, 'success');
      } catch (e) {
        const msg = e instanceof Error ? e.message : 'Failed to execute approved order';
        setStagingError(msg);
        showToast(msg, 'warning');
      }
    },
    [showToast]
  );

  const approvedBrokerageTasks = useMemo(
    () =>
      approvalTasks.filter(
        (task) =>
          task.status === 'Approved' &&
          (task.id.startsWith('APR-') || task.proposedAction.toLowerCase().includes('brokerage'))
      ),
    [approvalTasks]
  );

  return {
    brokerageStatus,
    stagingOrder,
    setStagingOrder,
    isStagingOrder,
    gatewayBusyAction,
    stagingError,
    approvedBrokerageTasks,
    handleGatewayControl,
    handleSchwabAuthUrl,
    handleStageOrder,
    handleExecuteApprovedOrder,
  };
}

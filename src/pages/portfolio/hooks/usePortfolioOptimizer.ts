import { useState, useMemo, useCallback } from 'react';
import {
  CurrencyCode,
  FinancialAccount,
  PortfolioHolding,
  PortfolioOptimizationMethod,
} from '../../../types';
import { GovernanceContextValue, PreferencesContextValue } from '../../../app/providers/types';
import { optimizePortfolioAllocationLocal } from '../../../utils/finance';
import { ResearchService } from '../../../services';

export interface UsePortfolioOptimizerParams {
  accounts: FinancialAccount[];
  holdings: PortfolioHolding[];
  baseCurrency: CurrencyCode;
  showToast: PreferencesContextValue['showToast'];
  appendAuditLog: GovernanceContextValue['appendAuditLog'];
}

export function usePortfolioOptimizer({
  accounts,
  holdings,
  baseCurrency,
  showToast,
  appendAuditLog,
}: UsePortfolioOptimizerParams) {
  const [optMethod, setOptMethod] = useState<PortfolioOptimizationMethod>('hrp');
  const [optMaxWeightPct, setOptMaxWeightPct] = useState<number>(15);
  const [blViews, setBlViews] = useState<Record<string, number>>({
    NVDA: 0.18,
    VOO: 0.11,
    TLT: 0.06,
  });
  const [isStagingRebalance, setIsStagingRebalance] = useState(false);

  const optimizationResult = useMemo(
    () =>
      optimizePortfolioAllocationLocal(accounts, holdings, baseCurrency, {
        method: optMethod,
        maxWeight: optMaxWeightPct / 100,
        views: blViews,
      }),
    [accounts, holdings, baseCurrency, optMethod, optMaxWeightPct, blViews]
  );

  const updateBlView = useCallback((symbol: string, pctValue: number) => {
    setBlViews((prev) => ({ ...prev, [symbol]: pctValue / 100 }));
  }, []);

  const handleStageRebalance = useCallback(async () => {
    if (optimizationResult.trades.length === 0) {
      showToast('No discrete rebalance trades above minimum threshold to stage.', 'info');
      return;
    }
    setIsStagingRebalance(true);
    try {
      const res: any = await ResearchService.stageRebalance({
        method: optMethod,
        trades: optimizationResult.trades.slice(0, 10).map((tr) => ({
          symbol: tr.symbol,
          side: tr.side,
          shares: tr.shares,
          estimated_price: tr.estimatedPrice,
          broker: 'ibkr',
          account_id: 'U12345678',
        })),
      });
      appendAuditLog({
        category: 'Approval Decision',
        actor: `PortfolioOptimizer (${optMethod.toUpperCase()})`,
        action: `Staged ${res.staged_count ?? optimizationResult.trades.length} discrete rebalance drafts`,
        target: 'Approval Inbox (HITL)',
        severity: 'Info',
        details: `Dry-run discrete allocation drafts queued for operator sign-off (Max Cap ${optMaxWeightPct}%).`,
      });
      showToast(
        res.message || `Staged ${optimizationResult.trades.length} rebalance order drafts to Approval Inbox.`,
        'success'
      );
    } catch (err: any) {
      showToast(`Failed to stage rebalance drafts: ${err?.message || 'Unknown error'}`, 'warning');
    } finally {
      setIsStagingRebalance(false);
    }
  }, [optimizationResult.trades, optMethod, optMaxWeightPct, appendAuditLog, showToast]);

  return {
    optMethod,
    setOptMethod,
    optMaxWeightPct,
    setOptMaxWeightPct,
    blViews,
    updateBlView,
    isStagingRebalance,
    optimizationResult,
    handleStageRebalance,
  };
}

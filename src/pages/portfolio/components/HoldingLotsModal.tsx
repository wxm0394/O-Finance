import React, { useEffect } from 'react';
import { PortfolioHolding } from '../../../types';
import { formatCurrency } from '../../../utils/finance';
import { Modal } from '../../../components/Modal';
import { useI18n } from '../../../i18n';

interface HoldingLotsModalProps {
  holding: PortfolioHolding | null;
  onClose: () => void;
}

export const HoldingLotsModal: React.FC<HoldingLotsModalProps> = ({ holding, onClose }) => {
  const { t, l } = useI18n();

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  return (
    <Modal
      open={Boolean(holding)}
      onClose={onClose}
      title={holding ? `${holding.symbol} · ${holding.securityName}` : ''}
      subtitle={holding ? `${holding.accountName} · Last Price Update: ${holding.lastPriceUpdate}` : undefined}
    >
      {holding && (
        <div className="space-y-4">
          <div className="grid grid-cols-3 gap-2.5 text-xs font-mono bg-slate-50 dark:bg-slate-900 p-3 rounded border border-slate-200 dark:border-slate-800">
            <div>
              <span className="text-[10px] text-slate-400 block">Shares / Qty</span>
              <span className="font-bold">{holding.quantity}</span>
            </div>
            <div>
              <span className="text-[10px] text-slate-400 block">Average Cost</span>
              <span>
                {formatCurrency(holding.averageCost, holding.currency)} {holding.currency}
              </span>
            </div>
            <div>
              <span className="text-[10px] text-slate-400 block">Current Price (Sim)</span>
              <span className="font-bold">
                {formatCurrency(holding.currentPrice, holding.currency)} {holding.currency}
              </span>
            </div>
            <div>
              <span className="text-[10px] text-slate-400 block">Market Value</span>
              <span className="font-bold">
                {formatCurrency(holding.marketValue, holding.currency)}
              </span>
            </div>
            <div>
              <span className="text-[10px] text-slate-400 block">Unrealized P&L</span>
              <span className="text-emerald-500 font-bold">
                {formatCurrency(holding.unrealizedPnL, holding.currency, { showSign: true })}
              </span>
            </div>
            <div>
              <span className="text-[10px] text-slate-400 block">YTD Dividends</span>
              <span>{formatCurrency(holding.dividendsYTD, holding.currency)}</span>
            </div>
          </div>

          <div>
            <div className="text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
              {t.portfolio.lotModalTitle}
            </div>
            <div className="space-y-1.5 font-mono text-xs">
              {holding.recentChanges.map((ch, idx) => (
                <div
                  key={idx}
                  className="p-2 rounded bg-slate-50 dark:bg-slate-900/70 border border-slate-200 dark:border-slate-800 flex items-center justify-between"
                >
                  <span>
                    {ch.date} · <strong>{l(ch.action)}</strong>
                  </span>
                  <span>
                    {ch.shares > 0 ? `${ch.shares} shares @ ` : '@ '}
                    {formatCurrency(ch.price, holding.currency)} {holding.currency}
                  </span>
                </div>
              ))}
            </div>
          </div>

          <div className="flex justify-end">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-1.5 rounded bg-slate-200 dark:bg-slate-800 text-slate-800 dark:text-slate-200 text-xs font-medium"
            >
              {t.portfolio.closeModal}
            </button>
          </div>
        </div>
      )}
    </Modal>
  );
};

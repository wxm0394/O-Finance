import React from 'react';
import { ShieldAlert, Calendar, Activity, Layers } from 'lucide-react';
import { currencyPrefix, type DailyAnalysisReport } from '../types';

interface ConsensusSniperCardProps {
  report: DailyAnalysisReport;
  busy: boolean;
  onInjectToImpact: (report: DailyAnalysisReport) => void;
}

export const ConsensusSniperCard: React.FC<ConsensusSniperCardProps> = ({
  report: rep,
  busy,
  onInjectToImpact,
}) => {
  const cs = rep.consensus_strip;
  const sp = rep.sniper_points;
  const pc = rep.portfolio_context;
  const pfx = currencyPrefix(sp?.currency);
  const badgeColor =
    cs?.overall === '强烈看多'
      ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/40'
      : cs?.overall === '看多'
      ? 'bg-blue-500/15 text-blue-700 dark:text-blue-300 border-blue-500/40'
      : 'bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/40';

  return (
    <div className="bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-3 flex flex-col justify-between">
      <div className="space-y-2.5">
        <div className="flex items-start justify-between gap-2">
          <div>
            <div className="flex items-center gap-2">
              <span className="text-sm font-bold font-mono text-slate-900 dark:text-slate-100">
                {rep.symbol || rep.id}
              </span>
              {rep.name_zh && (
                <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                  {rep.name_zh}
                </span>
              )}
              {rep.pinyin_initials && (
                <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-white dark:bg-slate-900 text-slate-500 dark:text-slate-400 border border-slate-200 dark:border-slate-800">
                  {rep.pinyin_initials}
                </span>
              )}
            </div>
            <p className="text-xs text-slate-600 dark:text-slate-300 font-medium mt-0.5">
              {rep.title}
            </p>
          </div>
          {cs && (
            <div className={`px-2.5 py-1 rounded-lg border text-xs font-bold shrink-0 ${badgeColor}`}>
              {cs.overall} · {cs.score}分
            </div>
          )}
        </div>

        {cs && (
          <div className="bg-white dark:bg-slate-900/90 border border-slate-200 dark:border-slate-800/80 rounded-lg p-2.5 space-y-1.5">
            <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400">
              <span className="flex items-center gap-1 font-semibold text-slate-700 dark:text-slate-300">
                <Layers className="w-3.5 h-3.5 text-blue-500" /> 四维策略共识投票
              </span>
              <span className="font-mono">
                多头 {cs.bull_votes} 票 / 中性 {cs.neutral_votes} 票 / 空头 {cs.bear_votes} 票
              </span>
            </div>
            <div className="grid grid-cols-2 gap-1.5 text-[11px]">
              <div className="bg-slate-50 dark:bg-slate-950 px-2 py-1 rounded border border-slate-200 dark:border-slate-800/80">
                <span className="text-slate-400">趋势: </span>
                <span className="text-slate-800 dark:text-slate-200">{cs.votes.trend_ma}</span>
              </div>
              <div className="bg-slate-50 dark:bg-slate-950 px-2 py-1 rounded border border-slate-200 dark:border-slate-800/80">
                <span className="text-slate-400">动量: </span>
                <span className="text-slate-800 dark:text-slate-200">{cs.votes.momentum_rsi}</span>
              </div>
              <div className="bg-slate-50 dark:bg-slate-950 px-2 py-1 rounded border border-slate-200 dark:border-slate-800/80">
                <span className="text-slate-400">量价: </span>
                <span className="text-slate-800 dark:text-slate-200">{cs.votes.volume_flow}</span>
              </div>
              <div className="bg-slate-50 dark:bg-slate-950 px-2 py-1 rounded border border-slate-200 dark:border-slate-800/80">
                <span className="text-slate-400">基本面: </span>
                <span className="text-slate-800 dark:text-slate-200">{cs.votes.fundamental}</span>
              </div>
            </div>
          </div>
        )}

        {sp && (
          <div className="grid grid-cols-5 gap-1.5 text-center font-mono text-xs tabular-nums">
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded p-2">
              <div className="text-[10px] text-slate-400">当前价 ({sp.currency})</div>
              <div className="font-bold text-slate-900 dark:text-slate-100 mt-0.5">
                {pfx}
                {sp.current_price.toFixed(2)}
              </div>
            </div>
            <div className="bg-emerald-500/10 border border-emerald-500/30 rounded p-2">
              <div className="text-[10px] text-emerald-600 dark:text-emerald-400">🎯 理想买点</div>
              <div className="font-bold text-emerald-700 dark:text-emerald-300 mt-0.5">
                {pfx}
                {sp.ideal_buy.toFixed(2)}
              </div>
            </div>
            <div className="bg-blue-500/10 border border-blue-500/30 rounded p-2">
              <div className="text-[10px] text-blue-600 dark:text-blue-400">🛡️ 次级买点</div>
              <div className="font-bold text-blue-700 dark:text-blue-300 mt-0.5">
                {pfx}
                {sp.secondary_buy.toFixed(2)}
              </div>
            </div>
            <div className="bg-rose-500/10 border border-rose-500/30 rounded p-2">
              <div className="text-[10px] text-rose-600 dark:text-rose-400">🚨 刚性止损</div>
              <div className="font-bold text-rose-700 dark:text-rose-300 mt-0.5">
                {pfx}
                {sp.stop_loss.toFixed(2)}
              </div>
            </div>
            <div className="bg-amber-500/10 border border-amber-500/30 rounded p-2">
              <div className="text-[10px] text-amber-600 dark:text-amber-400">💰 止盈目标</div>
              <div className="font-bold text-amber-700 dark:text-amber-300 mt-0.5">
                {pfx}
                {sp.take_profit.toFixed(2)}
              </div>
            </div>
          </div>
        )}

        <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
          {sp ? sp.position_advice : rep.summary}
        </p>
      </div>

      <div className="pt-2 border-t border-slate-200 dark:border-slate-800/80 flex flex-wrap items-center justify-between gap-2 text-[11px]">
        {pc ? (
          <div className="flex flex-wrap items-center gap-3 text-slate-500 dark:text-slate-400 font-mono">
            <span className="flex items-center gap-1">
              <Activity className="w-3.5 h-3.5 text-emerald-500" />
              {pc.account}: {pc.holdings_shares}股 ({pc.portfolio_weight_pct}%)
            </span>
            <span className="flex items-center gap-1 text-amber-600 dark:text-amber-300/90">
              <Calendar className="w-3.5 h-3.5" />
              除息: {pc.ex_dividend_date}
            </span>
          </div>
        ) : (
          <span className="text-slate-400">{rep.category}</span>
        )}

        <button
          type="button"
          disabled={busy}
          onClick={() => onInjectToImpact(rep)}
          className="px-2.5 py-1 rounded bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white font-semibold flex items-center gap-1"
        >
          <ShieldAlert className="w-3 h-3" /> 带入持仓推演
        </button>
      </div>
    </div>
  );
};

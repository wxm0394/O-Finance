import React, { useState, useEffect } from 'react';
import { Sparkles, RefreshCw, TrendingUp } from 'lucide-react';
import type { SavedGatewayProfile } from '../agent-center/AgentCenterPage';

const KEY_STORE = 'ofinance_gateway_profiles_v1';

export const MarketIntelligencePage: React.FC = () => {
  const [gw, setGw] = useState({ baseUrl: 'https://railways.astana.qzz.io/v1', modelId: 'auto', apiKey: '' });
  const [busy, setBusy] = useState(false);
  const [briefing, setBriefing] = useState('');
  const [impact, setImpact] = useState('');
  const [status, setStatus] = useState('就绪');

  useEffect(() => {
    try {
      const raw = localStorage.getItem(KEY_STORE);
      if (raw) {
        const arr: SavedGatewayProfile[] = JSON.parse(raw);
        const act = arr.find((x) => x.isActive) || arr[0];
        if (act) setGw({ baseUrl: act.baseUrl, modelId: act.modelId || 'auto', apiKey: act.apiKey });
      }
    } catch {}
  }, []);

  const run = async (act: 'briefing' | 'impact') => {
    setBusy(true);
    setStatus(act === 'briefing' ? '正在抓取实时资讯并生成今日简报...' : '正在读取 Beancount 账本并推演持仓影响...');
    try {
      const r = await fetch('/api/v1/horizon/live-llm-action', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: act, base_url: gw.baseUrl, api_key: gw.apiKey, model: gw.modelId, prompt_context: briefing })
      });
      const d = await r.json();
      if (d.ok && d.content) {
        if (act === 'briefing') setBriefing(d.content);
        else setImpact(d.content);
        setStatus('✓ 执行完成 (模型: ' + d.model_used + ')');
      } else setStatus('✗ 错误: ' + (d.error || '请先在 AI 助手中心保存网关配置'));
    } catch (e) { setStatus('✗ 异常: ' + String(e)); }
    finally { setBusy(false); }
  };

  return (
    <div className="space-y-5 max-w-5xl mx-auto p-4">
      <div className="bg-slate-900 border border-slate-800 rounded-xl p-5 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-base font-bold text-slate-100">每日科技/金融简报 & 持仓推演</h1>
          <p className="text-xs font-mono text-slate-400 mt-1">网关: {gw.baseUrl} | 模型: {gw.modelId} | 状态: <span className="text-emerald-400">{status}</span></p>
        </div>
        <div className="flex gap-2">
          <button type="button" disabled={busy} onClick={() => run('briefing')} className="px-4 py-2 rounded bg-blue-600 text-xs font-semibold text-white flex items-center gap-1.5"><RefreshCw className="w-3.5 h-3.5" /> 1. 立即刷今日简报</button>
          <button type="button" disabled={busy} onClick={() => run('impact')} className="px-4 py-2 rounded bg-emerald-600 text-xs font-semibold text-white flex items-center gap-1.5"><TrendingUp className="w-3.5 h-3.5" /> 2. 结合持仓推演影响</button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="bg-slate-900 border border-slate-800 rounded-xl p-5 space-y-2">
          <h2 className="text-sm font-bold text-slate-100 flex items-center gap-1.5 border-b border-slate-800 pb-2"><Sparkles className="w-4 h-4 text-blue-400" /> 今日科技与金融简报</h2>
          <div className="text-xs text-slate-200 whitespace-pre-wrap leading-relaxed min-h-[280px]">{briefing || '点击上方「1. 立即刷今日简报」实时拉取并生成。'}</div>
        </div>
        <div className="bg-slate-900 border border-slate-800 rounded-xl p-5 space-y-2">
          <h2 className="text-sm font-bold text-slate-100 flex items-center gap-1.5 border-b border-slate-800 pb-2"><TrendingUp className="w-4 h-4 text-emerald-400" /> Beancount 持仓影响推演</h2>
          <div className="text-xs text-slate-200 whitespace-pre-wrap leading-relaxed min-h-[280px]">{impact || '点击上方「2. 结合持仓推演影响」结合本地账本输出风控建议。'}</div>
        </div>
      </div>
    </div>
  );
};
export default MarketIntelligencePage;

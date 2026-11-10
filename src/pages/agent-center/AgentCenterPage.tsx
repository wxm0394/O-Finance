import React, { useState, useEffect } from 'react';

export interface SavedGatewayProfile {
  id: string;
  name: string;
  baseUrl: string;
  modelId: string;
  apiKey: string;
  isActive: boolean;
}

const KEY = 'ofinance_gateway_profiles_v1';

export const AgentCenterPage: React.FC = () => {
  const [list, setList] = useState<SavedGatewayProfile[]>([]);
  const [editId, setEditId] = useState<string | null>(null);
  const [name, setName] = useState('主力网关');
  const [baseUrl, setBaseUrl] = useState('https://railways.astana.qzz.io/v1');
  const [modelId, setModelId] = useState('');
  const [apiKey, setApiKey] = useState('');
  const [models, setModels] = useState<string[]>([]);
  const [msg, setMsg] = useState('');
  const [prompt, setPrompt] = useState('结合我当前 Beancount 账本持仓，分析集中度风险与对冲建议');
  const [out, setOut] = useState('');

  useEffect(() => {
    try {
      const arr: SavedGatewayProfile[] = JSON.parse(localStorage.getItem(KEY) || '[]');
      setList(arr);
      const act = arr.find((x) => x.isActive) || arr[0];
      if (act) { setName(act.name); setBaseUrl(act.baseUrl); setModelId(act.modelId); setApiKey(act.apiKey); }
    } catch {}
  }, []);

  const saveList = (next: SavedGatewayProfile[]) => {
    setList(next);
    localStorage.setItem(KEY, JSON.stringify(next));
  };

  const onSave = async () => {
    if (!baseUrl.trim()) { setMsg('请填 Base URL'); return; }
    const id = editId || 'gw-' + Date.now();
    const item: SavedGatewayProfile = { id, name: name || '网关', baseUrl: baseUrl.trim(), modelId: modelId.trim() || 'auto', apiKey: apiKey.trim(), isActive: true };
    const next = list.some((x) => x.id === id) ? list.map((x) => (x.id === id ? item : { ...x, isActive: false })) : [...list.map((x) => ({ ...x, isActive: false })), item];
    saveList(next); setEditId(null);
    await fetch('/api/v1/assistant/config', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ provider: 'openai_compatible', model_name: item.modelId, base_url: item.baseUrl, api_key: item.apiKey }) }).catch(() => {});
    setMsg('✓ 已保存并激活: ' + item.name + ' (' + item.modelId + ')');
  };

  const onCall = async (act: string) => {
    setMsg('正在请求网关...');
    try {
      const r = await fetch('/api/v1/horizon/live-llm-action', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: act, base_url: baseUrl.trim(), api_key: apiKey.trim(), model: modelId.trim() || 'auto', prompt_context: prompt }) });
      const d = await r.json();
      if (act === 'impact') setOut(d.ok ? '[模型: ' + d.model_used + ']\n\n' + d.content : '错误: ' + d.error);
      else if (d.ok) { if (d.models?.length) setModels(d.models); setMsg('✓ 网关连通正常'); }
      else setMsg('✗ ' + d.error);
    } catch (e) { setMsg('异常: ' + String(e)); }
  };

  return (
    <div className="space-y-4 max-w-4xl mx-auto p-4 text-xs text-slate-200">
      <div className="bg-slate-900 border border-slate-800 rounded-xl p-4 space-y-3">
        <div className="font-bold text-sm">1. API 网关与轮转模型管理（增 / 删 / 改 / 查 / 切换）</div>
        {list.map((p) => (
          <div key={p.id} className="flex items-center justify-between bg-slate-950 p-2 rounded border border-slate-800">
            <span>{p.isActive ? '🟢 ' : '⚪ '}{p.name} | {p.baseUrl} | <b>Model: {p.modelId}</b></span>
            <div className="flex gap-2">
              {!p.isActive && <button onClick={() => { saveList(list.map((x) => ({ ...x, isActive: x.id === p.id }))); setName(p.name); setBaseUrl(p.baseUrl); setModelId(p.modelId); setApiKey(p.apiKey); }} className="px-2 py-0.5 bg-emerald-600 rounded">激活</button>}
              <button onClick={() => { setEditId(p.id); setName(p.name); setBaseUrl(p.baseUrl); setModelId(p.modelId); setApiKey(p.apiKey); }} className="px-2 py-0.5 bg-slate-700 rounded">编辑</button>
              <button onClick={() => saveList(list.filter((x) => x.id !== p.id))} className="px-2 py-0.5 bg-rose-800 rounded">删除</button>
            </div>
          </div>
        ))}
        <div className="grid grid-cols-1 md:grid-cols-4 gap-2">
          <input value={name} onChange={(e) => setName(e.target.value)} placeholder="备注名" className="bg-slate-950 border border-slate-700 rounded p-2" />
          <input value={baseUrl} onChange={(e) => setBaseUrl(e.target.value)} placeholder="Base URL" className="bg-slate-950 border border-slate-700 rounded p-2 font-mono" />
          <input value={modelId} onChange={(e) => setModelId(e.target.value)} placeholder="你的轮转模型 ID" className="bg-slate-950 border border-slate-700 rounded p-2 font-mono text-amber-300" />
          <input type="password" value={apiKey} onChange={(e) => setApiKey(e.target.value)} placeholder="API Key (sk-...)" className="bg-slate-950 border border-slate-700 rounded p-2 font-mono" />
        </div>
        {models.length > 0 && <div className="flex flex-wrap gap-1">{models.map((m) => <button key={m} onClick={() => setModelId(m)} className="px-2 py-0.5 bg-slate-800 rounded font-mono text-blue-300">{m}</button>)}</div>}
        <div className="flex gap-2 items-center">
          <button onClick={() => onCall('probe')} className="px-3 py-1.5 bg-slate-800 rounded">测试连通</button>
          <button onClick={() => onCall('models')} className="px-3 py-1.5 bg-slate-800 text-blue-300 rounded">拉取模型列表</button>
          <button onClick={onSave} className="px-4 py-1.5 bg-blue-600 font-bold rounded">保存并激活</button>
          <span className="text-emerald-400">{msg}</span>
        </div>
      </div>

      <div className="bg-slate-900 border border-slate-800 rounded-xl p-4 space-y-3">
        <div className="font-bold text-sm">2. AI 投研与账本推演执行台</div>
        <div className="flex gap-2">
          <input value={prompt} onChange={(e) => setPrompt(e.target.value)} className="flex-1 bg-slate-950 border border-slate-700 rounded p-2" />
          <button onClick={() => onCall('impact')} className="px-4 py-2 bg-emerald-600 font-bold rounded">立即执行</button>
        </div>
        {out && <div className="bg-slate-950 border border-slate-800 rounded p-3 whitespace-pre-wrap leading-relaxed">{out}</div>}
      </div>
    </div>
  );
};
export default AgentCenterPage;

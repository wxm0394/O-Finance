import React from 'react';
import { Cpu, RefreshCw } from 'lucide-react';
import type { SavedGatewayProfile } from '../../../hooks/useGatewayProfiles';
import type { HarnessModelHealth } from '../types';
import { HelixHarnessTelemetryBar } from './HelixHarnessTelemetryBar';

interface GatewayProfileManagerProps {
  profiles: SavedGatewayProfile[];
  name: string;
  setName: (v: string) => void;
  baseUrl: string;
  setBaseUrl: (v: string) => void;
  modelId: string;
  setModelId: React.Dispatch<React.SetStateAction<string>>;
  apiKey: string;
  setApiKey: (v: string) => void;
  models: string[];
  msg: string;
  harnessModels: HarnessModelHealth[];
  onRefreshHealth: (spec?: string) => void;
  onActivateProfile: (p: SavedGatewayProfile) => void;
  onEditProfile: (p: SavedGatewayProfile) => void;
  onDeleteProfile: (id: string) => void;
  onGatewayAction: (act: 'probe' | 'models') => void;
  onSave: () => void;
}

export const GatewayProfileManager: React.FC<GatewayProfileManagerProps> = ({
  profiles,
  name,
  setName,
  baseUrl,
  setBaseUrl,
  modelId,
  setModelId,
  apiKey,
  setApiKey,
  models,
  msg,
  harnessModels,
  onRefreshHealth,
  onActivateProfile,
  onEditProfile,
  onDeleteProfile,
  onGatewayAction,
  onSave,
}) => (
  <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-3">
    <div className="flex flex-wrap items-center justify-between gap-2">
      <div className="font-bold text-sm flex items-center gap-2 text-slate-900 dark:text-white">
        <Cpu className="w-4 h-4 text-blue-500" />
        1. API 网关与轮转模型管理（支持逗号分隔多模型 MAB 自适应轮转）
      </div>
      <button
        type="button"
        onClick={() => onRefreshHealth(modelId)}
        className="px-2.5 py-1 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded text-[11px] flex items-center gap-1 text-slate-700 dark:text-slate-300"
      >
        <RefreshCw className="w-3 h-3" /> 刷新熔断器状态
      </button>
    </div>

    {profiles.map((p) => (
      <div
        key={p.id}
        className="flex items-center justify-between bg-slate-50 dark:bg-slate-950 p-2.5 rounded border border-slate-200 dark:border-slate-800"
      >
        <span>
          {p.isActive ? '🟢 ' : '⚪ '}
          <b>{p.name}</b> |{' '}
          <span className="font-mono text-slate-500 dark:text-slate-400">{p.baseUrl}</span> |{' '}
          <b className="text-amber-600 dark:text-amber-300 font-mono">Model: {p.modelId}</b>
        </span>
        <div className="flex gap-2">
          {!p.isActive && (
            <button
              type="button"
              onClick={() => onActivateProfile(p)}
              className="px-2 py-0.5 bg-emerald-600 text-white rounded"
            >
              激活
            </button>
          )}
          <button
            type="button"
            onClick={() => onEditProfile(p)}
            className="px-2 py-0.5 bg-slate-200 dark:bg-slate-700 rounded"
          >
            编辑
          </button>
          <button
            type="button"
            onClick={() => onDeleteProfile(p.id)}
            className="px-2 py-0.5 bg-rose-600 dark:bg-rose-800 text-white rounded"
          >
            删除
          </button>
        </div>
      </div>
    ))}

    <div className="grid grid-cols-1 md:grid-cols-4 gap-2">
      <input
        value={name}
        onChange={(e) => setName(e.target.value)}
        placeholder="备注名"
        className="bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded p-2"
      />
      <input
        value={baseUrl}
        onChange={(e) => setBaseUrl(e.target.value)}
        placeholder="Base URL"
        className="bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded p-2 font-mono"
      />
      <input
        value={modelId}
        onChange={(e) => setModelId(e.target.value)}
        placeholder="轮转模型 ID (可逗号分隔多个)"
        className="bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded p-2 font-mono text-amber-600 dark:text-amber-300"
      />
      <input
        type="password"
        value={apiKey}
        onChange={(e) => setApiKey(e.target.value)}
        placeholder="API Key (sk-...)"
        className="bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded p-2 font-mono"
      />
    </div>

    {models.length > 0 && (
      <div className="flex flex-wrap gap-1">
        {models.map((m) => (
          <button
            key={m}
            type="button"
            onClick={() =>
              setModelId((prev) =>
                prev && prev !== 'auto' && !prev.split(',').includes(m) ? `${prev},${m}` : m
              )
            }
            className="px-2 py-0.5 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded font-mono text-blue-600 dark:text-blue-300"
          >
            + {m}
          </button>
        ))}
      </div>
    )}

    <div className="flex flex-wrap gap-2 items-center">
      <button
        type="button"
        onClick={() => onGatewayAction('probe')}
        className="px-3 py-1.5 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded"
      >
        测试连通
      </button>
      <button
        type="button"
        onClick={() => onGatewayAction('models')}
        className="px-3 py-1.5 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-blue-600 dark:text-blue-300 rounded"
      >
        拉取模型列表
      </button>
      <button
        type="button"
        onClick={onSave}
        className="px-4 py-1.5 bg-blue-600 hover:bg-blue-500 text-white font-bold rounded"
      >
        保存并激活
      </button>
      <span className="text-emerald-600 dark:text-emerald-400">{msg}</span>
    </div>

    <HelixHarnessTelemetryBar harnessModels={harnessModels} />
  </div>
);

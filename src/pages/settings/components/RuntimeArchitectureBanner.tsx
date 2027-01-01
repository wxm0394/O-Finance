import React from 'react';
import { Info } from 'lucide-react';
import { useI18n } from '../../../i18n';
import { ApiClient } from '../../../services/api/client';

export const RuntimeArchitectureBanner: React.FC = () => {
  const { locale } = useI18n();

  return (
    <div
      className={`p-4 rounded border text-xs ${
        ApiClient.isDemoMode
          ? 'bg-amber-500/10 border-amber-500/30 text-amber-900 dark:text-amber-200'
          : 'bg-emerald-500/10 border-emerald-500/30 text-emerald-900 dark:text-emerald-200'
      }`}
    >
      <div className="flex items-start gap-3">
        <Info className="w-4 h-4 shrink-0 mt-0.5" />
        <div className="space-y-1">
          <div className="flex items-center gap-2 font-bold font-mono">
            <span>
              {locale === 'zh' ? '当前运行时:' : 'ACTIVE RUNTIME:'}{' '}
              {ApiClient.isDemoMode
                ? locale === 'zh'
                  ? '演示适配器 (内存纯前端仿真)'
                  : 'DEMO ADAPTER (IN-MEMORY SIMULATION)'
                : locale === 'zh'
                ? '本地 FASTAPI (已连接)'
                : 'LOCAL FASTAPI (CONNECTED)'}
            </span>
            <span className="text-[10px] px-1.5 py-0.2 rounded bg-amber-500/20 border border-amber-500/40">
              {ApiClient.isDemoMode
                ? locale === 'zh'
                  ? '无真实外部网络请求'
                  : 'NO NETWORK REQUESTS'
                : locale === 'zh'
                ? '实时 REST 通信'
                : 'LIVE REST CALLS'}
            </span>
          </div>
          <p className="text-[11px] leading-relaxed">
            {ApiClient.isDemoMode ? (
              locale === 'zh' ? (
                <>
                  工作站当前处于<strong>演示模式</strong> (
                  <code className="font-mono">VITE_DEMO_MODE !== 'false'</code>
                  )。所有财务数据查询与 AI 助手任务均在确定性纯前端内存 Demo Adapter 中运行，消耗 0
                  真实 Token。如需切换至本地 FastAPI 后端，请在环境变量中设置{' '}
                  <code className="font-mono">VITE_DEMO_MODE=false</code> 与{' '}
                  <code className="font-mono">VITE_API_BASE_URL=http://127.0.0.1:8000</code>。
                </>
              ) : (
                <>
                  The workstation is running in <strong>Demo Mode</strong> (
                  <code className="font-mono">VITE_DEMO_MODE !== 'false'</code>
                  ). All assistant executions and financial queries run against the in-memory
                  deterministic Demo Adapter with 0 real tokens billed. To switch to your local
                  FastAPI backend, set <code className="font-mono">VITE_DEMO_MODE=false</code> and{' '}
                  <code className="font-mono">VITE_API_BASE_URL=http://127.0.0.1:8000</code> in your
                  environment.
                </>
              )
            ) : locale === 'zh' ? (
              <>
                已连接至本地 Python FastAPI 后端 (
                <code className="font-mono">{ApiClient.baseUrl}</code>
                )。所有记账流水与 AI 助手任务均通过本地 HTTP 守护进程调度执行。
              </>
            ) : (
              <>
                Connected to local Python FastAPI backend at{' '}
                <code className="font-mono">{ApiClient.baseUrl}</code>. All financial and assistant
                tasks are dispatched over HTTP to your local workstation daemon.
              </>
            )}
          </p>
        </div>
      </div>
    </div>
  );
};

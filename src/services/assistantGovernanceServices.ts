import { ApiClient } from './api/client';
import {
  OFINANCE_ASSISTANT_STATUS,
  INITIAL_UNIFIED_MODEL_CONFIG,
  TASK_MODE_PROFILES,
  INITIAL_TOOL_PERMISSIONS,
  INITIAL_ASSISTANT_TASK_LOGS,
} from '../mocks/assistant';
import { INITIAL_APPROVAL_TASKS, INITIAL_AUDIT_LOGS } from '../mocks/audit';
import {
  AssistantDemoSnapshotContext,
  AssistantRunRequestPayload,
  AssistantRunResponsePayload,
  executeDeterministicDemoAssistantRun,
} from './assistantDemoAdapter';

export const AssistantService = {
  getStatus: () =>
    ApiClient.request('/api/v1/assistant/status', () => ({
      ...OFINANCE_ASSISTANT_STATUS,
      supportedTaskModes: TASK_MODE_PROFILES.map((p) => p.mode),
    })),
  getConfig: () => ApiClient.request('/api/v1/assistant/config', () => INITIAL_UNIFIED_MODEL_CONFIG),
  updateConfig: (payload: {
    provider?: string;
    base_url?: string;
    model_name?: string;
    api_key?: string;
    custom_model_order?: string[];
    model_rotation_enabled?: boolean;
  }) =>
    ApiClient.request(
      '/api/v1/assistant/config',
      () => ({
        ...INITIAL_UNIFIED_MODEL_CONFIG,
        provider: payload.provider || INITIAL_UNIFIED_MODEL_CONFIG.provider,
        base_url: payload.base_url || INITIAL_UNIFIED_MODEL_CONFIG.base_url,
        model: payload.model_name || INITIAL_UNIFIED_MODEL_CONFIG.model,
        custom_model_order: payload.custom_model_order ?? INITIAL_UNIFIED_MODEL_CONFIG.custom_model_order,
        model_rotation_enabled:
          payload.model_rotation_enabled ?? INITIAL_UNIFIED_MODEL_CONFIG.model_rotation_enabled,
      }),
      {
        method: 'POST',
        body: JSON.stringify(payload),
      }
    ),
  probeConnection: (payload: {
    provider?: string;
    base_url?: string;
    model_name?: string;
    api_key?: string;
    custom_model_order?: string[];
    model_rotation_enabled?: boolean;
  }) =>
    ApiClient.request(
      '/api/v1/assistant/probe',
      () => ({
        reachable: true,
        latency_ms: 124.5,
        provider: payload.provider || 'openai_compatible',
        base_url: payload.base_url || 'https://api.openai.com/v1',
        model: payload.model_name || 'gpt-4o',
        message: 'Demo Fallback: Endpoint responsive (Simulated probe)',
      }),
      {
        method: 'POST',
        body: JSON.stringify(payload),
      }
    ),
  runTask: (payload: AssistantRunRequestPayload, demoContext: AssistantDemoSnapshotContext) =>
    ApiClient.request<AssistantRunResponsePayload>(
      '/api/v1/assistant/run',
      () => executeDeterministicDemoAssistantRun(payload, demoContext),
      {
        method: 'POST',
        body: JSON.stringify(payload),
      }
    ),
  getTasks: () => ApiClient.request('/api/v1/assistant/tasks', () => INITIAL_ASSISTANT_TASK_LOGS),
  getTaskById: (taskId: string) =>
    ApiClient.request(
      `/api/v1/assistant/tasks/${taskId}`,
      () => INITIAL_ASSISTANT_TASK_LOGS.find((t) => t.id === taskId) || INITIAL_ASSISTANT_TASK_LOGS[0]
    ),
  getTools: () => ApiClient.request('/api/v1/assistant/tools', () => INITIAL_TOOL_PERMISSIONS),
  getUsage: () =>
    ApiClient.request('/api/v1/assistant/usage', () => ({
      assistant: 'OFinanceAssistant' as const,
      executionOrigin: 'DEMO_ADAPTER' as const,
      realTokensUsedToday: OFINANCE_ASSISTANT_STATUS.realTokensUsedToday,
      realBudgetUsedTodayUSD: OFINANCE_ASSISTANT_STATUS.realBudgetUsedTodayUSD,
      simulatedTasksExecutedToday: OFINANCE_ASSISTANT_STATUS.simulatedTasksExecutedToday,
      dailyBudgetUSD: INITIAL_UNIFIED_MODEL_CONFIG.daily_budget_usd,
      perTaskBudgetUSD: INITIAL_UNIFIED_MODEL_CONFIG.per_task_budget_usd,
    })),
};

export const ApprovalService = {
  getTasks: () => ApiClient.request('/api/v1/approvals', () => INITIAL_APPROVAL_TASKS),
  approveTask: (taskId: string, payload?: Record<string, any>) =>
    ApiClient.request(
      `/api/v1/approvals/${taskId}/approve`,
      () => ({
        success: true,
        task_id: taskId,
        status: 'Approved',
      }),
      {
        method: 'POST',
        body: JSON.stringify(payload || {}),
      }
    ),
  rejectTask: (taskId: string, payload?: Record<string, any>) =>
    ApiClient.request(
      `/api/v1/approvals/${taskId}/reject`,
      () => ({
        success: true,
        task_id: taskId,
        status: 'Rejected',
      }),
      {
        method: 'POST',
        body: JSON.stringify(payload || {}),
      }
    ),
};

export const AuditService = {
  getLogs: () => ApiClient.request('/api/v1/audit/logs', () => INITIAL_AUDIT_LOGS),
};

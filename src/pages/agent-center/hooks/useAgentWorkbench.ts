import { useState, useEffect, useCallback } from 'react';
import {
  useGatewayProfiles,
  getGatewayAuthHeaders,
  type SavedGatewayProfile,
} from '../../../hooks/useGatewayProfiles';
import { TASK_MODES, type HarnessModelHealth, type TaskModeId, type ToolStepItem } from '../types';

export function useAgentWorkbench() {
  const {
    profiles,
    effectiveGateway,
    upsertAndActivate,
    activateProfile,
    deleteProfile,
  } = useGatewayProfiles();

  const [editId, setEditId] = useState<string | null>(null);
  const [name, setName] = useState(effectiveGateway.name);
  const [baseUrl, setBaseUrl] = useState(effectiveGateway.baseUrl);
  const [modelId, setModelId] = useState(effectiveGateway.modelId);
  const [apiKey, setApiKey] = useState(effectiveGateway.apiKey);
  const [models, setModels] = useState<string[]>([]);
  const [msg, setMsg] = useState('');

  const [activeMode, setActiveMode] = useState<TaskModeId>('portfolio_analysis');
  const [prompt, setPrompt] = useState(TASK_MODES[0].defaultPrompt);
  const [toolSteps, setToolSteps] = useState<ToolStepItem[]>([]);
  const [approvalRequired, setApprovalRequired] = useState(false);
  const [runtimeSummary, setRuntimeSummary] = useState('');
  const [out, setOut] = useState('');
  const [busy, setBusy] = useState(false);
  const [harnessModels, setHarnessModels] = useState<HarnessModelHealth[]>([]);

  const refreshHarnessHealth = useCallback(
    async (spec?: string) => {
      try {
        const targetSpec = spec ?? modelId ?? 'auto';
        const r = await fetch(
          `/api/v1/horizon/harness-health?models=${encodeURIComponent(targetSpec)}`,
          { headers: getGatewayAuthHeaders() }
        );
        if (r.ok) {
          const d = await r.json();
          if (Array.isArray(d.models)) setHarnessModels(d.models);
        }
      } catch {
        // ignore offline telemetry fetch error
      }
    },
    [modelId]
  );

  useEffect(() => {
    refreshHarnessHealth(effectiveGateway.modelId);
  }, [effectiveGateway.modelId, refreshHarnessHealth]);

  const fillFormFromProfile = useCallback((p: SavedGatewayProfile) => {
    setName(p.name);
    setBaseUrl(p.baseUrl);
    setModelId(p.modelId);
    setApiKey(p.apiKey);
  }, []);

  const onActivateProfile = useCallback(
    (p: SavedGatewayProfile) => {
      activateProfile(p.id);
      fillFormFromProfile(p);
      refreshHarnessHealth(p.modelId);
    },
    [activateProfile, fillFormFromProfile, refreshHarnessHealth]
  );

  const onEditProfile = useCallback(
    (p: SavedGatewayProfile) => {
      setEditId(p.id);
      fillFormFromProfile(p);
    },
    [fillFormFromProfile]
  );

  const onSave = useCallback(async () => {
    if (!baseUrl.trim()) {
      setMsg('请填 Base URL');
      return;
    }
    const item = upsertAndActivate({ id: editId, name, baseUrl, modelId, apiKey });
    setEditId(null);
    await fetch('/api/v1/assistant/config', {
      method: 'POST',
      headers: getGatewayAuthHeaders(true),
      body: JSON.stringify({
        provider: 'openai_compatible',
        model_name: item.modelId,
        base_url: item.baseUrl,
        api_key: item.apiKey,
      }),
    }).catch(() => {});
    refreshHarnessHealth(item.modelId);
    setMsg(`✓ 已保存并激活: ${item.name} (${item.modelId})`);
  }, [editId, name, baseUrl, modelId, apiKey, upsertAndActivate, refreshHarnessHealth]);

  const onGatewayAction = useCallback(
    async (act: 'probe' | 'models') => {
      setMsg('正在请求网关...');
      try {
        const r = await fetch('/api/v1/horizon/live-llm-action', {
          method: 'POST',
          headers: getGatewayAuthHeaders(true),
          body: JSON.stringify({
            action: act,
            base_url: baseUrl.trim(),
            api_key: apiKey.trim(),
            model: modelId.trim() || 'auto',
          }),
        });
        const d = await r.json();
        if (d.harness_health?.models) setHarnessModels(d.harness_health.models);
        if (d.ok) {
          if (d.models?.length) setModels(d.models);
          setMsg('✓ 网关连通正常');
        } else {
          setMsg('✗ ' + (d.error || d.detail || '请求失败'));
        }
      } catch (e) {
        setMsg('异常: ' + String(e));
      }
    },
    [baseUrl, apiKey, modelId]
  );

  const onSelectMode = useCallback((modeId: TaskModeId) => {
    setActiveMode(modeId);
    const meta = TASK_MODES.find((m) => m.id === modeId);
    if (meta) setPrompt(meta.defaultPrompt);
  }, []);

  const onRunTask = useCallback(async () => {
    setBusy(true);
    setMsg(`正在执行 [${activeMode}] 确定性账本工具链与 LLM 推演...`);
    try {
      let toolContextText = '';
      let latestSummary = '';
      try {
        const runResp = await fetch('/api/v1/assistant/run', {
          method: 'POST',
          headers: getGatewayAuthHeaders(true),
          body: JSON.stringify({
            task_mode: activeMode,
            prompt,
            base_currency: 'USD',
            confidence_threshold: 0.85,
          }),
        });
        if (runResp.ok) {
          const runData = await runResp.json();
          const steps: ToolStepItem[] = Array.isArray(runData.tool_steps) ? runData.tool_steps : [];
          setToolSteps(steps);
          setApprovalRequired(Boolean(runData.requires_human_approval));
          latestSummary = runData.message || '';
          setRuntimeSummary(latestSummary);
          toolContextText = steps
            .map((s) => `[Step ${s.step_number} ${s.tool_name} (${s.duration_ms}ms)]: ${s.finding}`)
            .join('\n');
        }
      } catch {
        // continue to live LLM action even if local DB session is unavailable
      }

      const enrichedPrompt = [
        `【任务模式】: ${activeMode}`,
        `【用户指令】: ${prompt}`,
        toolContextText ? `【Beancount 确定性工具执行结果】:\n${toolContextText}` : '',
      ]
        .filter(Boolean)
        .join('\n\n');

      const r = await fetch('/api/v1/horizon/live-llm-action', {
        method: 'POST',
        headers: getGatewayAuthHeaders(true),
        body: JSON.stringify({
          action: 'impact',
          base_url: baseUrl.trim(),
          api_key: apiKey.trim(),
          model: modelId.trim() || 'auto',
          prompt_context: enrichedPrompt,
        }),
      });
      const d = await r.json();
      if (d.harness_health?.models) setHarnessModels(d.harness_health.models);
      if (d.ok) {
        setOut(d.content);
        setMsg(`✓ [${activeMode}] 执行完成 (模型: ${d.model_used})`);
      } else {
        const summaryText = latestSummary || runtimeSummary;
        const errText = d.error || d.detail || '未知错误';
        setOut(
          summaryText
            ? `【确定性账本工具链已完成，网关 LLM 未就绪 (${errText})】\n\n${summaryText}`
            : '错误: ' + errText
        );
        setMsg('✗ ' + errText);
      }
    } catch (e) {
      setMsg('异常: ' + String(e));
    } finally {
      setBusy(false);
    }
  }, [activeMode, prompt, baseUrl, apiKey, modelId, runtimeSummary]);

  return {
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
    activeMode,
    prompt,
    setPrompt,
    toolSteps,
    approvalRequired,
    out,
    busy,
    refreshHarnessHealth,
    onActivateProfile,
    onEditProfile,
    onDeleteProfile: deleteProfile,
    onSave,
    onGatewayAction,
    onSelectMode,
    onRunTask,
  };
}

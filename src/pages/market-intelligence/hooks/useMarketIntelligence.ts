import { useState, useEffect, useCallback } from 'react';
import {
  useGatewayProfiles,
  getGatewayAuthHeaders,
} from '../../../hooks/useGatewayProfiles';
import { buildSniperImpactSnippet, type DailyAnalysisReport } from '../types';

export function useMarketIntelligence() {
  const { effectiveGateway } = useGatewayProfiles();

  const [busy, setBusy] = useState(false);
  const [briefing, setBriefing] = useState('');
  const [impact, setImpact] = useState('');
  const [ledgerSlice, setLedgerSlice] = useState('');
  const [status, setStatus] = useState('就绪');

  const [reports, setReports] = useState<DailyAnalysisReport[]>([]);
  const [connectorState, setConnectorState] = useState<string>('probing');
  const [searchQuery, setSearchQuery] = useState('');
  const [loadingReports, setLoadingReports] = useState(false);

  const loadSniperReports = useCallback(async (q: string = '') => {
    setLoadingReports(true);
    try {
      const url = q.trim()
        ? `/api/v1/market-intelligence/reports?query=${encodeURIComponent(q.trim())}`
        : '/api/v1/market-intelligence/reports';
      const resp = await fetch(url, { headers: getGatewayAuthHeaders() });
      if (resp.ok) {
        const data = await resp.json();
        setReports(Array.isArray(data.reports) ? data.reports : []);
        setConnectorState(data.status || 'not_connected');
      }
    } catch {
      // keep existing reports on transient error
    } finally {
      setLoadingReports(false);
    }
  }, []);

  useEffect(() => {
    loadSniperReports('');
  }, [loadSniperReports]);

  const onSearchChange = useCallback(
    (q: string) => {
      setSearchQuery(q);
      loadSniperReports(q);
    },
    [loadSniperReports]
  );

  const runHorizonAction = useCallback(
    async (act: 'briefing' | 'impact', extraContext?: string) => {
      setBusy(true);
      setStatus(
        act === 'briefing'
          ? '正在抓取实时资讯并生成今日简报...'
          : '正在读取 Beancount 账本切片并推演持仓影响...'
      );
      try {
        const combinedContext = [briefing, extraContext].filter(Boolean).join('\n\n');
        const r = await fetch('/api/v1/horizon/live-llm-action', {
          method: 'POST',
          headers: getGatewayAuthHeaders(true),
          body: JSON.stringify({
            action: act,
            base_url: effectiveGateway.baseUrl,
            api_key: effectiveGateway.apiKey,
            model: effectiveGateway.modelId,
            prompt_context: combinedContext,
          }),
        });
        const d = await r.json();
        if (d.ledger_summary) setLedgerSlice(d.ledger_summary);
        if (d.ok && d.content) {
          if (act === 'briefing') setBriefing(d.content);
          else setImpact(d.content);
          setStatus('✓ 执行完成 (模型: ' + d.model_used + ')');
        } else {
          setStatus('✗ 错误: ' + (d.error || d.detail || '请先在 AI 助手中心保存网关配置'));
        }
      } catch (e) {
        setStatus('✗ 异常: ' + String(e));
      } finally {
        setBusy(false);
      }
    },
    [briefing, effectiveGateway]
  );

  const injectSniperCardToImpact = useCallback(
    (rep: DailyAnalysisReport) => {
      runHorizonAction('impact', buildSniperImpactSnippet(rep));
    },
    [runHorizonAction]
  );

  return {
    gw: effectiveGateway,
    busy,
    briefing,
    impact,
    ledgerSlice,
    status,
    reports,
    connectorState,
    searchQuery,
    loadingReports,
    onSearchChange,
    runHorizonAction,
    injectSniperCardToImpact,
  };
}

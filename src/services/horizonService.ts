import { ApiClient } from './api/client';

export interface HorizonStatus {
  installed: boolean;
  running: boolean;
  last_run_at: string | null;
  config: {
    provider: string;
    model: string;
    base_url: string;
    api_key_masked: string;
    http_proxy: string;
    languages: string[];
    sources: Record<string, any>;
  };
  console_logs: string[];
}

export interface HorizonBriefingItem {
  title: string;
  score: number;
  category: 'tech' | 'finance';
  why_it_matters: string;
  takeaways: string[];
  url: string;
}

export interface HorizonBriefing {
  date: string;
  title: string;
  content_zh: string;
  content_en: string;
  items: HorizonBriefingItem[];
}

const INITIAL_HORIZON_STATUS: HorizonStatus = {
  installed: true,
  running: false,
  last_run_at: '2026-11-08T10:00:00Z',
  config: {
    provider: 'openai',
    model: 'deepseek-ai/DeepSeek-V3',
    base_url: 'https://api.siliconflow.cn/v1',
    api_key_masked: 'sk-...9988',
    http_proxy: 'http://127.0.0.1:7897',
    languages: ['zh', 'en'],
    sources: {
      hackernews: { enabled: true, min_score: 150 },
      reddit: { enabled: true, subreddits: ['LocalLLaMA', 'algotrading'] },
      github: { enabled: true },
      rss: { enabled: true },
    },
  },
  console_logs: [
    '>>> Horizon Engine Initialized successfully at /agent_data/Projects/Horizon',
    '>>> Loaded config.json and .env successfully (Proxy: 127.0.0.1:7897)',
    '>>> Ready to execute Fetch -> Score -> Enrich -> Summarize pipeline.',
  ],
};

const INITIAL_HORIZON_BRIEFINGS: HorizonBriefing[] = [
  {
    date: '2026-11-08',
    title: 'Horizon Daily Tech & Finance Briefing (2026-11-08)',
    content_zh:
      '# Horizon 科技与金融每日内参\n\n## 今日核心摘要\n- **AI Agent & LLM**: DeepSeek-V3 展现出色的 MoE 推理架构，开源社区活跃度飙升。\n- **宏观与美股**: NVDA 财报前瞻显示 GPU 算力需求依旧强劲，标普 500 与科技股板块领涨。',
    content_en:
      '# Horizon Daily Tech & Finance Briefing\n\n## Key Takeaways\n- **AI Agent & LLM**: DeepSeek-V3 demonstrates exceptional MoE reasoning architecture with surging open-source activity.\n- **Macro & US Equities**: NVDA earnings preview highlights robust GPU compute demand, leading S&P 500 and tech sectors higher.',
    items: [
      {
        title: 'DeepSeek-V3 Open-Source MoE Architecture Release',
        score: 192,
        category: 'tech',
        why_it_matters: 'Redefines cost-efficient training and inference benchmarks for open-weights LLMs.',
        takeaways: [
          '671B total parameters with 37B active per token',
          'Superior coding and math reasoning benchmarks',
        ],
        url: 'https://github.com/deepseek-ai/DeepSeek-V3',
      },
      {
        title: 'NVIDIA GPU Enterprise Demand & Q3 Earnings Preview',
        score: 178,
        category: 'finance',
        why_it_matters: 'Primary barometer for global AI infrastructure capital expenditure cycle.',
        takeaways: [
          'Blackwell architecture volume shipments ramping up',
          'Enterprise cloud providers maintaining high CapEx guidance',
        ],
        url: 'https://finance.yahoo.com/quote/NVDA',
      },
    ],
  },
];

export const HorizonService = {
  getStatus: () => ApiClient.request<HorizonStatus>('/api/v1/horizon/status', () => INITIAL_HORIZON_STATUS),
  saveConfig: (payload: {
    inherit_ofinance_llm: boolean;
    api_key?: string;
    base_url?: string;
    model?: string;
    http_proxy?: string;
    languages?: string[];
    sources?: Record<string, boolean>;
  }) =>
    ApiClient.request<HorizonStatus>(
      '/api/v1/horizon/config',
      () => ({
        ...INITIAL_HORIZON_STATUS,
        config: {
          ...INITIAL_HORIZON_STATUS.config,
          model: payload.model || INITIAL_HORIZON_STATUS.config.model,
          base_url: payload.base_url || INITIAL_HORIZON_STATUS.config.base_url,
          http_proxy: payload.http_proxy || INITIAL_HORIZON_STATUS.config.http_proxy,
          languages: payload.languages || INITIAL_HORIZON_STATUS.config.languages,
        },
        console_logs: [
          ...INITIAL_HORIZON_STATUS.console_logs,
          `[${new Date().toLocaleTimeString()}] Config successfully saved to .env and data/config.json (0600 permissions locked).`,
        ],
      }),
      {
        method: 'POST',
        body: JSON.stringify(payload),
      }
    ),
  runPipeline: (payload?: { mode?: 'live' | 'fast_digest' }) =>
    ApiClient.request<{
      status: HorizonStatus;
      console_logs: string[];
      latest_briefing: HorizonBriefing | null;
      message: string;
    }>(
      '/api/v1/horizon/run',
      () => {
        const timestamp = new Date().toLocaleTimeString();
        const newLogs = [
          ...INITIAL_HORIZON_STATUS.console_logs,
          `[${timestamp}] >>> Starting Horizon Pipeline (${payload?.mode || 'live'} mode)...`,
          `[${timestamp}] Fetching from HackerNews (min_score=150), Reddit r/LocalLLaMA, GitHub Trending...`,
          `[${timestamp}] Scoring items against profile thresholds...`,
          `[${timestamp}] Enriching and generating bilingual summaries...`,
          `[${timestamp}] >>> Pipeline completed successfully. Briefing generated.`,
        ];
        return {
          status: {
            ...INITIAL_HORIZON_STATUS,
            running: false,
            last_run_at: new Date().toISOString(),
            console_logs: newLogs,
          },
          console_logs: newLogs,
          latest_briefing: INITIAL_HORIZON_BRIEFINGS[0],
          message: 'Horizon pipeline completed successfully in Demo Mode.',
        };
      },
      {
        method: 'POST',
        body: JSON.stringify(payload || { mode: 'live' }),
      }
    ),
  getBriefings: () => ApiClient.request<HorizonBriefing[]>('/api/v1/horizon/briefings', () => INITIAL_HORIZON_BRIEFINGS),
};

export interface ConsensusVotes {
  trend_ma: string;
  momentum_rsi: string;
  volume_flow: string;
  fundamental: string;
}

export interface ConsensusStrip {
  overall: string;
  score: number;
  bull_votes: number;
  neutral_votes: number;
  bear_votes: number;
  votes: ConsensusVotes;
}

export interface SniperPoints {
  currency: string;
  current_price: number;
  ideal_buy: number;
  secondary_buy: number;
  stop_loss: number;
  take_profit: number;
  position_advice: string;
}

export interface PortfolioContext {
  account: string;
  holdings_shares: number;
  portfolio_weight_pct: number;
  ex_dividend_date: string;
}

export interface DailyAnalysisReport {
  id: string;
  date: string;
  symbol?: string;
  name_zh?: string;
  pinyin_initials?: string;
  search_tokens?: string[];
  title: string;
  category: string;
  summary: string;
  sentiment: string;
  consensus_strip?: ConsensusStrip;
  sniper_points?: SniperPoints;
  portfolio_context?: PortfolioContext;
}

export const QUICK_FILTER_TAGS = [
  { label: '全部持仓标的', q: '' },
  { label: 'NVDA 英伟达 (ywd)', q: 'ywd' },
  { label: 'VOO 标普500', q: 'VOO' },
  { label: '600036.SH 招商银行 (zsyh)', q: 'zsyh' },
  { label: 'MSFT 微软 (wr)', q: 'wr' },
  { label: 'ASML 阿斯麦 (asm)', q: 'asm' },
  { label: 'AAPL 苹果 (pg)', q: 'pg' },
] as const;

export function currencyPrefix(curr?: string): string {
  if (curr === 'CNY') return '¥';
  if (curr === 'EUR') return '€';
  if (curr === 'GBP') return '£';
  return '$';
}

export function buildSniperImpactSnippet(rep: DailyAnalysisReport): string {
  const sp = rep.sniper_points;
  const cs = rep.consensus_strip;
  const pc = rep.portfolio_context;
  const pfx = currencyPrefix(sp?.currency);

  return [
    `【标的狙击卡片: ${rep.symbol || rep.id} ${rep.name_zh || ''}】`,
    cs
      ? `多策略共识: ${cs.overall} (得分 ${cs.score}/100) | 趋势:${cs.votes.trend_ma} | 动量:${cs.votes.momentum_rsi} | 量价:${cs.votes.volume_flow} | 基本面:${cs.votes.fundamental}`
      : '',
    sp
      ? `狙击点位 (${sp.currency}): 现价 ${pfx}${sp.current_price} | 理想买点 ${pfx}${sp.ideal_buy} | 次级买点 ${pfx}${sp.secondary_buy} | 刚性止损 ${pfx}${sp.stop_loss} | 止盈目标 ${pfx}${sp.take_profit}`
      : '',
    pc
      ? `Beancount 账户: ${pc.account} | 持仓 ${pc.holdings_shares} 股 (占比 ${pc.portfolio_weight_pct}%) | 除权除息日: ${pc.ex_dividend_date}`
      : '',
    `策略建议: ${sp?.position_advice || rep.summary}`,
  ]
    .filter(Boolean)
    .join('\n');
}

"""
O-Finance External Research Read-Only Connector (Synced with daily_stock_analysis v3.36.0)
Enforces localhost/loopback URL boundary validation and HTTP GET method restriction.
Provides graceful fallback with Multi-Strategy Consensus Strips, Sniper Action Cards
(ideal_buy / secondary_buy / stop_loss / take_profit), CJK/Pinyin search tokens,
and Beancount portfolio & ex-dividend context when port 8090 external service is inactive.
"""

import logging
from urllib.parse import urlparse
from typing import Dict, Any, List, Optional
import httpx

logger = logging.getLogger(__name__)


class SecurityViolationError(Exception):
    """Raised when external connector request violates security boundary policies."""
    pass


ALLOWED_LOOPBACK_HOSTS = {"127.0.0.1", "localhost", "::1"}


def validate_connector_request(url: str, method: str = "GET") -> None:
    """
    Validates that connector request is restricted to loopback address and HTTP GET method.
    Raises SecurityViolationError on policy violation.
    """
    if method.upper() != "GET":
        raise SecurityViolationError(
            f"Security Violation: External connector strictly permits GET operations only. Received '{method}'."
        )

    parsed = urlparse(url)
    if parsed.scheme not in ("http", "https"):
        raise SecurityViolationError(
            f"Security Violation: Invalid URL scheme '{parsed.scheme}'. Only http/https supported."
        )

    hostname = parsed.hostname or ""
    if hostname.lower() not in ALLOWED_LOOPBACK_HOSTS:
        raise SecurityViolationError(
            f"Security Violation: External connector restricted to local loopback (127.0.0.1/localhost). Attempted target: '{hostname}'."
        )


STANDALONE_V336_REPORTS: List[Dict[str, Any]] = [
    {
        "id": "DSA-V336-NVDA",
        "date": "2026-12-06",
        "symbol": "NVDA",
        "name_zh": "英伟达",
        "pinyin_initials": "ywd",
        "search_tokens": ["nvda", "nvidia", "英伟达", "ywd", "yingweida", "ai", "gpu", "半导体"],
        "title": "NVDA 英伟达 · Blackwell 机架交付放量与 AI CapEx 主升浪共振",
        "category": "US Semiconductor / AI Core",
        "summary": "MA5>MA20>MA60 多头排列稳固，Blackwell GB200 机架级出货进入高斜率兑现期，缩量回踩 20 日均线即为高盈亏比右侧狙击区。",
        "sentiment": "Constructive",
        "consensus_strip": {
            "overall": "强烈看多",
            "score": 88,
            "bull_votes": 4,
            "neutral_votes": 0,
            "bear_votes": 0,
            "votes": {
                "trend_ma": "多头排列 (MA5>MA20>MA60)",
                "momentum_rsi": "RSI(14)=61.4 强势区间",
                "volume_flow": "突破放量 / 回踩缩量",
                "fundamental": "FCF 利润率 >48% · 算力垄断",
            },
        },
        "sniper_points": {
            "currency": "USD",
            "current_price": 142.80,
            "ideal_buy": 136.50,
            "secondary_buy": 131.20,
            "stop_loss": 124.80,
            "take_profit": 162.00,
            "position_advice": "核心持仓占比 21.6%，建议回踩 $136.50 附近分批加仓，跌破 $124.80 刚性止损。",
        },
        "portfolio_context": {
            "account": "Assets:Brokerage:IBKR",
            "holdings_shares": 45,
            "portfolio_weight_pct": 21.6,
            "ex_dividend_date": "2026-12-11 ($0.01/sh)",
        },
    },
    {
        "id": "DSA-V336-VOO",
        "date": "2026-12-06",
        "symbol": "VOO",
        "name_zh": "标普500 ETF (Vanguard)",
        "pinyin_initials": "bp500",
        "search_tokens": ["voo", "s&p500", "sp500", "标普500", "bp500", "biaopu", "etf", "美股宽基"],
        "title": "VOO 标普500 ETF · 美股压舱石定投底仓与年终除息跟踪",
        "category": "Core Index ETF",
        "summary": "标普500 处于长期上升通道上沿，波动率维持低位（VIX < 15），12 月下旬将迎来四季度分红除权，适合作为组合压舱石。",
        "sentiment": "Constructive",
        "consensus_strip": {
            "overall": "看多",
            "score": 81,
            "bull_votes": 3,
            "neutral_votes": 1,
            "bear_votes": 0,
            "votes": {
                "trend_ma": "沿 MA20 稳步上行",
                "momentum_rsi": "RSI(14)=57.2 温和偏多",
                "volume_flow": "机构被动资金持续净流入",
                "fundamental": "EPS 预期同比增长 +11.4%",
            },
        },
        "sniper_points": {
            "currency": "USD",
            "current_price": 548.20,
            "ideal_buy": 538.00,
            "secondary_buy": 526.50,
            "stop_loss": 512.00,
            "take_profit": 575.00,
            "position_advice": "账本第一大重仓压舱石（占比 34.8%），维持定投持有，注意 12-22 季度除息登记。",
        },
        "portfolio_context": {
            "account": "Assets:Brokerage:IBKR",
            "holdings_shares": 60,
            "portfolio_weight_pct": 34.8,
            "ex_dividend_date": "2026-12-22 ($1.78/sh)",
        },
    },
    {
        "id": "DSA-V336-600036",
        "date": "2026-12-06",
        "symbol": "600036.SH",
        "name_zh": "招商银行",
        "pinyin_initials": "zsyh",
        "search_tokens": ["600036", "600036.sh", "招商银行", "招行", "zsyh", "zh", "zhaoshangyinhang", "银行", "红利"],
        "title": "600036.SH 招商银行 · 高股息红利龙头与零售资产质量修复",
        "category": "A-Share Dividend Core",
        "summary": "A 股高股息现金牛标的，股息率超 5.2% 且拨备覆盖率超 410%，回踩年线与 30 日均线交汇处具备极高安全边际。",
        "sentiment": "Constructive",
        "consensus_strip": {
            "overall": "看多",
            "score": 78,
            "bull_votes": 3,
            "neutral_votes": 1,
            "bear_votes": 0,
            "votes": {
                "trend_ma": "MA20/MA60 金叉支撑",
                "momentum_rsi": "RSI(14)=52.8 蓄势整固",
                "volume_flow": "险资与长线北向低吸",
                "fundamental": "股息率 5.25% · ROE 15.8%",
            },
        },
        "sniper_points": {
            "currency": "CNY",
            "current_price": 38.65,
            "ideal_buy": 37.40,
            "secondary_buy": 36.20,
            "stop_loss": 34.80,
            "take_profit": 42.50,
            "position_advice": "人民币账户红利底仓（2,000 股），建议在 ¥37.40 附近执行网格低吸，不追高乖离率 >5% 的阳线。",
        },
        "portfolio_context": {
            "account": "Assets:Brokerage:A-Share",
            "holdings_shares": 2000,
            "portfolio_weight_pct": 11.4,
            "ex_dividend_date": "2026-07-15 (¥1.97/sh 已派息)",
        },
    },
    {
        "id": "DSA-V336-MSFT",
        "date": "2026-12-06",
        "symbol": "MSFT",
        "name_zh": "微软",
        "pinyin_initials": "wr",
        "search_tokens": ["msft", "microsoft", "微软", "wr", "weiruan", "cloud", "azure", "copilot"],
        "title": "MSFT 微软 · Azure 云增速企稳与企业级 Copilot 商业化观察",
        "category": "US Mega-Cap Tech",
        "summary": "资本开支短期压制自由现金流增速，股价在 $415-$440 箱体内震荡消化估值，等待回踩布林带下轨再行低吸。",
        "sentiment": "Neutral-Constructive",
        "consensus_strip": {
            "overall": "震荡观望",
            "score": 66,
            "bull_votes": 2,
            "neutral_votes": 2,
            "bear_votes": 0,
            "votes": {
                "trend_ma": "MA20 走平箱体震荡",
                "momentum_rsi": "RSI(14)=48.5 中性区间",
                "volume_flow": "成交量温和萎缩",
                "fundamental": "Azure +33% · CapEx 折旧爬坡",
            },
        },
        "sniper_points": {
            "currency": "USD",
            "current_price": 426.40,
            "ideal_buy": 412.00,
            "secondary_buy": 401.50,
            "stop_loss": 389.00,
            "take_profit": 458.00,
            "position_advice": "持仓 30 股（占比 13.5%），箱体震荡期暂不追高，待回踩 $412.00 理想买点或突破 $438 颈线后加仓。",
        },
        "portfolio_context": {
            "account": "Assets:Brokerage:IBKR",
            "holdings_shares": 30,
            "portfolio_weight_pct": 13.5,
            "ex_dividend_date": "2026-11-19 ($0.83/sh)",
        },
    },
    {
        "id": "DSA-V336-ASML",
        "date": "2026-12-06",
        "symbol": "ASML",
        "name_zh": "阿斯麦",
        "pinyin_initials": "asm",
        "search_tokens": ["asml", "阿斯麦", "asm", "asimai", "光刻机", "euv", "欧洲核心"],
        "title": "ASML 阿斯麦 · High-NA EUV 订单回暖与赔率反转狙击",
        "category": "European Semiconductor Equipment",
        "summary": "前期受晶圆厂资本开支节奏推迟影响回调充分，RSI 自超卖区向上拐头背离，底部放量构筑双底结构。",
        "sentiment": "Constructive",
        "consensus_strip": {
            "overall": "看多",
            "score": 76,
            "bull_votes": 3,
            "neutral_votes": 1,
            "bear_votes": 0,
            "votes": {
                "trend_ma": "站回 MA20 拐头向上",
                "momentum_rsi": "RSI(14)=39.2 底背离修复",
                "volume_flow": "底部放量承接明显",
                "fundamental": "EUV 垄断壁垒 · 2027 指引修复",
            },
        },
        "sniper_points": {
            "currency": "EUR",
            "current_price": 668.50,
            "ideal_buy": 648.00,
            "secondary_buy": 625.00,
            "stop_loss": 598.00,
            "take_profit": 745.00,
            "position_advice": "欧元区核心敞口（12 股，占比 9.1%），当前处于左侧转右侧拐点，€648 附近赔率极佳。",
        },
        "portfolio_context": {
            "account": "Assets:Brokerage:IBKR",
            "holdings_shares": 12,
            "portfolio_weight_pct": 9.1,
            "ex_dividend_date": "2026-11-08 (€1.52/sh)",
        },
    },
    {
        "id": "DSA-V336-AAPL",
        "date": "2026-12-06",
        "symbol": "AAPL",
        "name_zh": "苹果",
        "pinyin_initials": "pg",
        "search_tokens": ["aapl", "apple", "苹果", "pg", "pingguo", "iphone", "消费电子"],
        "title": "AAPL 苹果 · 端侧 AI 换机周期温和与高回购护盘",
        "category": "US Consumer Tech",
        "summary": "每年千亿美元级股票回购提供强劲下行保护，但 PE(TTM) 33x 处于历史偏高分位，适合逢回调防守配置。",
        "sentiment": "Neutral",
        "consensus_strip": {
            "overall": "震荡观望",
            "score": 63,
            "bull_votes": 2,
            "neutral_votes": 1,
            "bear_votes": 1,
            "votes": {
                "trend_ma": "窄幅收敛三角形整理",
                "momentum_rsi": "RSI(14)=51.0 中轴徘徊",
                "volume_flow": "回购托底 / 主动买盘一般",
                "fundamental": "服务毛利率 74% · 估值偏贵",
            },
        },
        "sniper_points": {
            "currency": "USD",
            "current_price": 234.10,
            "ideal_buy": 223.50,
            "secondary_buy": 215.00,
            "stop_loss": 206.00,
            "take_profit": 252.00,
            "position_advice": "观察仓位，等待回撤至 $223.50（MA60 支撑位）再行介入，避免在估值高位追涨。",
        },
        "portfolio_context": {
            "account": "Assets:Brokerage:IBKR",
            "holdings_shares": 18,
            "portfolio_weight_pct": 4.5,
            "ex_dividend_date": "2026-11-08 ($0.25/sh)",
        },
    },
]


def filter_reports_by_query(
    reports: List[Dict[str, Any]], query: Optional[str] = None
) -> List[Dict[str, Any]]:
    """
    Filters stock intelligence reports by CJK Chinese name, Pinyin initials,
    ticker symbol, or category keywords (ported from daily_stock_analysis PR #2768).
    """
    if not query or not query.strip():
        return reports
    q = query.strip().lower()
    matched: List[Dict[str, Any]] = []
    for rep in reports:
        tokens = [str(t).lower() for t in rep.get("search_tokens", [])]
        fields = [
            str(rep.get("symbol", "")).lower(),
            str(rep.get("name_zh", "")).lower(),
            str(rep.get("pinyin_initials", "")).lower(),
            str(rep.get("title", "")).lower(),
            str(rep.get("category", "")).lower(),
        ]
        if any(q in tok for tok in tokens) or any(q in fld for fld in fields):
            matched.append(rep)
    return matched


async def ping_connector(
    base_url: str = "http://127.0.0.1:8090", timeout: float = 1.0, method: str = "GET"
) -> Dict[str, Any]:
    """
    Probes external daily stock analysis service status.
    Returns graceful fallback payload when port 8090 is inactive.
    """
    validate_connector_request(url=base_url, method=method)

    target_url = f"{base_url.rstrip('/')}/health"
    try:
        async with httpx.AsyncClient(timeout=timeout, follow_redirects=False, trust_env=False) as client:
            resp = await client.get(target_url)
            if resp.status_code == 200:
                content_type = resp.headers.get("content-type", "").split(";", 1)[0].strip().lower()
                return {
                    "status": "connected",
                    "connector_id": "daily_analysis_connector",
                    "url": base_url,
                    "service_name": "Daily Stock Analysis Service (v3.36.0)",
                    "response_time_ms": resp.elapsed.total_seconds() * 1000.0 if hasattr(resp, "elapsed") else 5.0,
                    "details": resp.json() if content_type == "application/json" else resp.text,
                    "is_fallback": False,
                    "data_source": "live_connector",
                }
    except Exception as exc:
        logger.warning("Daily analysis connector health probe failed for %s: %s", target_url, exc)

    return {
        "status": "not_connected",
        "connector_id": "daily_analysis_connector",
        "url": base_url,
        "service_name": "Daily Stock Analysis Engine (v3.36.0 Embedded Sniper Mode)",
        "boundary_policy": "Read-Only Loopback Connector (127.0.0.1:8090)",
        "message": "Port 8090 external process inactive. Operating in embedded daily_stock_analysis v3.36.0 Sniper & Consensus mode.",
        "is_fallback": True,
        "data_source": "embedded_fallback",
    }


async def fetch_reports(
    base_url: str = "http://127.0.0.1:8090",
    timeout: float = 1.5,
    method: str = "GET",
    query: Optional[str] = None,
) -> Dict[str, Any]:
    """
    Fetches daily stock research reports from external service or embedded v3.36.0 engine.
    Supports CJK / Pinyin / Ticker filtering via `query`.
    """
    validate_connector_request(url=base_url, method=method)

    target_url = f"{base_url.rstrip('/')}/api/v1/reports"
    try:
        async with httpx.AsyncClient(timeout=timeout, follow_redirects=False, trust_env=False) as client:
            resp = await client.get(target_url)
            if resp.status_code == 200:
                data = resp.json()
                raw_list = data if isinstance(data, list) else [data]
                filtered = filter_reports_by_query(raw_list, query=query)
                return {
                    "status": "connected",
                    "connector_id": "daily_analysis_connector",
                    "count": len(filtered),
                    "reports": filtered,
                    "is_fallback": False,
                    "data_source": "live_connector",
                }
    except Exception as exc:
        logger.warning("Daily analysis report fetch failed for %s: %s", target_url, exc)

    filtered_fallback = filter_reports_by_query(STANDALONE_V336_REPORTS, query=query)
    return {
        "status": "not_connected",
        "connector_id": "daily_analysis_connector",
        "url": base_url,
        "count": len(filtered_fallback),
        "reports": filtered_fallback,
        "message": "Loaded daily_stock_analysis v3.36.0 Multi-Strategy Consensus & Sniper Action Cards.",
        "is_fallback": True,
        "data_source": "embedded_fallback",
    }

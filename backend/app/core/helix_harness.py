from __future__ import annotations
import json
import os
import re
import sys
import time
from collections import defaultdict
from pathlib import Path
from typing import Any

_COOLDOWN_UNTIL: dict[str, float] = {}
COOLDOWN_SECONDS = 120.0

# Multi-Armed-Bandit (Decayed Beta-Bernoulli + EMA Latency) & 3-State Circuit Breaker state
_MAB_STATE: dict[str, dict[str, Any]] = {}
DECAY_GAMMA = 0.95

# Optional fallback portfolio tickers (configured via OFINANCE_PORTFOLIO_TICKERS env var; never hardcode personal holdings)
DEFAULT_PORTFOLIO_TICKERS: list[dict[str, Any]] = []


def get_configured_portfolio_tickers() -> list[dict[str, Any]]:
    """
    Loads optional fallback portfolio tickers from OFINANCE_PORTFOLIO_TICKERS.
    Supports either a JSON list of dicts/strings or a comma-separated symbol string.
    """
    raw = os.getenv("OFINANCE_PORTFOLIO_TICKERS", "").strip()
    if not raw:
        return list(DEFAULT_PORTFOLIO_TICKERS)
    if raw.startswith("["):
        try:
            parsed = json.loads(raw)
            if isinstance(parsed, list):
                items: list[dict[str, Any]] = []
                for item in parsed:
                    if isinstance(item, dict) and item.get("symbol"):
                        items.append(item)
                    elif isinstance(item, str) and item.strip():
                        items.append({"symbol": item.strip()})
                return items
        except json.JSONDecodeError:
            return []
    return [{"symbol": sym.strip()} for sym in raw.split(",") if sym.strip()]


def _ensure_model_entry(model: str) -> dict[str, Any]:
    if model not in _MAB_STATE:
        _MAB_STATE[model] = {
            "model": model,
            "alpha": 2.0,
            "beta": 1.0,
            "ema_latency_ms": 600.0,
            "consecutive_failures": 0,
            "total_success": 0,
            "total_failure": 0,
            "circuit_state": "closed",  # closed | open | half_open
            "cooldown_until": 0.0,
        }
    return _MAB_STATE[model]


def _compute_mab_score(entry: dict[str, Any], now: float) -> float:
    cooldown_until = _COOLDOWN_UNTIL.get(entry["model"], entry.get("cooldown_until", 0.0))
    if cooldown_until > now:
        entry["circuit_state"] = "open"
        return -1.0
    if entry.get("circuit_state") == "open" and cooldown_until <= now:
        entry["circuit_state"] = "half_open"

    alpha = float(entry.get("alpha", 2.0))
    beta = float(entry.get("beta", 1.0))
    mean_reward = alpha / max(1e-6, alpha + beta)
    latency_penalty = min(0.25, float(entry.get("ema_latency_ms", 600.0)) / 40000.0)
    half_open_penalty = 0.08 if entry.get("circuit_state") == "half_open" else 0.0
    return round(max(0.01, mean_reward - latency_penalty - half_open_penalty), 4)


def select_healthy_models(model_spec: str) -> list[str]:
    """
    Returns candidate models filtered by 3-state circuit breaker (closed/half_open first)
    and ranked by Decayed Beta-Bernoulli Multi-Armed-Bandit score.
    """
    raw = [m.strip() for m in (model_spec or "auto").split(",") if m.strip()] or ["auto"]
    now = time.time()
    healthy = [m for m in raw if _COOLDOWN_UNTIL.get(m, 0.0) <= now]
    candidates = healthy if healthy else raw

    scored: list[tuple[float, int, str]] = []
    for idx, m in enumerate(candidates):
        entry = _ensure_model_entry(m)
        score = _compute_mab_score(entry, now)
        # Preserve user order when scores are identical (initial state), otherwise rank by higher MAB score
        scored.append((score, -idx, m))

    scored.sort(key=lambda item: (item[0], item[1]), reverse=True)
    return [m for _, _, m in scored]


def mark_model_failure(model: str, latency_ms: int = 2500) -> None:
    now = time.time()
    cooldown = now + COOLDOWN_SECONDS
    _COOLDOWN_UNTIL[model] = cooldown
    entry = _ensure_model_entry(model)
    entry["alpha"] = max(1.0, entry["alpha"] * DECAY_GAMMA)
    entry["beta"] = entry["beta"] * DECAY_GAMMA + 1.0
    entry["ema_latency_ms"] = round(0.7 * entry["ema_latency_ms"] + 0.3 * float(latency_ms), 1)
    entry["consecutive_failures"] = int(entry.get("consecutive_failures", 0)) + 1
    entry["total_failure"] = int(entry.get("total_failure", 0)) + 1
    entry["circuit_state"] = "open"
    entry["cooldown_until"] = cooldown


def mark_model_success(model: str, latency_ms: int = 480) -> None:
    _COOLDOWN_UNTIL.pop(model, None)
    entry = _ensure_model_entry(model)
    entry["alpha"] = entry["alpha"] * DECAY_GAMMA + 1.0
    entry["beta"] = max(0.5, entry["beta"] * DECAY_GAMMA)
    entry["ema_latency_ms"] = round(0.7 * entry["ema_latency_ms"] + 0.3 * float(latency_ms), 1)
    entry["consecutive_failures"] = 0
    entry["total_success"] = int(entry.get("total_success", 0)) + 1
    entry["circuit_state"] = "closed"
    entry["cooldown_until"] = 0.0


def get_harness_health_snapshot(model_spec: str = "") -> dict[str, Any]:
    """
    Exposes 3-state circuit breaker and Multi-Armed-Bandit dynamic weights
    for the Agent Center and Horizon telemetry bar.
    """
    now = time.time()
    spec_models = [m.strip() for m in (model_spec or "").split(",") if m.strip()]
    for m in spec_models:
        _ensure_model_entry(m)
    if not _MAB_STATE:
        _ensure_model_entry("auto")

    models_list: list[dict[str, Any]] = []
    raw_scores: list[float] = []
    for m, entry in _MAB_STATE.items():
        score = _compute_mab_score(entry, now)
        eff_score = max(0.05, score) if score > 0 else 0.02
        raw_scores.append(eff_score)
        rem_cd = max(0, int(_COOLDOWN_UNTIL.get(m, 0.0) - now))
        models_list.append({
            "model": m,
            "circuit_state": entry["circuit_state"],
            "alpha": round(entry["alpha"], 2),
            "beta": round(entry["beta"], 2),
            "mab_score": round( max(0.0, score), 4),
            "ema_latency_ms": entry["ema_latency_ms"],
            "consecutive_failures": entry["consecutive_failures"],
            "total_success": entry["total_success"],
            "total_failure": entry["total_failure"],
            "cooldown_remaining_sec": rem_cd,
            "_eff_score": eff_score,
        })

    total_score = sum(raw_scores) or 1.0
    for item in models_list:
        eff = item.pop("_eff_score", 0.05)
        item["weight_pct"] = round((eff / total_score) * 100.0, 1)

    models_list.sort(key=lambda x: x["weight_pct"], reverse=True)
    return {
        "strategy": "decayed_beta_bernoulli_mab",
        "cooldown_seconds": COOLDOWN_SECONDS,
        "models": models_list,
    }


def strip_reasoning_and_preamble(raw_text: str) -> str:
    """
    Strips <think>...</think> reasoning chains (DeepSeek-R1 / QwQ / MiniMax)
    and unclosed <think> blocks so reasoning tokens never pollute final briefings or JSON payloads.
    Ported from daily_stock_analysis PR #2766 & #2778.
    """
    if not raw_text:
        return ""
    cleaned = re.sub(r"<think>[\s\S]*?</think>", "", raw_text, flags=re.IGNORECASE)
    # Also handle truncated/unclosed <think> block if followed by markdown heading or JSON
    if "<think>" in cleaned.lower():
        cleaned = re.sub(r"<think>[\s\S]*?(?=(?:\n#|\n\{|\n\[|$))", "", cleaned, flags=re.IGNORECASE)
    return cleaned.strip()


def _parse_number(num_str: str) -> float:
    return float(num_str.replace(",", ""))


def slice_beancount_context(ledger_path: Path) -> str:
    """
    Extracts a token-efficient Beancount ledger context slice supporting:
    1. Comma-formatted numbers (e.g., 10,000.00 USD).
    2. Per-currency cash & liability totals.
    3. Per-ticker / per-account investment holdings & upcoming ex-dividend dates.
    4. Recent transaction narrations.
    """
    if not ledger_path.exists():
        return "Ledger empty."
    text = ledger_path.read_text(encoding="utf-8", errors="ignore")

    currency_balances: dict[str, float] = defaultdict(float)
    account_balances: dict[str, float] = defaultdict(float)
    ticker_holdings: dict[str, float] = defaultdict(float)

    posting_pattern = re.compile(
        r"^\s+((?:Assets|Liabilities):[A-Za-z0-9:_-]+)\s+(-?[\d,]+(?:\.\d+)?)\s+([A-Z0-9._-]{2,10})",
        re.M,
    )
    fiat_set = {"USD", "CNY", "EUR", "GBP", "HKD", "JPY", "SGD"}

    for m in posting_pattern.finditer(text):
        acct, amt_str, unit = m.group(1), m.group(2), m.group(3)
        amt = _parse_number(amt_str)
        if unit in fiat_set:
            currency_balances[unit] += amt
            account_balances[f"{acct}({unit})"] += amt
        else:
            ticker_holdings[unit] += amt
            account_balances[f"{acct}:{unit}"] += amt

    bal_str = ", ".join(
        f"{k}: {v:,.2f}" for k, v in sorted(currency_balances.items()) if abs(v) > 1e-4
    )

    if ticker_holdings:
        holdings_str = ", ".join(
            f"{sym}: {qty:,.2f} sh" for sym, qty in sorted(ticker_holdings.items()) if abs(qty) > 1e-4
        )
    else:
        configured_tickers = get_configured_portfolio_tickers()
        if configured_tickers:
            formatted = []
            for t in configured_tickers:
                sym = t.get("symbol", "")
                if not sym:
                    continue
                if "shares" in t and "ex_div" in t:
                    formatted.append(f"{sym}({t['shares']}sh, 除权:{t['ex_div']})")
                elif "shares" in t:
                    formatted.append(f"{sym}({t['shares']}sh)")
                else:
                    formatted.append(sym)
            holdings_str = ", ".join(formatted) or "无非现金标的持仓"
        else:
            holdings_str = "无非现金标的持仓"

    acct_str = ", ".join(
        f"{k}={v:,.0f}" for k, v in sorted(account_balances.items()) if abs(v) > 1e-4
    )

    tx_titles = re.findall(r'^(\d{4}-\d{2}-\d{2}\s+[*!]\s+"[^"]*"(?:\s+"[^"]*")?)', text, re.M)
    recent = " | ".join(tx_titles[-4:]) if tx_titles else "None"

    summary = (
        f"净持仓与现金切片: [{bal_str or '无非零持仓'}] | "
        f"账户明细: [{acct_str or 'None'}] | "
        f"核心标的与除息日历: [{holdings_str}] | "
        f"最近分录: [{recent}]"
    )
    return summary[:900]


def verify_beancount_draft(content: str) -> str:
    cleaned = strip_reasoning_and_preamble(content or "")
    postings = re.findall(
        r"^\s+(?:Assets|Liabilities|Income|Expenses|Equity):[A-Za-z0-9:_-]+\s+(-?[\d,]+(?:\.\d+)?)\s+([A-Z0-9._-]{2,10})",
        cleaned,
        re.M,
    )
    if not postings:
        return "PASS (无分录变更)"
    sums: dict[str, float] = defaultdict(float)
    for amt_str, curr in postings:
        sums[curr] += _parse_number(amt_str)
    imbalanced = [f"{c}:{v:+.2f}" for c, v in sums.items() if abs(v) > 0.005]
    return "PASS (借贷守恒)" if not imbalanced else f"WARN (差额 {' '.join(imbalanced)})"


def record_trace(action: str, model: str, latency_ms: int, slice_len: int, gate: str, ok: bool) -> None:
    if "pytest" in sys.modules:
        return
    try:
        log_dir = Path(__file__).resolve().parents[2] / "logs"
        log_dir.mkdir(parents=True, exist_ok=True)
        trace_file = log_dir / "harness_traces.jsonl"
        lines = trace_file.read_text(encoding="utf-8").splitlines()[-99:] if trace_file.exists() else []
        entry = json.dumps(
            {
                "ts": int(time.time()),
                "action": action,
                "model": model,
                "ms": latency_ms,
                "slice_chars": slice_len,
                "gate": gate,
                "ok": ok,
            },
            ensure_ascii=False,
        )
        lines.append(entry)
        trace_file.write_text("\n".join(lines) + "\n", encoding="utf-8")
    except Exception:
        pass

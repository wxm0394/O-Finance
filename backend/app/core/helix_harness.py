from __future__ import annotations
import json, re, sys, time
from collections import defaultdict
from pathlib import Path

_COOLDOWN_UNTIL: dict[str, float] = {}
COOLDOWN_SECONDS = 120.0

def select_healthy_models(model_spec: str) -> list[str]:
    raw = [m.strip() for m in (model_spec or "auto").split(",") if m.strip()] or ["auto"]
    now = time.time()
    healthy = [m for m in raw if _COOLDOWN_UNTIL.get(m, 0.0) <= now]
    return healthy if healthy else raw

def mark_model_failure(model: str) -> None:
    _COOLDOWN_UNTIL[model] = time.time() + COOLDOWN_SECONDS

def mark_model_success(model: str) -> None:
    _COOLDOWN_UNTIL.pop(model, None)

def slice_beancount_context(ledger_path: Path) -> str:
    if not ledger_path.exists():
        return "Ledger empty."
    text = ledger_path.read_text(encoding="utf-8", errors="ignore")
    balances: dict[str, float] = defaultdict(float)
    for m in re.finditer(r"^\s+[A-Za-z]+:[A-Za-z0-9:_-]+\s+(-?\d+(?:\.\d+)?)\s+([A-Z]{2,6})", text, re.M):
         acct_line = m.group(0)
         if "Assets:" in acct_line or "Liabilities:" in acct_line:
             balances[m.group(2)] += float(m.group(1))
    bal_str = ", ".join(f"{k}: {v:,.2f}" for k, v in sorted(balances.items()) if abs(v) > 1e-4)
    tx_titles = re.findall(r'^(\d{4}-\d{2}-\d{2}\s+[*!]\s+"[^"]*"(?:\s+"[^"]*")?)', text, re.M)
    recent = " | ".join(tx_titles[-5:]) if tx_titles else "None"
    return f"净持仓与现金切片: [{bal_str or '无非零持仓'}] | 最近分录: [{recent}]"[:600]

def verify_beancount_draft(content: str) -> str:
    postings = re.findall(r"^\s+(?:Assets|Liabilities|Income|Expenses|Equity):[A-Za-z0-9:_-]+\s+(-?\d+(?:\.\d+)?)\s+([A-Z]{2,6})", content or "", re.M)
    if not postings:
        return "PASS (无分录变更)"
    sums: dict[str, float] = defaultdict(float)
    for amt, curr in postings:
        sums[curr] += float(amt)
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
        entry = json.dumps({"ts": int(time.time()), "action": action, "model": model, "ms": latency_ms, "slice_chars": slice_len, "gate": gate, "ok": ok}, ensure_ascii=False)
        lines.append(entry)
        trace_file.write_text("\n".join(lines) + "\n", encoding="utf-8")
    except Exception:
        pass

"""
Horizon Daily Tech & Finance Briefing API Router (/api/v1/horizon/*)
"""

import os
import time
from pathlib import Path
from typing import Dict, Any, Optional, List
import httpx
from fastapi import APIRouter, Query
from pydantic import BaseModel, Field

from app.connectors.horizon_manager import horizon_manager
from app.core.config import settings
from app.core.security_middleware import validate_outbound_llm_url, SecurityPolicyError
from app.core.helix_harness import (
    select_healthy_models,
    mark_model_failure,
    mark_model_success,
    get_harness_health_snapshot,
    strip_reasoning_and_preamble,
    slice_beancount_context,
    verify_beancount_draft,
    record_trace,
)

router = APIRouter(prefix="/horizon", tags=["Horizon Briefing Subsystem"])


class HorizonSaveConfigRequest(BaseModel):
    inherit_ofinance_llm: bool = True
    api_key: Optional[str] = None
    base_url: str = Field(default="https://api.siliconflow.cn/v1")
    model: str = Field(default="deepseek-ai/DeepSeek-V3")
    http_proxy: str = Field(default="http://127.0.0.1:7897")
    languages: List[str] = Field(default_factory=lambda: ["zh", "en"])
    interests: Optional[List[str]] = Field(default_factory=lambda: ["AI Agent", "Linux", "Go", "NVDA", "VOO"])
    sources: Optional[Dict[str, bool]] = Field(default_factory=dict)


class HorizonRunRequest(BaseModel):
    mode: str = Field(default="live", description="Pipeline run mode: 'live' or 'fast_digest'")


@router.get("/status", summary="Get Horizon Engine Status")
async def get_horizon_status() -> Dict[str, Any]:
    return horizon_manager.get_status()


@router.get("/harness-health", summary="Get HelixHarness Circuit Breaker & MAB Weights")
async def get_horizon_harness_health(
    models: Optional[str] = Query(default="", description="Comma-separated model list")
) -> Dict[str, Any]:
    return get_harness_health_snapshot(models or settings.active_model or "auto")


@router.post("/config", summary="Save Horizon Configuration")
async def save_horizon_config(payload: HorizonSaveConfigRequest) -> Dict[str, Any]:
    await horizon_manager.save_config(payload.model_dump())
    return horizon_manager.get_status()


@router.post("/run", summary="Run Horizon Briefing Pipeline")
async def run_horizon_pipeline(payload: Optional[HorizonRunRequest] = None) -> Dict[str, Any]:
    mode = payload.mode if payload else "live"
    await horizon_manager.run_pipeline(mode=mode)
    status = horizon_manager.get_status()
    briefings = horizon_manager.get_briefings()
    latest_briefing = briefings[0] if briefings else None
    return {
        "status": status,
        "console_logs": status.get("console_logs", []),
        "latest_briefing": latest_briefing,
        "message": f"Horizon pipeline completed in {mode} mode."
    }


@router.get("/briefings", summary="Get Horizon Daily Briefings List")
async def get_horizon_briefings() -> List[Dict[str, Any]]:
    return horizon_manager.get_briefings()


class LiveLLMActionRequest(BaseModel):
    action: str
    base_url: str = ""
    api_key: str = ""
    model: str = ""
    proxy_url: str = "http://127.0.0.1:7897"
    prompt_context: str = ""


@router.post("/live-llm-action")
async def execute_live_llm_action(req: LiveLLMActionRequest) -> Dict[str, Any]:
    t0 = time.time()
    base_url = (req.base_url or settings.active_base_url or "").rstrip("/")
    api_key = req.api_key or settings.active_api_key or ""
    model_spec = req.model or settings.active_model or "auto"
    models = select_healthy_models(model_spec)

    if not base_url:
        return {
            "ok": False,
            "error": "请先在 AI 网关管理中填写并保存 Base URL",
            "harness_health": get_harness_health_snapshot(model_spec),
        }

    allow_private = os.getenv("ALLOW_PRIVATE_LLM_ENDPOINTS", "false").lower() in ("1", "true", "yes")
    try:
        base_url = validate_outbound_llm_url(base_url, allow_private=allow_private)
    except SecurityPolicyError as sec_err:
        return {
            "ok": False,
            "error": str(sec_err),
            "harness_health": get_harness_health_snapshot(model_spec),
        }

    headers = {"Content-Type": "application/json"}
    if api_key and api_key not in ("", "not-configured"):
        headers["Authorization"] = f"Bearer {api_key}"

    if req.action in ("models", "probe"):
        try:
            async with httpx.AsyncClient(timeout=10.0, trust_env=False) as client:
                r = await client.get(f"{base_url}/models", headers=headers)
                if r.status_code == 200:
                    ids = [x.get("id") for x in r.json().get("data", []) if isinstance(x, dict) and x.get("id")]
                    return {
                        "ok": True,
                        "status_code": 200,
                        "models": ids,
                        "harness_health": get_harness_health_snapshot(model_spec),
                    }
                return {
                    "ok": r.status_code < 500,
                    "status_code": r.status_code,
                    "models": [],
                    "harness_health": get_harness_health_snapshot(model_spec),
                }
        except Exception as e:
            return {
                "ok": False,
                "models": [],
                "error": str(e),
                "harness_health": get_harness_health_snapshot(model_spec),
            }

    headlines: List[str] = []
    if req.action == "briefing":
        try:
            async with httpx.AsyncClient(timeout=5.0) as client:
                tr = await client.get("https://hacker-news.firebaseio.com/v0/topstories.json")
                if tr.status_code == 200:
                    for iid in tr.json()[:8]:
                        ir = await client.get(f"https://hacker-news.firebaseio.com/v0/item/{iid}.json")
                        if ir.status_code == 200 and ir.json():
                            d = ir.json()
                            headlines.append(f"- [HN {d.get('score', 100)}] {d.get('title')}")
        except Exception:
            pass
        if not headlines:
            headlines = [
                "- [Tech] Open-source LLM inference & agent harness optimization",
                "- [Finance] Semiconductor supply chain & US Treasury yield shift",
            ]

    ledger_path = Path(__file__).resolve().parents[4] / "ledger" / "main.beancount"
    ledger_slice = slice_beancount_context(ledger_path)

    if req.action == "briefing":
        sys_p = "你是科技与金融情报主编。请基于实时资讯输出精炼中文要点（含【科技与AI】、【金融与市场】、【关键风向】）。"
        usr_p = "\n".join(headlines)
    else:
        sys_p = "你是买方风控总监。请结合用户真实 Beancount 账本净持仓切片、核心标的与除息日历，直接给出：1.持仓敞口影响；2.风险预警；3.具体应对建议（若含记账分录请保持借贷平衡）。"
        usr_p = f"【账本实时切片】\n{ledger_slice}\n\n【分析任务/简报】\n{req.prompt_context or chr(10).join(headlines)}"

    last_err = ""
    for m in models:
        call_t0 = time.time()
        try:
            async with httpx.AsyncClient(timeout=30.0, trust_env=False) as client:
                resp = await client.post(
                    f"{base_url}/chat/completions",
                    headers=headers,
                    json={
                        "model": m,
                        "messages": [
                            {"role": "system", "content": sys_p},
                            {"role": "user", "content": usr_p},
                        ],
                        "temperature": 0.3,
                    },
                )
                call_ms = int((time.time() - call_t0) * 1000)
                if resp.status_code == 200:
                    mark_model_success(m, call_ms)
                    body = resp.json()
                    raw_content = body.get("choices", [{}])[0].get("message", {}).get("content", "")
                    content = strip_reasoning_and_preamble(raw_content)
                    used = body.get("model") or m
                    gate = verify_beancount_draft(content)
                    ms = int((time.time() - t0) * 1000)
                    record_trace(req.action, used, ms, len(ledger_slice), gate, True)
                    header = f"[HelixHarness · 模型: {used} | 耗时: {ms}ms | 账本切片: {len(ledger_slice)} chars | 守恒门禁: {gate}]\n\n"
                    return {
                        "ok": True,
                        "model_used": used,
                        "content": header + content,
                        "raw_headlines": headlines,
                        "ledger_summary": ledger_slice,
                        "harness_health": get_harness_health_snapshot(model_spec),
                    }
                mark_model_failure(m, call_ms)
                last_err = f"{m} HTTP {resp.status_code}"
        except Exception as e:
            call_ms = int((time.time() - call_t0) * 1000)
            mark_model_failure(m, call_ms)
            last_err = f"{m} {e}"

    ms = int((time.time() - t0) * 1000)
    record_trace(req.action, ",".join(models), ms, len(ledger_slice), "FAIL", False)
    return {
        "ok": False,
        "error": f"所有候选模型均未就绪 ({last_err})，故障节点已自动进入 120s 熔断冷却",
        "ledger_summary": ledger_slice,
        "harness_health": get_harness_health_snapshot(model_spec),
    }

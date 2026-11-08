"""
Horizon Daily Tech & Finance Briefing API Router (/api/v1/horizon/*)
"""

from typing import Dict, Any, Optional, List
from fastapi import APIRouter, HTTPException, BackgroundTasks
from pydantic import BaseModel, Field

from app.connectors.horizon_manager import horizon_manager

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

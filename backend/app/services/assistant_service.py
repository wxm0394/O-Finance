"""
O-Finance Assistant Business Service (Phase 2.2)
Manages assistant configuration, status telemetry, and run requests.
- Confidence Gate: < 0.85 (or specified threshold) creates PENDING approval task
- Audit Logging: Logs "Assistant Configuration" via AuditService.append_entry
- Runtime Integration: Uses OFinanceAssistantRuntime for task execution and tool steps
- Token Budget Tracking: Daily token/USD spend cap of $25.00 USD
- Horizon Integration: Syncs with global settings and Horizon Manager
"""

import json
import os
import sys
import threading
import uuid
import asyncio
from datetime import datetime, timezone
from pathlib import Path
from typing import Optional
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import settings
from app.core.http_client import managed_http_client
from app.core.security import (
    SecurityPolicyException,
    is_same_origin_base_url,
    is_private_llm_endpoints_allowed,
    validate_outbound_url,
)
from app.connectors.horizon_manager import horizon_manager
from app.schemas.assistant import (
    AssistantStatusDto,
    UnifiedModelConfigDto,
    AssistantRunRequestDto,
    AssistantRunResponseDto,
    ToolStepDto,
    VALID_TASK_MODES,
)
from app.assistant.runtime import OFinanceAssistantRuntime
from app.services.audit_service import AuditService
from app.services.approval_service import ApprovalService


DAILY_USAGE_FILE_PATH = Path(__file__).resolve().parents[2] / ".ofinance_daily_usage.json"


class AssistantService:
    """Service layer managing the single OFinanceAssistant instance."""

    _usage_lock = threading.Lock()
    _usage_date_utc: Optional[str] = None

    @classmethod
    def _current_utc_date(cls) -> str:
        return datetime.now(timezone.utc).strftime("%Y-%m-%d")

    @classmethod
    def _load_or_rollover_usage(cls) -> tuple[float, int]:
        today = cls._current_utc_date()
        with cls._usage_lock:
            if cls._usage_date_utc != today:
                cls._usage_date_utc = today
                cls._daily_spend_usd_accumulated = 0.0
                cls._daily_tokens_used = 0
                if "pytest" not in sys.modules and DAILY_USAGE_FILE_PATH.exists():
                    try:
                        data = json.loads(DAILY_USAGE_FILE_PATH.read_text(encoding="utf-8"))
                        if data.get("date_utc") == today:
                            cls._daily_spend_usd_accumulated = float(data.get("spend_usd", 0.0))
                            cls._daily_tokens_used = int(data.get("tokens_used", 0))
                    except Exception:
                        pass
            return (
                float(getattr(cls, "_daily_spend_usd_accumulated", 0.0)),
                int(getattr(cls, "_daily_tokens_used", 0)),
            )

    @classmethod
    def _persist_usage(cls) -> None:
        if "pytest" in sys.modules:
            return
        try:
            payload = {
                "date_utc": cls._usage_date_utc or cls._current_utc_date(),
                "spend_usd": float(getattr(cls, "_daily_spend_usd_accumulated", 0.0)),
                "tokens_used": int(getattr(cls, "_daily_tokens_used", 0)),
            }
            tmp_path = DAILY_USAGE_FILE_PATH.with_suffix(".json.tmp")
            tmp_path.write_text(json.dumps(payload), encoding="utf-8")
            os.chmod(tmp_path, 0o600)
            os.replace(tmp_path, DAILY_USAGE_FILE_PATH)
        except Exception:
            pass

    @classmethod
    def get_status(cls) -> AssistantStatusDto:
        """
        Returns runtime status of the single OFinanceAssistant.
        Distinguishes Gemini, Local Ollama, and OpenAI Compatible endpoint configurations.
        model_verified is False until an actual probe API call succeeds.
        """
        is_ollama = settings.llm_provider == "Local Ollama"
        key = settings.active_api_key
        key_configured = bool(key) or is_ollama

        if is_ollama:
            key_status = "Local Ollama Active (No API Key Required)"
        elif key_configured:
            key_status = "Backend Key Configured (Unverified)"
        else:
            key_status = "Backend Key Missing"

        return AssistantStatusDto(
            assistant_name="OFinanceAssistant",
            runtime_mode="LOCAL_FASTAPI",
            runtime_status="FastAPI Core Online · Pydantic AI Harness Scaffold",
            provider=settings.llm_provider,
            model=settings.active_model,
            api_key_configured=key_configured,
            api_key_status=key_status,
            model_verified=False,  # Cannot claim verified without live probe call
            active_task_mode="accounting",
            daily_budget_usd=settings.assistant_daily_budget_usd,
            real_budget_used_today_usd=cls._get_daily_spend_usd(),
            real_tokens_used_today=cls._get_daily_tokens(),
            simulated_tasks_executed_today=cls._get_simulated_tasks_today(),
        )

    @classmethod
    def _get_daily_spend_usd(cls) -> float:
        """Retrieve the accumulated USD spend for today (UTC) from persistent budget tracker."""
        spend, _ = cls._load_or_rollover_usage()
        return min(spend, float(settings.assistant_daily_budget_usd))

    @classmethod
    def _increment_spend_usd(cls, amount_usd: float) -> None:
        """Add `amount_usd` to the persistent daily spend accumulator."""
        cls._load_or_rollover_usage()
        with cls._usage_lock:
            cls._daily_spend_usd_accumulated = (
                float(getattr(cls, "_daily_spend_usd_accumulated", 0.0)) + float(amount_usd)
            )
            cls._persist_usage()

    @classmethod
    def _get_daily_tokens(cls) -> int:
        """Retrieve the accumulated token count for today (UTC)."""
        _, tokens = cls._load_or_rollover_usage()
        return tokens

    @classmethod
    def _increment_tokens(cls, count: int) -> None:
        """Add `count` tokens to the persistent daily accumulator."""
        cls._load_or_rollover_usage()
        with cls._usage_lock:
            cls._daily_tokens_used = int(getattr(cls, "_daily_tokens_used", 0)) + int(count)
            cls._persist_usage()

    @classmethod
    def is_daily_budget_exceeded(cls) -> bool:
        """Returns True when today's accumulated USD spend has reached the configured daily cap."""
        return cls._get_daily_spend_usd() >= float(settings.assistant_daily_budget_usd)

    @classmethod
    def record_external_llm_usage(cls, tokens: int, cost_usd: float) -> None:
        """Records token and USD usage from external subsystems (e.g. Horizon LLM actions)."""
        if tokens > 0:
            cls._increment_tokens(tokens)
        if cost_usd > 0:
            cls._increment_spend_usd(cost_usd)

    @classmethod
    def _get_simulated_tasks_today(cls) -> int:
        """Return the simulated task count for the current day."""
        return getattr(cls, "_simulated_tasks_today", 0)

    @classmethod
    def _increment_simulated_tasks(cls) -> None:
        """Increment the simulated task counter for today."""
        cls._simulated_tasks_today = getattr(cls, "_simulated_tasks_today", 0) + 1

    @classmethod
    def _mask_api_key(cls, key: Optional[str]) -> Optional[str]:
        """Safely mask API key for DTO responses."""
        if not key:
            return None
        if len(key) <= 8:
            return "****"
        return f"{key[:3]}...{key[-4:]}"

    @classmethod
    def get_unified_config(cls) -> UnifiedModelConfigDto:
        """
        Returns model configuration metadata.
        Strictly excludes raw API secrets from the payload.
        Accurately reports base_url, active_model, and masked credentials.
        """
        is_ollama = settings.llm_provider == "Local Ollama"
        raw_key = settings.active_api_key
        key_configured = bool(raw_key) or is_ollama
        masked_key = cls._mask_api_key(raw_key)

        if is_ollama:
            key_status = "Local Ollama Active (No API Key Required)"
        elif key_configured:
            key_status = "Backend Key Configured (Unverified)"
        else:
            key_status = "Backend Key Missing"

        return UnifiedModelConfigDto(
            provider=settings.llm_provider,
            model=settings.active_model,
            base_url=settings.active_base_url,
            api_key_configured=key_configured,
            api_key_status=key_status,
            model_verified=False,
            daily_budget_usd=settings.assistant_daily_budget_usd,
            max_steps_per_run=settings.assistant_max_steps_per_run,
            llm_provider=settings.llm_provider,
            llm_base_url=settings.llm_base_url,
            llm_model=settings.active_model,
            api_key_masked=masked_key,
            custom_model_order=settings.custom_model_order_list,
            model_rotation_enabled=settings.model_rotation_enabled,
        )

    @classmethod
    async def update_config(
        cls,
        req: "UpdateAssistantConfigRequest",
        session: Optional[AsyncSession] = None,
    ) -> UnifiedModelConfigDto:
        """
        Updates third-party model configuration at runtime.
        If api_key is provided, updates llm_api_key.
        Automatically syncs with Horizon Manager and persists to local vault.
        Appends an audit log record when database session is provided.
        """
        from app.schemas.assistant import UpdateAssistantConfigRequest

        if req.provider:
            settings.llm_provider = req.provider
        if req.base_url:
            settings.llm_base_url = req.base_url
        if req.model_name:
            settings.llm_model = req.model_name
        if req.api_key and req.api_key.strip():
            settings.llm_api_key = req.api_key.strip()

        # Set custom model rotation settings if provided
        if req.custom_model_order is not None:
            # Convert list to JSON string for Settings storage
            settings.custom_model_order = json.dumps(req.custom_model_order)
        if req.model_rotation_enabled is not None:
            settings.model_rotation_enabled = req.model_rotation_enabled

        # Persist to local vault for desktop restart survival (non-pytest only)
        if "pytest" not in sys.modules:
            settings.persist_llm_config()

        # Auto-sync with Horizon Manager when global settings change
        await horizon_manager.sync_from_global_settings()

        if session:
            await AuditService.append_entry(
                session=session,
                category="System Configuration",
                actor="AdminUser",
                action="update_assistant_llm_config",
                target="assistant_config",
                severity="INFO",
                details={
                    "provider": settings.llm_provider,
                    "base_url": settings.llm_base_url,
                    "model_name": settings.active_model,
                    "key_updated": bool(req.api_key and req.api_key.strip()),
                    "custom_model_order": req.custom_model_order,
                    "model_rotation_enabled": req.model_rotation_enabled,
                    "horizon_synced": True,
                },
            )

        return cls.get_unified_config()

    @classmethod
    async def probe_connection(
        cls,
        req: Optional["UpdateAssistantConfigRequest"] = None,
    ) -> "AssistantProbeResponseDto":
        """
        Probes endpoint reachability and measures network latency.
        """
        import time
        import httpx
        from app.schemas.assistant import AssistantProbeResponseDto

        from fastapi import HTTPException, status

        target_provider = req.provider if (req and req.provider) else settings.llm_provider
        target_base_url = req.base_url if (req and req.base_url) else settings.active_base_url
        target_model = req.model_name if (req and req.model_name) else settings.active_model

        clean_base = target_base_url.rstrip("/")
        allow_loopback = "ollama" in (target_provider or "").lower()
        allow_private = is_private_llm_endpoints_allowed()
        try:
            validate_outbound_url(clean_base, allow_loopback=allow_loopback, allow_private=allow_private)
        except SecurityPolicyException as sec_err:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=f"Security Policy Violation: {sec_err}",
            ) from sec_err

        # Credential isolation: NEVER send stored backend active_api_key to a different base_url
        explicit_key = req.api_key.strip() if (req and req.api_key and req.api_key.strip()) else None
        if explicit_key is not None:
            target_key = explicit_key
        elif not (req and req.base_url) or is_same_origin_base_url(clean_base, settings.active_base_url):
            target_key = settings.active_api_key
        else:
            target_key = ""

        start_time = time.time()

        try:
            headers = {}
            if target_key:
                headers["Authorization"] = f"Bearer {target_key}"

            # Attempt a light GET request to base URL or /models (redirects disabled to prevent SSRF/key leak)
            async with managed_http_client(timeout=5.0, follow_redirects=False) as client:
                probe_url = f"{clean_base}/models" if not clean_base.endswith("/models") else clean_base
                res = await client.get(probe_url, headers=headers, timeout=5.0)
                latency_ms = round((time.time() - start_time) * 1000, 2)

                if res.status_code in (200, 201):
                    msg = f"Successfully reached {clean_base} (HTTP {res.status_code})"
                    reachable = True
                elif res.status_code in (401, 403):
                    msg = f"Reached endpoint {clean_base} but authentication failed (HTTP {res.status_code})"
                    reachable = True  # Network reachable, auth error
                elif res.status_code < 500:
                    msg = f"Reached endpoint {clean_base} (HTTP {res.status_code})"
                    reachable = True
                else:
                    msg = f"Endpoint responded with server error (HTTP {res.status_code})"
                    reachable = False

                return AssistantProbeResponseDto(
                    reachable=reachable,
                    latency_ms=latency_ms,
                    provider=target_provider,
                    base_url=clean_base,
                    model=target_model,
                    message=msg,
                )
        except Exception as err:
            latency_ms = round((time.time() - start_time) * 1000, 2)
            return AssistantProbeResponseDto(
                reachable=False,
                latency_ms=latency_ms,
                provider=target_provider,
                base_url=clean_base,
                model=target_model,
                message=f"Connection failed: {str(err)}",
            )

    @classmethod
    async def run_task(
        cls,
        req: AssistantRunRequestDto,
        session: Optional[AsyncSession] = None,
        simulated_confidence: Optional[float] = None,
    ) -> AssistantRunResponseDto:
        """
        Executes a task under the requested task mode with Confidence Gate & Audit Logging.
        - If simulated_confidence or confidence_threshold < 0.85 and session is provided:
          Creates a PENDING HITL Approval task.
        - Appends AuditLog entry for Assistant Execution.
        - Tracks token usage and USD spend against the $25.00 daily cap.
        - Enforces spend cap before LLM calls; raises if cap exceeded.
        """
        task_id = f"task-{uuid.uuid4().hex[:12]}"
        is_ollama = settings.llm_provider == "Local Ollama"
        execution_origin = "LOCAL_FASTAPI_OLLAMA" if is_ollama else "LOCAL_FASTAPI_GEMINI"

        # Enforce daily spend cap before proceeding
        spend_today = cls._get_daily_spend_usd()
        if spend_today >= settings.assistant_daily_budget_usd:
            return AssistantRunResponseDto(
                task_id=task_id,
                task_mode=req.task_mode,
                prompt=req.prompt,
                execution_origin=execution_origin,
                status="daily_budget_exceeded",
                is_implemented=False,
                message=(
                    f"Daily budget cap of ${settings.assistant_daily_budget_usd:.2f} USD already reached. "
                    f"Current spend: ${spend_today:.2f}. No further LLM calls permitted today."
                ),
                tool_steps=[],
                tokens_used=None,
                estimated_cost_usd=None,
                requires_human_approval=False,
                created_at=datetime.now(timezone.utc).isoformat(),
            )

        runtime = OFinanceAssistantRuntime()

        # Execute real LLM inference (with model rotation support)
        llm_result = await runtime.execute_llm_inference(
            task_mode=req.task_mode,
            prompt=req.prompt,
        )
        llm_success = llm_result.get("success", False)
        llm_response = llm_result.get("response", "")
        llm_tokens = llm_result.get("tokens_used", 0)
        llm_cost = llm_result.get("estimated_cost_usd", 0.0)
        llm_provider_used = llm_result.get("provider", settings.llm_provider)
        llm_tool_steps = llm_result.get("tool_steps", [])

        # Track tokens and spend
        if llm_success and llm_tokens:
            cls._increment_tokens(int(llm_tokens))
        if llm_success and llm_cost > 0:
            cls._increment_spend_usd(llm_cost)

        # Evaluate confidence gate
        effective_confidence = (
            simulated_confidence
            if simulated_confidence is not None
            else req.confidence_threshold
        )
        is_low_confidence = effective_confidence < 0.85

        approval_task_id: Optional[str] = None
        requires_approval = False
        run_status: str = "completed" if llm_success else "scaffold_fallback"
        is_implemented = llm_success

        # Audit logging if session is present
        if session:
            await AuditService.append_entry(
                session=session,
                category="Assistant Execution",
                actor="OFinanceAssistant",
                action=f"execute_{req.task_mode}",
                target=task_id,
                severity="INFO" if not is_low_confidence else "WARNING",
                details={
                    "prompt": req.prompt,
                    "task_mode": req.task_mode,
                    "confidence": effective_confidence,
                    "is_low_confidence": is_low_confidence,
                    "llm_success": llm_success,
                    "tokens_used": llm_tokens,
                    "estimated_cost_usd": llm_cost,
                    "provider_used": llm_provider_used,
                    "model_rotation_enabled": settings.model_rotation_enabled,
                },
            )

        if is_low_confidence:
            requires_approval = True
            run_status = "pending_approval"
            if session:
                appr_task = await ApprovalService.create_approval_task(
                    session=session,
                    task_mode=req.task_mode,
                    action=f"execute_{req.task_mode}",
                    target=task_id,
                    title=f"Low-Confidence Assistant Execution ({req.task_mode})",
                    proposed_action=f"Run prompt: {req.prompt[:100]}...",
                    payload={
                        "task_id": task_id,
                        "task_mode": req.task_mode,
                        "prompt": req.prompt,
                        "confidence": effective_confidence,
                    },
                    risk_level="Medium",
                    confidence=effective_confidence,
                    actor="OFinanceAssistant",
                )
                approval_task_id = appr_task.id

            msg = (
                f"Confidence Gate Triggered: Task confidence ({effective_confidence:.2f}) is below "
                f"0.85 threshold. Created PENDING approval task."
            )
        else:
            if llm_success:
                msg = (
                    f"Task '{req.task_mode}' completed via {llm_provider_used} "
                    f"({llm_tokens} tokens, ${llm_cost:.4f} USD)."
                )
            else:
                msg = (
                    f"Task '{req.task_mode}' executed with scaffold fallback "
                    f"(LLLM provider unreachable or unconfigured)."
                )

        return AssistantRunResponseDto(
            task_id=task_id,
            task_mode=req.task_mode,
            prompt=req.prompt,
            execution_origin=execution_origin,
            status=run_status,  # type: ignore
            is_implemented=is_implemented,
            message=msg,
            tool_steps=[step.model_dump() for step in llm_tool_steps] if llm_tool_steps and hasattr(llm_tool_steps[0], 'model_dump') else [],
            tokens_used=llm_tokens if llm_success else None,
            estimated_cost_usd=llm_cost if llm_success else None,
            requires_human_approval=requires_approval,
            created_at=datetime.now(timezone.utc).isoformat(),
        )

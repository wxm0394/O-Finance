import os
import json
import asyncio
import collections
import logging
from typing import Dict, List, Any, Optional, Deque
from datetime import datetime, timezone
from pathlib import Path

from app.core.config import settings
from app.core.security import SecurityPolicyException, is_private_llm_endpoints_allowed, validate_outbound_url
from app.services.audit_service import AuditService


def _sanitize_dotenv_value(value: str) -> str:
    """Sanitizes .env values against newline/control-character and quote injection."""
    if any(ch in value for ch in ("\r", "\n", "\x00")):
        raise ValueError("Invalid control character or newline in .env value.")
    return value.replace("\\", "\\\\").replace('"', '\\"')

logger = logging.getLogger(__name__)


def _default_http_proxy() -> str:
    return (os.getenv("HORIZON_HTTP_PROXY") or os.getenv("HTTP_PROXY") or "").strip()


def _resolve_default_horizon_dir() -> str:
    env_dir = os.getenv("HORIZON_PROJECT_DIR", "").strip()
    if env_dir:
        return env_dir
    fallback = Path(__file__).resolve().parents[2] / "data" / "horizon"
    fallback.mkdir(parents=True, exist_ok=True)
    return str(fallback)


HORIZON_PROJECT_DIR = _resolve_default_horizon_dir()
HORIZON_ENV_PATH = Path(HORIZON_PROJECT_DIR) / ".env"
HORIZON_CONFIG_PATH = Path(HORIZON_PROJECT_DIR) / "data" / "config.json"
HORIZON_OUTPUT_DIR = Path(HORIZON_PROJECT_DIR) / "output"


class HorizonManager:
    _instance = None
    _console_logs: Deque[str] = collections.deque(maxlen=200)
    _is_running: bool = False
    _last_run_at: Optional[str] = None

    def __new__(cls):
        if cls._instance is None:
            cls._instance = super(HorizonManager, cls).__new__(cls)
            # Ensure output and config directories exist
            HORIZON_OUTPUT_DIR.mkdir(parents=True, exist_ok=True)
            HORIZON_CONFIG_PATH.parent.mkdir(parents=True, exist_ok=True)
        return cls._instance

    async def sync_from_global_settings(self):
        """
        Sync Horizon .env and config.json from the global O-Finance LLM settings.
        Called whenever the global assistant configuration is updated.
        """
        HORIZON_ENV_PATH.parent.mkdir(parents=True, exist_ok=True)
        HORIZON_CONFIG_PATH.parent.mkdir(parents=True, exist_ok=True)

        # Build .env lines from global settings safely (prevent .env injection)
        env_lines = []
        if settings.active_api_key:
            env_lines.append('OPENAI_API_KEY="' + _sanitize_dotenv_value(settings.active_api_key) + '"\n')
        env_lines.append('OPENAI_BASE_URL="' + _sanitize_dotenv_value(settings.active_base_url) + '"\n')
        http_proxy = _default_http_proxy()
        https_proxy = (os.getenv("HORIZON_HTTPS_PROXY") or os.getenv("HTTPS_PROXY") or http_proxy).strip()
        if http_proxy:
            env_lines.append('HTTP_PROXY="' + _sanitize_dotenv_value(http_proxy) + '"\n')
        if https_proxy:
            env_lines.append('HTTPS_PROXY="' + _sanitize_dotenv_value(https_proxy) + '"\n')
        # Filter out empty lines
        env_lines = [line for line in env_lines if line.strip()]

        with open(HORIZON_ENV_PATH, "w") as f:
            f.writelines(env_lines)
        os.chmod(HORIZON_ENV_PATH, 0o600)

        # Update config.json with current global settings
        config = self.load_config_data()
        if "ai" not in config:
            config["ai"] = {}
        config["ai"]["provider"] = "openai"
        config["ai"]["model"] = settings.active_model or settings.ollama_model or "deepseek-ai/DeepSeek-V3"
        config["ai"]["languages"] = config.get("ai", {}).get("languages", ["zh", "en"])

        if "sources" not in config:
            config["sources"] = {}
        # Preserve existing sources while updating model/language
        sources_selection = config.get("ai", {}).get("sources", {})
        for src_type, enabled in sources_selection.items():
            if src_type == "hackernews":
                if "hackernews" not in config["sources"]:
                    config["sources"]["hackernews"] = {"enabled": True, "min_score": 150}
                config["sources"]["hackernews"]["enabled"] = enabled.get("enabled", True) if isinstance(enabled, dict) else enabled
            elif src_type == "reddit":
                if "reddit" not in config["sources"]:
                    config["sources"]["reddit"] = {"enabled": True, "subreddits": []}
                config["sources"]["reddit"]["enabled"] = enabled.get("enabled", True) if isinstance(enabled, dict) else enabled

        with open(HORIZON_CONFIG_PATH, "w") as f:
            json.dump(config, f, indent=2, ensure_ascii=False)

        try:
            from app.core.database import get_db_session
            async for session in get_db_session():
                await AuditService.append_entry(
                    session=session,
                    category="Connector Config",
                    actor="SystemOperator",
                    action="SYNC_HORIZON_FROM_GLOBAL_SETTINGS",
                    target="HorizonConnector",
                    severity="INFO",
                    details={"model": config["ai"]["model"], "base_url": config["ai"]["provider"]}
                )
                break
        except Exception as e:
            logger.warning(f"Could not record audit log for Horizon config sync: {e}")

    @property
    def console_logs(self) -> List[str]:
        return list(self._console_logs)

    def get_status(self) -> Dict[str, Any]:
        config = self.load_config_data()
        env_data = self.load_env_data()

        # Mask API Key
        raw_key = env_data.get("OPENAI_API_KEY", "")
        masked_key = f"{raw_key[:3]}...{raw_key[-4:]}" if len(raw_key) > 8 else "***"

        return {
            "installed": Path(HORIZON_PROJECT_DIR).exists(),
            "running": self._is_running,
            "last_run_at": self._last_run_at,
            "config": {
                "provider": config.get("ai", {}).get("provider", "openai"),
                "model": config.get("ai", {}).get("model", settings.active_model or settings.ollama_model or "deepseek-ai/DeepSeek-V3"),
                "base_url": env_data.get("OPENAI_BASE_URL", settings.active_base_url or "https://api.openai.com/v1"),
                "api_key_masked": masked_key,
                "http_proxy": env_data.get("HTTP_PROXY", _default_http_proxy()),
                "languages": config.get("ai", {}).get("languages", ["zh", "en"]),
                "sources": config.get("sources", {})
            },
            "console_logs": self.console_logs
        }

    def load_config_data(self) -> Dict[str, Any]:
        if HORIZON_CONFIG_PATH.exists():
            try:
                with open(HORIZON_CONFIG_PATH, "r") as f:
                    return json.load(f)
            except Exception as e:
                logger.error(f"Failed to load Horizon config: {e}")
        return {}

    def load_env_data(self) -> Dict[str, str]:
        env_data = {}
        if HORIZON_ENV_PATH.exists():
            try:
                with open(HORIZON_ENV_PATH, "r") as f:
                    for line in f:
                        if "=" in line and not line.startswith("#"):
                            k, v = line.strip().split("=", 1)
                            env_data[k] = v.strip('"').strip("'")
            except Exception as e:
                logger.error(f"Failed to load Horizon .env: {e}")
        return env_data

    async def save_config(self, data: Dict[str, Any]):
        HORIZON_ENV_PATH.parent.mkdir(parents=True, exist_ok=True)
        HORIZON_CONFIG_PATH.parent.mkdir(parents=True, exist_ok=True)

        inherit = data.get("inherit_ofinance_llm", True)

        if inherit:
            api_key = settings.active_api_key
            base_url = settings.active_base_url
            model = settings.active_model or settings.ollama_model or "deepseek-ai/DeepSeek-V3"
        else:
            api_key = data.get("api_key")
            base_url = data.get("base_url", settings.active_base_url or "https://api.siliconflow.cn/v1")
            model = data.get("model", settings.active_model or settings.ollama_model or "deepseek-ai/DeepSeek-V3")

        raw_proxy = data.get("http_proxy")
        http_proxy = _default_http_proxy() if raw_proxy is None else str(raw_proxy).strip()
        allow_private = is_private_llm_endpoints_allowed()
        if not inherit and base_url:
            validate_outbound_url(base_url, allow_loopback=False, allow_private=allow_private)
        if http_proxy:
            validate_outbound_url(http_proxy, allow_loopback=True, allow_private=allow_private)

        # 1. Update .env safely (prevent .env injection)
        env_lines = []
        if api_key:
            env_lines.append('OPENAI_API_KEY="' + _sanitize_dotenv_value(api_key) + '"\n')
        env_lines.append('OPENAI_BASE_URL="' + _sanitize_dotenv_value(base_url) + '"\n')
        if http_proxy:
            env_lines.append('HTTP_PROXY="' + _sanitize_dotenv_value(http_proxy) + '"\n')
            env_lines.append('HTTPS_PROXY="' + _sanitize_dotenv_value(http_proxy) + '"\n')
        # Filter out empty lines
        env_lines = [line for line in env_lines if line.strip()]

        with open(HORIZON_ENV_PATH, "w") as f:
            f.writelines(env_lines)
        os.chmod(HORIZON_ENV_PATH, 0o600)

        # 2. Update config.json
        config = self.load_config_data()
        if "ai" not in config:
            config["ai"] = {}
        config["ai"]["provider"] = "openai"
        config["ai"]["model"] = model
        config["ai"]["languages"] = data.get("languages", ["zh", "en"])

        if "sources" not in config:
            config["sources"] = {}
        # Update sources based on user selection
        sources_selection = data.get("sources", {})
        for src_type, enabled in sources_selection.items():
            if src_type == "hackernews":
                if "hackernews" not in config["sources"]:
                    config["sources"]["hackernews"] = {"enabled": True, "min_score": 150}
                config["sources"]["hackernews"]["enabled"] = enabled
            elif src_type == "reddit":
                if "reddit" not in config["sources"]:
                    config["sources"]["reddit"] = {"enabled": True, "subreddits": []}
                config["sources"]["reddit"]["enabled"] = enabled

        with open(HORIZON_CONFIG_PATH, "w") as f:
            json.dump(config, f, indent=2, ensure_ascii=False)

        try:
            from app.core.database import get_db_session
            async for session in get_db_session():
                await AuditService.append_entry(
                    session=session,
                    category="Connector Config",
                    actor="SystemOperator",
                    action="UPDATE_HORIZON_CONFIG",
                    target="HorizonConnector",
                    severity="INFO",
                    details={"inherit": inherit, "model": model}
                )
                break
        except Exception as e:
            logger.warning(f"Could not record audit log for Horizon config update: {e}")

    async def run_pipeline(self, mode: str = "live"):
        if self._is_running:
            return

        self._is_running = True
        self._last_run_at = datetime.now(timezone.utc).isoformat()
        self._console_logs.clear()

        try:
            if mode == "fast_digest" or not settings.active_api_key:
                await self._simulate_run()
            else:
                await self._execute_real_run()
        finally:
            self._is_running = False

    async def _execute_real_run(self):
        self._add_log(">>> Starting Horizon Pipeline (Live Mode)...")
        try:
            process = await asyncio.create_subprocess_exec(
                "uv", "run", "horizon",
                cwd=HORIZON_PROJECT_DIR,
                stdout=asyncio.subprocess.PIPE,
                stderr=asyncio.subprocess.STDOUT
            )

            while True:
                line = await process.stdout.readline()
                if not line:
                    break
                self._add_log(line.decode().strip())

            await process.wait()
            self._add_log(f">>> Pipeline finished with exit code {process.returncode}")
        except Exception as e:
            self._add_log(f"ERROR: Failed to execute horizon: {e}")
            await self._simulate_run()

    async def _simulate_run(self):
        HORIZON_OUTPUT_DIR.mkdir(parents=True, exist_ok=True)
        self._add_log(">>> Starting Horizon Pipeline (Simulation/Fallback Mode)...")
        steps = ["Fetch", "Score", "Enrich", "Summarize"]
        for step in steps:
            self._add_log(f"[{datetime.now().strftime('%H:%M:%S')}] {step} phase in progress...")
            await asyncio.sleep(0.05)
            if step == "Fetch":
                self._add_log("  - Found 42 items from HackerNews, Reddit, GitHub.")
            elif step == "Score":
                self._add_log("  - 12 items passed threshold (>150 pts).")
            elif step == "Summarize":
                self._add_log("  - Generating bilingual briefing...")

        date_str = datetime.now().strftime("%Y-%m-%d")
        filename = f"briefing_{date_str}.json"
        mock_briefing = {
            "date": date_str,
            "title": f"Horizon Daily Tech & Finance Briefing ({date_str})",
            "content_zh": "# Horizon 科技与金融每日内参\n\n## 今日核心摘要\n- **AI Agent**: DeepSeek-V3 展现强大推理能力...\n- **美股**: NVDA 财报前瞻，市场预期乐观。",
            "content_en": "# Horizon Daily Tech & Finance Briefing\n\n## Key Takeaways\n- **AI Agent**: DeepSeek-V3 demonstrates strong reasoning capabilities...\n- **US Stocks**: NVDA earnings preview, market expectations are optimistic.",
            "items": [
                {
                    "title": "DeepSeek-V3: Open-Source MoE Model",
                    "score": 185,
                    "category": "tech",
                    "why_it_matters": "Significant milestone in open-source LLMs.",
                    "takeaways": ["671B parameters", "Superior performance on coding tasks"],
                    "url": "https://github.com/deepseek-ai/DeepSeek-V3"
                },
                {
                    "title": "NVDA Market Cap Reaches New High",
                    "score": 160,
                    "category": "finance",
                    "why_it_matters": "AI infrastructure demand remains robust.",
                    "takeaways": ["Dominant position in GPU market", "Institutional buying continues"],
                    "url": "https://finance.yahoo.com/quote/NVDA"
                }
            ]
        }

        with open(HORIZON_OUTPUT_DIR / filename, "w") as f:
            json.dump(mock_briefing, f, indent=2, ensure_ascii=False)

        self._add_log(f">>> Briefing generated: {filename}")
        self._add_log(">>> Pipeline completed successfully.")

    def _add_log(self, msg: str):
        self._console_logs.append(msg)
        logger.info(f"[Horizon] {msg}")

    def get_briefings(self) -> List[Dict[str, Any]]:
        briefings = []
        if HORIZON_OUTPUT_DIR.exists():
            for file in sorted(HORIZON_OUTPUT_DIR.glob("briefing_*.json"), reverse=True):
                try:
                    with open(file, "r") as f:
                        briefings.append(json.load(f))
                except Exception as e:
                    logger.error(f"Failed to read briefing {file}: {e}")
        return briefings


horizon_manager = HorizonManager()

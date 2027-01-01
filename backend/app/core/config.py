"""
O-Finance Core Application Configuration
Built with pydantic-settings for strict environment variable parsing,
type validation, and secrets isolation.
"""

import base64
import hashlib
import hmac
import json
import os
import secrets
import sys
from pathlib import Path
from typing import List, Literal, Optional
from pydantic import Field, PrivateAttr, field_validator
from pydantic_settings import BaseSettings, SettingsConfigDict

_DEFAULT_VAULT_DIR = Path(__file__).parent.parent.parent


def get_vault_dir() -> Path:
    """Returns persistent directory for vault key, LLM vault, and local API token."""
    configured = os.getenv("OFINANCE_VAULT_DIR", "").strip()
    if configured:
        return Path(configured).expanduser()
    return _DEFAULT_VAULT_DIR


def get_api_token_path() -> Path:
    return get_vault_dir() / ".ofinance_api_token"


def get_vault_key_path() -> Path:
    return get_vault_dir() / ".ofinance_vault.key"


def get_llm_vault_path() -> Path:
    return get_vault_dir() / ".ofinance_llm_vault.json"


# Backward-compatible module constants resolved at import time
LOCAL_API_TOKEN_PATH = get_api_token_path()
LOCAL_VAULT_KEY_PATH = get_vault_key_path()
LOCAL_LLM_VAULT_PATH = get_llm_vault_path()


def _get_or_create_vault_key(key_path: Optional[Path] = None) -> bytes:
    resolved_path = key_path or get_vault_key_path()
    if resolved_path.exists():
        try:
            raw = resolved_path.read_text(encoding="utf-8").strip()
            if raw:
                return hashlib.sha256(raw.encode("utf-8")).digest()
        except Exception:
            pass
    raw_secret = secrets.token_urlsafe(32)
    try:
        resolved_path.parent.mkdir(parents=True, exist_ok=True)
        with open(resolved_path, "w", encoding="utf-8") as f:
            f.write(raw_secret)
        os.chmod(resolved_path, 0o600)
    except Exception:
        pass
    return hashlib.sha256(raw_secret.encode("utf-8")).digest()


def _xor_ctr_stream(data: bytes, enc_key: bytes, nonce: bytes) -> bytes:
    out = bytearray(len(data))
    counter = 0
    offset = 0
    while offset < len(data):
        block = hashlib.sha256(enc_key + nonce + counter.to_bytes(4, "big")).digest()
        chunk = data[offset : offset + len(block)]
        for i, b in enumerate(chunk):
            out[offset + i] = b ^ block[i]
        offset += len(block)
        counter += 1
    return bytes(out)


def encrypt_vault_payload(payload: dict, key_path: Optional[Path] = None) -> dict:
    resolved_key_path = key_path or get_vault_key_path()
    master_key = _get_or_create_vault_key(resolved_key_path)
    enc_key = hashlib.sha256(b"enc:" + master_key).digest()
    mac_key = hashlib.sha256(b"mac:" + master_key).digest()
    nonce = secrets.token_bytes(16)
    plaintext = json.dumps(payload, separators=(",", ":")).encode("utf-8")
    ciphertext = _xor_ctr_stream(plaintext, enc_key, nonce)
    tag = hmac.new(mac_key, nonce + ciphertext, hashlib.sha256).digest()
    return {
        "v": 2,
        "alg": "SHA256-CTR-HMAC",
        "nonce": base64.b64encode(nonce).decode("ascii"),
        "ciphertext": base64.b64encode(ciphertext).decode("ascii"),
        "mac": base64.b64encode(tag).decode("ascii"),
    }


def decrypt_vault_payload(blob: dict, key_path: Optional[Path] = None) -> dict:
    if not isinstance(blob, dict):
        return {}
    if blob.get("v") != 2 or "ciphertext" not in blob:
        # Legacy plaintext fallback compatibility
        return blob
    resolved_key_path = key_path or get_vault_key_path()
    if not resolved_key_path.exists():
        legacy_key_path = _DEFAULT_VAULT_DIR / ".ofinance_vault.key"
        if key_path is None and legacy_key_path.exists():
            resolved_key_path = legacy_key_path
        else:
            return {}
    master_key = _get_or_create_vault_key(resolved_key_path)
    enc_key = hashlib.sha256(b"enc:" + master_key).digest()
    mac_key = hashlib.sha256(b"mac:" + master_key).digest()
    nonce = base64.b64decode(blob["nonce"])
    ciphertext = base64.b64decode(blob["ciphertext"])
    expected_mac = hmac.new(mac_key, nonce + ciphertext, hashlib.sha256).digest()
    provided_mac = base64.b64decode(blob["mac"])
    if not hmac.compare_digest(expected_mac, provided_mac):
        raise ValueError("Vault integrity MAC verification failed")
    plaintext = _xor_ctr_stream(ciphertext, enc_key, nonce)
    return json.loads(plaintext.decode("utf-8"))


class Settings(BaseSettings):
    """
    Central settings for O-Finance Python FastAPI backend.
    Enforces strict security boundary: Secrets are never returned to clients
    or written to log output.
    """

    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        extra="ignore",
    )

    # Application Runtime
    app_env: Literal["development", "production", "test", "desktop"] = Field(
        default="development",
        alias="APP_ENV",
    )
    app_host: str = Field(default="127.0.0.1", alias="APP_HOST")
    app_port: int = Field(default=8000, alias="APP_PORT")
    log_level: str = Field(default="INFO", alias="LOG_LEVEL")

    # API Authentication & Integrity Secrets
    api_auth_token: Optional[str] = Field(
        default=None,
        alias="OFINANCE_API_TOKEN",
    )
    require_api_auth: bool = Field(
        default=True,
        alias="OFINANCE_REQUIRE_AUTH",
    )
    snapshot_signing_secret: Optional[str] = Field(
        default=None,
        alias="OFINANCE_SNAPSHOT_SECRET",
    )
    csv_import_trust_client_confidence: bool = Field(
        default=False,
        alias="CSV_IMPORT_TRUST_CLIENT_CONFIDENCE",
    )

    _ephemeral_api_token: Optional[str] = PrivateAttr(default=None)
    _ephemeral_snapshot_secret: Optional[str] = PrivateAttr(default=None)

    # CORS
    cors_origins_raw: str = Field(
        default="http://localhost:3000,http://127.0.0.1:3000",
        alias="CORS_ORIGINS",
    )

    # Database (SQLAlchemy 2.x + psycopg 3)
    # Default to an explicit empty string when unconfigured
    database_url: Optional[str] = Field(
        default=None,
        alias="DATABASE_URL",
    )

    # Dual-Engine Database Fallback Configuration
    use_sqlite_fallback: bool = Field(
        default=False,
        alias="USE_SQLITE_FALLBACK",
    )
    sqlite_db_path: str = Field(
        default="./data/ofinance.db",
        alias="SQLITE_DB_PATH",
    )

    # AI Model Provider Configuration
    llm_provider: str = Field(
        default="openai_compatible",
        alias="LLM_PROVIDER",
    )
    llm_base_url: str = Field(
        default="https://api.openai.com/v1",
        alias="LLM_BASE_URL",
    )
    llm_api_key: Optional[str] = Field(
        default=None,
        alias="LLM_API_KEY",
    )
    llm_model: Optional[str] = Field(
        default=None,
        alias="LLM_MODEL",
    )
    gemini_model: str = Field(
        default="gemini-2.5-pro",
        alias="GEMINI_MODEL",
    )
    gemini_api_key: Optional[str] = Field(
        default=None,
        alias="GEMINI_API_KEY",
    )
    ollama_base_url: str = Field(
        default="http://127.0.0.1:11434",
        alias="OLLAMA_BASE_URL",
    )
    ollama_model: str = Field(
        default="deepseek-r1:8b",
        alias="OLLAMA_MODEL",
    )

    # Custom Model Rotation
    custom_model_order: Optional[str] = Field(
        default=None,
        alias="CUSTOM_MODEL_ORDER",
    )
    model_rotation_enabled: bool = Field(
        default=False,
        alias="MODEL_ROTATION_ENABLED",
    )

    # Budgets & Limits
    assistant_daily_budget_usd: float = Field(
        default=25.0,
        alias="ASSISTANT_DAILY_BUDGET_USD",
    )
    assistant_max_steps_per_run: int = Field(
        default=8,
        alias="ASSISTANT_MAX_STEPS_PER_RUN",
    )

    # External Paths & Connectors
    beancount_file_path: str = Field(
        default="ledger/main.beancount",
        alias="BEANCOUNT_FILE_PATH",
    )
    fava_server_url: str = Field(
        default="http://127.0.0.1:5000",
        alias="FAVA_SERVER_URL",
    )
    daily_analysis_api_url: str = Field(
        default="http://127.0.0.1:8090/api/v1/reports",
        alias="DAILY_ANALYSIS_API_URL",
    )

    @property
    def cors_origins(self) -> List[str]:
        return [origin.strip() for origin in self.cors_origins_raw.split(",") if origin.strip()]

    @property
    def active_api_key(self) -> str:
        """Returns llm_api_key if set, fallback to gemini_api_key, or empty string."""
        if self.llm_api_key and self.llm_api_key.strip():
            return self.llm_api_key.strip()
        if self.gemini_api_key and self.gemini_api_key.strip():
            return self.gemini_api_key.strip()
        return ""

    @property
    def active_model(self) -> str:
        """Returns llm_model if set, fallback to gemini_model or ollama_model."""
        if self.llm_model and self.llm_model.strip():
            return self.llm_model.strip()
        prov = (self.llm_provider or "").lower()
        if "ollama" in prov:
            return self.ollama_model
        return self.gemini_model

    @property
    def active_base_url(self) -> str:
        """Returns effective base URL depending on provider setting."""
        prov = (self.llm_provider or "").lower()
        if "ollama" in prov:
            return self.ollama_base_url
        if prov == "gemini":
            return "https://generativelanguage.googleapis.com"
        return self.llm_base_url or "https://api.openai.com/v1"

    @property
    def custom_model_order_list(self) -> Optional[List[str]]:
        """Parse custom_model_order JSON string into a list of model names."""
        if not self.custom_model_order:
            return None
        try:
            result = json.loads(self.custom_model_order)
            if isinstance(result, list):
                return result
        except (json.JSONDecodeError, TypeError):
            pass
        return None

    @property
    def is_gemini_key_configured(self) -> bool:
        """
        Returns True ONLY if active API key or GEMINI_API_KEY is non-empty.
        Does NOT imply model verification.
        """
        return bool(self.active_api_key)

    @property
    def is_database_configured(self) -> bool:
        """
        Returns True ONLY if DATABASE_URL is non-empty.
        """
        return bool(self.database_url and len(self.database_url.strip()) > 0)

    def get_effective_api_token(self) -> Optional[str]:
        """
        Returns configured OFINANCE_API_TOKEN (or OFINANCE_ACCESS_TOKEN fallback).
        In non-test environments, if unconfigured, generates and caches a random
        cryptographic token (persisted only to a 0600 local file).
        In test environment without OFINANCE_API_TOKEN/OFINANCE_ACCESS_TOKEN, returns None
        so legacy test fixtures work unless a test explicitly configures a token.
        """
        if self.api_auth_token and self.api_auth_token.strip():
            return self.api_auth_token.strip()
        access_token = os.getenv("OFINANCE_ACCESS_TOKEN", "").strip()
        if access_token:
            return access_token
        if self.app_env == "test":
            return None
        if self._ephemeral_api_token is None:
            token = secrets.token_urlsafe(32)
            self._ephemeral_api_token = token
            try:
                token_path = get_api_token_path()
                token_path.parent.mkdir(parents=True, exist_ok=True)
                with open(token_path, "w", encoding="utf-8") as f:
                    f.write(token)
                os.chmod(token_path, 0o600)
            except Exception:
                pass
        return self._ephemeral_api_token

    def get_snapshot_hmac_secret(self) -> bytes:
        """Returns secret key bytes used for signing/verifying portable snapshots."""
        if self.snapshot_signing_secret and self.snapshot_signing_secret.strip():
            return self.snapshot_signing_secret.strip().encode("utf-8")
        token = self.get_effective_api_token()
        if token:
            return token.encode("utf-8")
        if self._ephemeral_snapshot_secret is None:
            self._ephemeral_snapshot_secret = secrets.token_urlsafe(32)
        return self._ephemeral_snapshot_secret.encode("utf-8")

    @property
    def effective_database_url(self) -> str:
        """
        Returns the effective database URL based on configuration.
        If USE_SQLITE_FALLBACK is True and DATABASE_URL is not configured,
        returns the SQLite database URL (sqlite+aiosqlite:///...). Otherwise returns DATABASE_URL.
        """
        if self.use_sqlite_fallback and (not self.database_url or not self.database_url.strip()):
            path = self.sqlite_db_path
            if not path.startswith("sqlite"):
                return f"sqlite+aiosqlite:///{path}"
            return path
        return self.database_url or ""

    def persist_llm_config(self) -> None:
        """
        Persist LLM configuration to local vault file for desktop restart survival.
        Only writes in non-pytest environments.
        """
        if "pytest" in sys.modules:
            return
        
        vault_data = {
            "llm_provider": self.llm_provider,
            "llm_base_url": self.llm_base_url,
            "llm_model": self.llm_model,
            "llm_api_key": self.llm_api_key,
            "custom_model_order": self.custom_model_order,
            "model_rotation_enabled": self.model_rotation_enabled,
        }
        
        try:
            vault_path = get_llm_vault_path()
            vault_path.parent.mkdir(parents=True, exist_ok=True)
            encrypted_blob = encrypt_vault_payload(vault_data)
            with open(vault_path, "w", encoding="utf-8") as f:
                json.dump(encrypted_blob, f)
            os.chmod(vault_path, 0o600)
        except Exception:
            pass  # Silent fail for vault persistence

    @classmethod
    def load_llm_vault(cls) -> dict:
        """
        Load LLM configuration from local vault file.
        Only reads in non-pytest environments.
        """
        if "pytest" in sys.modules:
            return {}
        
        vault_path = get_llm_vault_path()
        if not vault_path.exists():
            legacy_vault_path = _DEFAULT_VAULT_DIR / ".ofinance_llm_vault.json"
            if legacy_vault_path.exists():
                vault_path = legacy_vault_path
            else:
                return {}
        
        try:
            with open(vault_path, "r", encoding="utf-8") as f:
                blob = json.load(f)
            return decrypt_vault_payload(blob)
        except Exception:
            return {}


# Global cached settings instance
settings = Settings()

# Load vault config on startup (non-pytest only)
if "pytest" not in sys.modules:
    vault_data = Settings.load_llm_vault()
    if vault_data:
        settings.llm_provider = vault_data.get("llm_provider", settings.llm_provider)
        settings.llm_base_url = vault_data.get("llm_base_url", settings.llm_base_url)
        settings.llm_model = vault_data.get("llm_model", settings.llm_model)
        settings.llm_api_key = vault_data.get("llm_api_key", settings.llm_api_key)
        settings.custom_model_order = vault_data.get("custom_model_order", settings.custom_model_order)
        settings.model_rotation_enabled = vault_data.get("model_rotation_enabled", settings.model_rotation_enabled)

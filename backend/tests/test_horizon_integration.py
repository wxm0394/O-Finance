from __future__ import annotations
import os
import json
import pytest
import stat
from pathlib import Path
from httpx import AsyncClient, ASGITransport
from app.main import app
from app.connectors.horizon_manager import horizon_manager

@pytest.mark.asyncio
async def test_horizon_config_isolation_and_masking(tmp_path, monkeypatch):
    # 1. Setup isolated Horizon directory
    horizon_dir = tmp_path / "Horizon"
    horizon_dir.mkdir()
    (horizon_dir / "data").mkdir()
    (horizon_dir / "output").mkdir()
    
    # Monkeypatch the project directory environment variable
    monkeypatch.setenv("HORIZON_PROJECT_DIR", str(horizon_dir))
    
    # Re-initialize paths in horizon_manager for this test
    import app.connectors.horizon_manager as hm
    monkeypatch.setattr(hm, "HORIZON_PROJECT_DIR", str(horizon_dir))
    monkeypatch.setattr(hm, "HORIZON_ENV_PATH", horizon_dir / ".env")
    monkeypatch.setattr(hm, "HORIZON_CONFIG_PATH", horizon_dir / "data" / "config.json")
    monkeypatch.setattr(hm, "HORIZON_OUTPUT_DIR", horizon_dir / "output")

    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as ac:
        # 2. Test POST /api/v1/horizon/config
        test_payload = {
            "inherit_ofinance_llm": False,
            "api_key": "sk-test-secret-key-12345678",
            "base_url": "https://api.test.ai/v1",
            "model": "test-model-v1",
            "http_proxy": "http://127.0.0.1:8888",
            "languages": ["zh"],
            "sources": {"hackernews": True}
        }
        
        response = await ac.post("/api/v1/horizon/config", json=test_payload)
        assert response.status_code == 200
        data = response.json()
        
        # Verify masking
        assert "api_key_masked" in data["config"]
        assert data["config"]["api_key_masked"] == "sk-...5678"
        assert "sk-test-secret-key-12345678" not in str(data)
        
        # Verify file creation and permissions
        env_path = horizon_dir / ".env"
        assert env_path.exists()
        mode = os.stat(env_path).st_mode
        assert stat.S_IMODE(mode) == 0o600
        
        with open(env_path, "r") as f:
            env_content = f.read()
            assert 'OPENAI_API_KEY="sk-test-secret-key-12345678"' in env_content
            assert 'HTTP_PROXY="http://127.0.0.1:8888"' in env_content
            
        config_path = horizon_dir / "data" / "config.json"
        assert config_path.exists()
        with open(config_path, "r") as f:
            config_data = json.load(f)
            assert config_data["ai"]["model"] == "test-model-v1"
            assert config_data["ai"]["languages"] == ["zh"]
            assert config_data["sources"]["hackernews"]["enabled"] is True

@pytest.mark.asyncio
async def test_horizon_run_and_briefings(tmp_path, monkeypatch):
    horizon_dir = tmp_path / "Horizon"
    horizon_dir.mkdir()
    (horizon_dir / "data").mkdir()
    (horizon_dir / "output").mkdir()
    
    import app.connectors.horizon_manager as hm
    monkeypatch.setattr(hm, "HORIZON_PROJECT_DIR", str(horizon_dir))
    monkeypatch.setattr(hm, "HORIZON_ENV_PATH", horizon_dir / ".env")
    monkeypatch.setattr(hm, "HORIZON_CONFIG_PATH", horizon_dir / "data" / "config.json")
    monkeypatch.setattr(hm, "HORIZON_OUTPUT_DIR", horizon_dir / "output")

    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as ac:
        # 1. Test POST /api/v1/horizon/run (Simulation mode)
        response = await ac.post("/api/v1/horizon/run", json={"mode": "fast_digest"})
        assert response.status_code == 200
        data = response.json()
        
        assert "status" in data
        assert "console_logs" in data
        assert len(data["console_logs"]) > 0
        assert any("Pipeline completed" in log for log in data["console_logs"])
        assert data["latest_briefing"]["title"].startswith("Horizon Daily")
        
        # 2. Test GET /api/v1/horizon/briefings
        response = await ac.get("/api/v1/horizon/briefings")
        assert response.status_code == 200
        briefings = response.json()
        assert len(briefings) >= 1
        assert briefings[0]["items"][0]["category"] in ["tech", "finance"]
        assert "content_zh" in briefings[0]
        assert "content_en" in briefings[0]

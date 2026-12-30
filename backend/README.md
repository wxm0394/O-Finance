# O-Finance Backend — Private Financial OS Core

Phase 2.1 Backend Foundation for O-Finance. This service provides the local Python backend infrastructure powering the unified `OFinanceAssistant`, multi-institution financial account ledgering, and future Beancount plain-text double-entry bookkeeping.

---

## 1. Tech Stack

- **Python**: 3.12+ (compatible with 3.10+)
- **Web Framework**: FastAPI 0.115+
- **Validation & Configuration**: Pydantic v2 + pydantic-settings
- **ORM & Database Engine**: SQLAlchemy 2.x (Async) + psycopg 3
- **Database Migrations**: Alembic
- **Primary Database**: PostgreSQL (transactions, accounts, approval workflows, audit logs)
- **Future Analytics Engine**: DuckDB + Parquet (planned for P2.2)
- **Future General Ledger Core**: Beancount (planned for P2.2)
- **Testing Framework**: pytest + pytest-asyncio + httpx

---

## 2. Architecture

```text
backend/
├── app/
│   ├── main.py                     # FastAPI entry point, lifespan management, CORS & global routes
│   ├── core/                       # Core configuration & foundational infrastructure
│   │   ├── config.py               # pydantic-settings config loader & credential isolation
│   │   ├── database.py             # SQLAlchemy 2.x async engine, session factory & live probes
│   │   └── security.py             # 10 financial security invariants & write-operation guards
│   ├── api/
│   │   └── v1/
│   │       ├── router.py           # v1 route aggregator (/api/v1/...)
│   │       └── assistant.py        # Assistant endpoints (/status, /config, /run)
│   ├── schemas/                    # Pydantic v2 request/response DTOs (snake_case)
│   │   ├── assistant.py            # 6 Task Modes & DTOs
│   │   └── health.py               # Fine-grained subsystem health DTOs
│   ├── models/                     # SQLAlchemy 2.x ORM models (PostgreSQL)
│   │   ├── base.py                 # Base model & TimestampMixin
│   │   ├── account.py              # Financial accounts table (financial_accounts)
│   │   ├── transaction.py          # Transaction records table (transaction_records)
│   │   ├── approval.py             # Human approval workflow table (approval_tasks)
│   │   └── audit.py                # Security audit log table (audit_logs)
│   ├── services/                   # Business logic services
│   │   ├── approval_service.py     # DB approval validation, single-use anti-replay & matching
│   │   ├── assistant_service.py    # Assistant configuration & contract execution
│   │   ├── audit_service.py        # Automated SHA-256 audit hash chaining & full-chain verification
│   │   └── health_service.py       # Live PostgreSQL, Gemini & Ollama probe logic
│   ├── assistant/                  # Future unified Assistant Runtime (Pydantic AI)
│   │   └── runtime.py              # OFinanceAssistantRuntime architecture scaffold
│   └── ledger/                     # Future Beancount double-entry integration
│       └── beancount_bridge.py     # Beancount bridge scaffold
├── migrations/                     # Alembic migration scripts
│   ├── env.py                      # Async migration runner
│   └── versions/
│       └── 001_initial_schema.py   # Initial schema migration
├── tests/                          # Complete test suite
│   ├── conftest.py                 # ASGI test client & environment variable isolation
│   ├── test_health.py              # Health check & subsystem decoupling tests
│   ├── test_assistant_status.py    # Assistant status & 6-mode compliance verification
│   ├── test_assistant_config.py    # API key non-leakage tests
│   ├── test_assistant_run.py       # Run contract & invalid Task Mode rejection tests
│   ├── test_database.py            # Honest status reporting when DB is disconnected
│   └── test_security.py            # Default-deny allowlist, mode isolation & audit hash chain tests
├── .env.example                    # Environment variable template (never contains real secrets)
├── alembic.ini                     # Alembic configuration
├── pyproject.toml                  # Project dependencies & toolchain config
├── requirements.txt                # pip dependency manifest
└── README.md                       # Documentation
```

---

## 3. Local Setup & Startup

### 3.1 Create a Python Virtual Environment

```bash
cd backend

# Create venv using Python 3.12 (or 3.10+)
python3 -m venv venv

# Activate virtual environment (Linux / macOS)
source venv/bin/activate

# Activate virtual environment (Windows PowerShell)
# .\venv\Scripts\Activate.ps1
```

### 3.2 Install Dependencies

```bash
pip install --upgrade pip
pip install -r requirements.txt
# Or install in editable mode:
# pip install -e .
```

### 3.3 Configuration File

Copy `.env.example` to `.env`:

```bash
cp .env.example .env
```

Configure `.env` as needed:

```bash
APP_ENV=development
APP_HOST=127.0.0.1
APP_PORT=8000
LOG_LEVEL=INFO

# Database connection (local PostgreSQL)
DATABASE_URL=postgresql+psycopg://postgres:postgres@localhost:5432/ofinance_db

# Gemini API Key (Python backend only; strictly forbidden in frontend)
GEMINI_API_KEY=your_gemini_api_key_here
LLM_PROVIDER=Gemini
GEMINI_MODEL=gemini-2.5-flash
```

### 3.4 Run Database Migrations (Alembic)

Ensure PostgreSQL is running and the target database exists, then run:

```bash
alembic upgrade head
```

### 3.5 Start the FastAPI Development Server

```bash
uvicorn app.main:app --host 127.0.0.1 --port 8000 --reload
```

Available endpoints after startup:
- **API Root**: [http://127.0.0.1:8000/](http://127.0.0.1:8000/)
- **Swagger UI Interactive Docs**: [http://127.0.0.1:8000/docs](http://127.0.0.1:8000/docs)
- **ReDoc Documentation**: [http://127.0.0.1:8000/redoc](http://127.0.0.1:8000/redoc)
- **Health Check Probe**: [http://127.0.0.1:8000/healthz](http://127.0.0.1:8000/healthz)

---

## 4. Running Automated Tests

```bash
pytest -v
```

Test coverage:
- `test_health.py`: Verifies API liveness, subsystem decoupling, and honest reporting when the database is unconfigured.
- `test_assistant_status.py`: Verifies the single `OFinanceAssistant` instance and compliance across all 6 task modes.
- `test_assistant_config.py`: Guarantees `GEMINI_API_KEY` never leaks into frontend responses.
- `test_assistant_run.py`: Verifies request validation, blocks unauthorized task modes, and returns the `scaffold_not_implemented` contract state.
- `test_database.py`: Verifies database probe logic and prevents false-positive connectivity claims.
- `test_security.py`: Verifies default-deny enforcement, 6-mode isolation, human approval gating, and tamper-evident SHA-256 audit log hashing.

---

## 5. API Endpoints

| Method | Path | Description | Status / Behavior |
| :--- | :--- | :--- | :--- |
| `GET` | `/healthz` | System health check | Reports API liveness, PostgreSQL connectivity, Gemini key configuration, and model reachability independently |
| `GET` | `/` | API root | Returns system version and canonical entry links |
| `GET` | `/api/v1/assistant/status` | Assistant runtime status | Includes all 6 Task Modes, budget, and invocation telemetry |
| `GET` | `/api/v1/assistant/config` | Assistant model config | Returns model name and context settings; **strictly excludes API keys** |
| `POST` | `/api/v1/assistant/run` | Submit Assistant analysis job | Strictly validates Task Mode; in P2.1 explicitly returns `scaffold_not_implemented` without fabricating execution |

---

## 6. Security Invariants & Threat Model

1. **Default-Deny Permission Gateway**: Only tools explicitly allowlisted for the active Task Mode may execute; all unrecognized actions are rejected.
2. **Credential Isolation**: `GEMINI_API_KEY` is loaded exclusively in the Python backend environment—never exposed to the frontend and never written to logs.
3. **Read-Only Connectors & Permanent Outflow Block**: Bank and brokerage connectors must remain strictly `Read-Only`. Transfers, withdrawals, order placement, and direct trading are permanently blocked at the architectural level (`is_permanently_blocked=True`) and cannot be bypassed by any human approval.
4. **Database-Authoritative Approval Verification (P2.1.2)**: `SecurityGuard` never trusts caller-supplied approval flags. Every sensitive write operation must supply an `approval_task_id` verified by `ApprovalService` against PostgreSQL, strictly matching `task_mode`, `action`, `target`, and `payload_hash`.
5. **Single-Use Anti-Replay**: Once an approval record is consumed for execution, it is marked `is_consumed=True` and cannot be reused; expired approvals are rejected.
6. **Automated Audit Hash Chain (P2.1.2)**: `AuditService.append_entry()` acquires an exclusive lock inside the transaction to read the previous record's `verification_hash` as `prev_hash`, computes the new SHA-256 hash automatically to prevent forks, and supports full-chain validation via `verify_database_chain`.
7. **Audit Security Boundary Disclosure**: SQLAlchemy ORM event listeners block `UPDATE` and `DELETE` only at the application ORM layer; raw SQL or database superusers can bypass the ORM. Production deployments must enforce least privilege (`REVOKE UPDATE, DELETE ON audit_logs FROM ofinance_app_user`) and database-level triggers. Plain SHA-256 provides tamper-evidence rather than physical WORM storage.
8. **Honest Probes**: Never fabricate healthy status when the database is unconfigured or unreachable; never fabricate model verification before a real probe executes (`reachable=False` until P2.2 live probes are wired).

# Stage 1: Build Vite React SPA Frontend (Node 22 + Bun lockfile, matching CI)
FROM node:22-alpine AS frontend-builder
WORKDIR /app
COPY --from=oven/bun:1-alpine /usr/local/bin/bun /usr/local/bin/bun
COPY package.json bun.lock ./
RUN bun install --frozen-lockfile
COPY . .
ARG VITE_DEMO_MODE=false
ARG VITE_API_BASE_URL=""
ENV VITE_DEMO_MODE=${VITE_DEMO_MODE} \
    VITE_API_BASE_URL=${VITE_API_BASE_URL}
RUN bun run build

# Stage 2: Hardened Full-Stack Production Container (Non-Root FastAPI + SPA)
FROM python:3.12-slim AS runner
WORKDIR /app

# Install runtime dependencies
RUN apt-get update && apt-get install -y --no-install-recommends \
    curl \
    libpq5 \
    && rm -rf /var/lib/apt/lists/*

# Create dedicated non-root user (UID 10001)
RUN groupadd --gid 10001 ofinance \
    && useradd --uid 10001 --gid ofinance --shell /usr/sbin/nologin --create-home ofinance

# Install Python backend dependencies
COPY backend/requirements.txt /app/backend/requirements.txt
RUN pip install --no-cache-dir -r /app/backend/requirements.txt

# Copy backend source code, Alembic migrations, canonical ledger, and built SPA to /app/dist
COPY backend/app /app/backend/app
COPY backend/pyproject.toml /app/backend/pyproject.toml
COPY backend/alembic.ini /app/backend/alembic.ini
COPY backend/migrations /app/backend/migrations
COPY ledger /app/ledger
COPY --from=frontend-builder /app/dist /app/dist

# Ensure writable data & ledger directories owned by non-root user
RUN mkdir -p /app/data/horizon /app/backend/logs \
    && chown -R ofinance:ofinance /app/ledger /app/data /app/backend

ENV PYTHONUNBUFFERED=1 \
    PYTHONPATH=/app/backend \
    APP_ENV=production \
    PORT=8000 \
    USE_SQLITE_FALLBACK=true \
    SQLITE_DB_PATH=/app/data/ofinance_portable.db \
    BEANCOUNT_FILE_PATH=/app/ledger/main.beancount \
    HORIZON_PROJECT_DIR=/app/data/horizon

USER 10001:10001

EXPOSE 8000

HEALTHCHECK --interval=30s --timeout=5s --start-period=15s --retries=3 \
    CMD curl -fsS http://127.0.0.1:${PORT:-8000}/healthz || exit 1

CMD ["sh", "-c", "exec uvicorn app.main:app --host 0.0.0.0 --port ${PORT:-8000}"]

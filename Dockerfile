# ── Stage 1: build the React frontend ──────────────────────────────
FROM node:20-slim AS frontend
WORKDIR /fe
COPY design/figma_make/package.json ./
RUN npm install --no-audit --no-fund
COPY design/figma_make/ ./
RUN npm run build

# ── Stage 2: Python backend that serves the API + built frontend ────
FROM python:3.12-slim
WORKDIR /app
ENV PYTHONUNBUFFERED=1

COPY backend/requirements.txt ./
RUN pip install --no-cache-dir -r requirements.txt gunicorn

COPY backend/ ./
COPY --from=frontend /fe/dist ./frontend
ENV FRONTEND_DIST=/app/frontend

# One worker keeps the in-memory auth-token store consistent; threads handle
# concurrency. Render provides $PORT.
CMD ["sh", "-c", "gunicorn app:app --workers 1 --threads 8 --timeout 60 --bind 0.0.0.0:${PORT:-5001}"]

#!/usr/bin/env bash
set -e

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$SCRIPT_DIR"

# ── Parse flags ───────────────────────────────────────────────────────────────
USE_AZURE=0
for arg in "$@"; do
  [[ "$arg" == "--azure" ]] && USE_AZURE=1
done

echo ""
echo "  Omnix LI — LinkedIn Growth System"
echo "  ==================================="
if [[ $USE_AZURE -eq 1 ]]; then
  echo "  LLM: Azure AI Foundry (Claude Sonnet 4.5)"
else
  echo "  LLM: Anthropic API (direct)"
fi
echo ""

# ── Check dependencies ────────────────────────────────────────────────────────
if ! command -v node &>/dev/null; then
  echo "  ERROR: Node.js is not installed." && exit 1
fi
if ! command -v docker &>/dev/null; then
  echo "  ERROR: Docker is not installed." && exit 1
fi
if [ ! -f .env ]; then
  echo "  ERROR: .env file not found. Copy .env.example and fill in your values." && exit 1
fi
if [[ $USE_AZURE -eq 1 && ! -f .env.azure ]]; then
  echo "  ERROR: .env.azure not found. Create it with your Azure AI Foundry credentials." && exit 1
fi
if [ ! -d node_modules ]; then
  echo "  Installing dependencies..."
  npm install --silent
fi

# ── Load Azure overrides if requested ─────────────────────────────────────────
if [[ $USE_AZURE -eq 1 ]]; then
  set -a
  source .env.azure
  set +a
fi

# ── Start database ────────────────────────────────────────────────────────────
echo "  Starting database..."
docker compose up -d postgres

echo "  Waiting for Postgres to be ready..."
until docker exec omnix_li_db pg_isready -U omnix -d omnix_li -q 2>/dev/null; do
  sleep 1
done
echo "  Database ready."
echo ""

# ── Start app ─────────────────────────────────────────────────────────────────
echo "  Starting app at http://localhost:${PORT:-3000}"
echo ""
npm run dev

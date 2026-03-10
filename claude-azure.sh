#!/usr/bin/env zsh
# Run Claude Code using Azure-hosted Sonnet 4.5 (Microsoft Foundry)
# Usage: ./claude-azure.sh [claude args...]

set -a
source "$(dirname "$0")/.env.claude"
set +a

exec claude "$@"

#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/../.."
ngrok_path=$(command -v ngrok)
origin=$(node --env-file=.env -p 'process.env.GITHUB_WEBHOOK_ORIGIN || ""')
if [[ ! "$origin" =~ ^https://[a-z0-9-]+\.ngrok-free\.(dev|app)$ ]]; then
  echo "Set GITHUB_WEBHOOK_ORIGIN to your ngrok development origin." >&2
  exit 1
fi
if systemctl --user is-active --quiet devopsai-ngrok; then
  echo "DevOpsAI tunnel already running"
  exit 0
fi
systemd-run --user --unit=devopsai-ngrok --collect "$ngrok_path" http http://127.0.0.1:4000 \
  --url="$origin" --inspect=false --traffic-policy-file="$PWD/infrastructure/ngrok/webhooks.yml"

#!/usr/bin/env bash
# Starts n8n and loads the LendLoop credential and workflows. Safe to re-run.
# The secret comes from the environment and is never written to the project:
#   read -rs LENDLOOP_WEBHOOK_SECRET && export LENDLOOP_WEBHOOK_SECRET
set -euo pipefail
cd "$(dirname "$0")/.."

: "${LENDLOOP_WEBHOOK_SECRET:?Set it to the same value as N8N_WEBHOOK_SECRET in Convex}"

docker compose up -d
for _ in $(seq 60); do
  curl -fs http://127.0.0.1:5678/healthz/readiness >/dev/null && break
  sleep 2
done

# Piped over stdin into memory-backed storage, imported (n8n encrypts it), removed.
node -e 'process.stdout.write(JSON.stringify([{
  id: "lendloopHmac0001", name: "LendLoop webhook HMAC", type: "crypto",
  data: { hmacSecret: process.env.LENDLOOP_WEBHOOK_SECRET },
}]))' | docker compose exec -T n8n sh -c '
  umask 077
  trap "rm -f /dev/shm/cred.json" EXIT
  cat > /dev/shm/cred.json
  n8n import:credentials --input=/dev/shm/cred.json'

docker compose exec -T n8n n8n import:workflow --separate --input=/workflows
for id in lendloopErrors01 lendloopNotify01 lendloopOverdue1; do
  docker compose exec -T n8n n8n publish:workflow --id="$id"
done

# Publishing from the CLI takes effect after a restart.
docker compose restart n8n
echo "Done. Open http://localhost:5678 to create your n8n account."

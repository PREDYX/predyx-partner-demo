#!/usr/bin/env bash
# Level 1 (partner test plan §1): the Docker bridge (nginx + bridge-auth + Redis + stub core),
# then the demo's e2e suite through it with real signatures.
# Usage: scripts/e2e-bridge-stub.sh [path-to-bridge-auth]   (default ../bridge-auth)
set -euo pipefail
BRIDGE_DIR="$(cd "${1:-../bridge-auth}" && pwd)"
DOCKER_DIR="$BRIDGE_DIR/deploy/docker"
cleanup() { (cd "$DOCKER_DIR" && docker compose --profile stub down -v >/dev/null 2>&1) || true; }
trap cleanup EXIT

(cd "$DOCKER_DIR" && docker compose --profile stub up -d --build --wait)
(cd "$DOCKER_DIR" && node smoke.ts)
# The smoke run spends the stub partner's write burst; let the bucket refill.
sleep 10
mkdir -p results
PREDYX_MODE=live E2E_LEVEL=stub \
PREDYX_BASE_URL="http://127.0.0.1:${BRIDGE_HOST_PORT:-8080}" \
PREDYX_KEY_ID=pk_00000000000000000000e001 \
PREDYX_PRIVATE_KEY_FILE="$DOCKER_DIR/secrets/partner-private.pem" \
E2E_JUNIT=results/e2e-stub.xml \
node e2e/run.ts

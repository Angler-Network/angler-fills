# The image mode: runs the image with docker. Sourced by system.sh, never run.

IMAGE_PORT=3000
BAD_IMAGE_PORT=3001
APP_CONTAINER=angler-fills-system
BAD_CONTAINER=angler-fills-system-bad
# The guard limit that the container gets as a variable: exactly this many requests must pass.
CONTAINER_GUARD_LIMIT=3
# The recommended memory limit of docs/deployment.md.
MEMORY_LIMIT_MIB=512
# An invalid value shaped like a secret: an RPC URL with a key in it, over http. The config requires https.
BAD_ENV_KEY=SOLANA_RPC_URL
BAD_ENV_SECRET=system-check-secret-9f3a7c21
BAD_ENV_VALUE=http://rpc.invalid/v1/$BAD_ENV_SECRET

cleanup_containers() {
  local code=$1
  command -v docker >/dev/null || return 0
  if [ "$code" -ne 0 ]; then
    for container in "$APP_CONTAINER" "$BAD_CONTAINER"; do
      echo "--- last log lines of $container"
      docker logs --tail 30 "$container" 2>&1 || true
    done
  fi
  docker rm -f "$APP_CONTAINER" "$BAD_CONTAINER" >/dev/null 2>&1 || true
}

# log_has <container> <text>: keeps the log in $logs, so that every later check reads one copy and no pipe can break.
log_has() {
  logs=$(docker logs "$1" 2>&1)
  grep -qF "$2" <<<"$logs"
}

is_healthy() { [ "$(docker inspect -f '{{.State.Health.Status}}' "$1" 2>/dev/null)" = healthy ]; }

# Memory of the container as docker stats prints it ("92.3MiB / 15.4GiB") in bytes.
container_memory_bytes() {
  local usage
  usage=$(docker stats --no-stream --format '{{.MemUsage}}' "$APP_CONTAINER")
  usage=${usage%% /*}
  numfmt --from=iec-i "${usage%B}"
}

check_memory() {
  local bytes limit=$((MEMORY_LIMIT_MIB * 1024 * 1024))
  bytes=$(container_memory_bytes)
  local mib=$((bytes / 1024 / 1024)) name="memory of the container after the checks"
  if [ "$bytes" -le "$limit" ]; then
    pass "$name: $mib MiB, at most $MEMORY_LIMIT_MIB MiB"
  else
    fail "$name" "$mib MiB, above the $MEMORY_LIMIT_MIB MiB of docs/deployment.md"
  fi
}

# An invalid required value must make /api/health answer 500 and the log name the key, never the value.
check_bad_environment() {
  local name="invalid $BAD_ENV_KEY" named="Invalid environment: $BAD_ENV_KEY"
  docker run -d --name "$BAD_CONTAINER" -p "127.0.0.1:$BAD_IMAGE_PORT:3000" -e "$BAD_ENV_KEY=$BAD_ENV_VALUE" "$IMAGE" >/dev/null
  BASE=http://127.0.0.1:$BAD_IMAGE_PORT
  if ! wait_for "$SERVER_WAIT_SECONDS" curl -s --max-time "$REQUEST_TIMEOUT_SECONDS" -o /dev/null "$BASE/api/health"; then
    fail "$name" "the container never answered"
    return
  fi
  http /api/health
  # The error is logged when the request is handled: read the log until it holds the line.
  wait_for "$LOG_WAIT_SECONDS" log_has "$BAD_CONTAINER" "$named" || true
  if [ "$STATUS" != 500 ]; then
    fail "$name" "/api/health answered $STATUS, expected 500"
  elif ! grep -qF "$named" <<<"$logs"; then
    fail "$name" "the log does not say '$named'"
  elif grep -qF "$BAD_ENV_SECRET" <<<"$logs"; then
    fail "$name" "the log prints the secret"
  elif grep -qF "$BAD_ENV_SECRET" "$BODY" "$HEAD"; then
    fail "$name" "the response prints the secret"
  else
    pass "$name: /api/health 500, the log names the key and not the secret"
  fi
}

check_image() {
  [ "${GITHUB_ACTIONS:-}" = true ] || die "image mode runs docker and is for GitHub-hosted runners only"
  IMAGE=$1
  GUARD_LIMIT=$CONTAINER_GUARD_LIMIT
  docker run -d --name "$APP_CONTAINER" -p "127.0.0.1:$IMAGE_PORT:3000" --health-interval 2s \
    -e "RATE_LIMIT_GUARD=$GUARD_LIMIT" "$IMAGE" >/dev/null
  if ! wait_for "$SERVER_WAIT_SECONDS" is_healthy "$APP_CONTAINER"; then
    die "the container is not healthy after ${SERVER_WAIT_SECONDS} s"
  fi
  pass "container healthy"
  EXPECT_COMMIT=${GITHUB_SHA:-} check_app "http://127.0.0.1:$IMAGE_PORT"
  check_memory
  check_bad_environment
}

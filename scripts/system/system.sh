#!/usr/bin/env bash
# System checks of the built app, from outside, with plain HTTP.
#
#   system.sh app <base-url>   Checks a running server in demo mode. Locally: `pnpm build && pnpm start`.
#   system.sh image <image>    Runs the image with docker, checks it, reads its memory, then starts it with an
#                              invalid value. GitHub-hosted runners only: it refuses to run anywhere else.
#
# The route handlers and their logic are tested in tests/integration. These checks prove that the built artifact
# starts, serves its pages and routes, limits requests and fails loudly on a bad environment.
set -euo pipefail

cd "$(dirname "${BASH_SOURCE[0]}")/../.."

REQUEST_TIMEOUT_SECONDS=20
SERVER_WAIT_SECONDS=90
LOG_WAIT_SECONDS=15
IMAGE_PORT=3000
BAD_IMAGE_PORT=3001
BAD_ENV_KEY=COINGECKO_PRO_BASE_URL
BAD_ENV_VALUE=not-a-url-system-check-marker
APP_CONTAINER=angler-fills-system
BAD_CONTAINER=angler-fills-system-bad

env_example() { grep -m1 "^$1=" .env.example | cut -d= -f2-; }

WALLET=$(jq -r .wallet.address fixtures/manifest.json)
SWAPS=$(jq -r .wallet.swaps fixtures/manifest.json)
TOKEN=$(env_example DEFAULT_TOKEN_MINT)
SOL=$(env_example SOL_MINT)
GUARD_LIMIT=$(env_example RATE_LIMIT_GUARD)
GUARD_PATH="/api/headline/guard"

WORK=$(mktemp -d)
BODY=$WORK/body
HEAD=$WORK/head
SUMMARY_ROWS=()
FAILED=0
declare -A HITS=()
BASE=""
STATUS=""

cleanup() {
  local code=$?
  rm -rf "$WORK"
  if [ "${GITHUB_ACTIONS:-}" = true ] && command -v docker >/dev/null; then
    if [ "$code" -ne 0 ]; then
      for container in "$APP_CONTAINER" "$BAD_CONTAINER"; do
        echo "--- last log lines of $container"
        docker logs --tail 30 "$container" 2>&1 || true
      done
    fi
    docker rm -f "$APP_CONTAINER" "$BAD_CONTAINER" >/dev/null 2>&1 || true
  fi
}
trap cleanup EXIT

die() {
  echo "system.sh: $*" >&2
  exit 2
}

pass() {
  printf 'ok    %s\n' "$1"
  SUMMARY_ROWS+=("| $1 | pass |")
}

fail() {
  printf 'FAIL  %s: %s\n' "$1" "$2"
  SUMMARY_ROWS+=("| $1 | **fail**: ${2//|/\\|} |")
  FAILED=$((FAILED + 1))
}

# wait_for <seconds> <command...>: tries once a second, never longer than the limit.
wait_for() {
  local limit=$1
  shift
  local deadline=$((SECONDS + limit))
  until "$@"; do
    [ "$SECONDS" -lt "$deadline" ] || return 1
    sleep 1
  done
}

# http <path> [curl args]: sets STATUS (000 when nothing answered), $BODY and $HEAD, and counts the hit per path.
http() {
  local path=$1
  shift
  HITS["${path%%\?*}"]=$((${HITS["${path%%\?*}"]:-0} + 1))
  STATUS=$(curl -sS --max-time "$REQUEST_TIMEOUT_SECONDS" -o "$BODY" -D "$HEAD" -w '%{http_code}' "$@" "$BASE$path" 2>/dev/null) || STATUS=000
}

# page <path> <text regex>: answers 200 (after redirects) and holds its main text in the server-rendered HTML.
page() {
  http "$1" -L
  if [ "$STATUS" != 200 ]; then
    fail "page $1" "status $STATUS"
  elif ! grep -Eq "$2" "$BODY"; then
    fail "page $1" "no text matching $2"
  else
    pass "page $1"
  fi
}

# api <name> <path> <status> <jq test>: answers the status, and the body passes the jq test.
api() {
  http "$2"
  if [ "$STATUS" != "$3" ]; then
    fail "$1" "status $STATUS, expected $3"
  elif ! jq -e --arg wallet "$WALLET" --arg token "$TOKEN" --arg commit "${EXPECT_COMMIT:-}" --argjson swaps "$SWAPS" \
    "$4" "$BODY" >/dev/null 2>&1; then
    fail "$1" "body does not match: $4"
  else
    pass "$1"
  fi
}

check_pages() {
  page / '<h2[^>]*>Swap'
  # The report heading is drawn in the browser after /api/report answers: the server HTML holds the loading text.
  page /report 'Reading the wallet'
  page "/report/$WALLET" 'Reading the wallet'
  page /headline '<h2[^>]*>Headline Order rule'
}

# The jq tests name their variables with $, which the shell must not expand.
# shellcheck disable=SC2016
# One request per route group of the rate limiter. The numbers come from the recorded fixtures and `.env.example`.
check_routes() {
  local pools='type == "array" and length > 0 and (.[0] | (.address | type) == "string" and (.baseToken.address | type) == "string")'
  local rule="token=$TOKEN&minImportance=30&sizeUsd=1000&holdingMinutes=60&maxCostBps=50"
  api health /api/health 200 '.status == "ok" and .commit == (if $commit == "" then null else $commit end)'
  api "report" "/api/report/$WALLET" 200 \
    '.mode == "demo" and .wallet == $wallet and .counts.swaps == $swaps and (.rows | length) == $swaps'
  api "swap quote" "/api/swap/quote?inputMint=$SOL&outputMint=$TOKEN&amount=10000000&slippageBps=50" 200 \
    '.outputMint == $token and .inAmount == "10000000" and (.outAmount | tonumber) > 0 and (.routePlan | length) > 0'
  api "headline backtest" "/api/headline/backtest?$rule" 200 \
    '.result.totals.taken > 0 and ([.result.trades[] | select(.status == "taken")] | length) == .result.totals.taken
      and all(.result.trades[]; .newsId and .ingestedAt and .entry and .exit) and (.articles | length) > 0'
  api gauge "/api/gauge?token=$TOKEN" 200 '.status == "ready" and .symbol == "JUP" and .recorded == true'
  api "headline replay" "/api/headline/replay?token=$TOKEN&minImportance=30" 200 \
    '.truncated == false and (.items | length) > 0 and (.items[0] | .ingestedAt and .importanceScore >= 30)'
  api "headline guard" "$GUARD_PATH?token=$TOKEN" 200 \
    '.pool.address and (.pool.reserveInUsd | tonumber) > 0 and .networkFeeLamports > 0 and (.solPriceUsd | tonumber) > 0'
  api "spot search" "/api/spot/search?q=JUP" 200 "$pools"
  api "pretrade prices" "/api/pretrade/prices?inputMint=$SOL&outputMint=$TOKEN" 200 \
    '(.inputPriceUsd | tonumber) > 0 and (.outputPriceUsd | tonumber) > 0 and .networkFeeEstimateLamports > 0'
}

# The guard group has the smallest budget that the checks above do not spend: the requests that are left in it pass, the next is refused.
check_rate_limit() {
  local name="rate limit on $GUARD_PATH" remaining=$((GUARD_LIMIT - ${HITS[$GUARD_PATH]:-0})) n
  for ((n = 1; n <= remaining; n++)); do
    http "$GUARD_PATH?token=$TOKEN"
    if [ "$STATUS" != 200 ]; then
      fail "$name" "request $n of $remaining that the limit of $GUARD_LIMIT allows answered $STATUS"
      return
    fi
  done
  http "$GUARD_PATH?token=$TOKEN"
  local retry_after
  retry_after=$(grep -i '^retry-after:' "$HEAD" | tr -d '\r' | awk '{print $2}')
  if [ "$STATUS" != 429 ]; then
    fail "$name" "request $((GUARD_LIMIT + 1)) answered $STATUS, expected 429"
  elif ! [[ "$retry_after" =~ ^[1-9][0-9]*$ ]]; then
    fail "$name" "429 without a Retry-After in seconds (got '${retry_after}')"
  elif ! jq -e '.error | type == "string"' "$BODY" >/dev/null 2>&1; then
    fail "$name" "429 body is not the JSON error"
  else
    pass "$name (${GUARD_LIMIT} pass, then 429, retry in ${retry_after} s)"
  fi
}

check_app() {
  BASE=$1
  check_pages
  check_routes
  check_rate_limit
}

container_health() { docker inspect -f '{{.State.Health.Status}}' "$1" 2>/dev/null; }
is_healthy() { [ "$(container_health "$1")" = healthy ]; }

check_memory() {
  local usage
  usage=$(docker stats --no-stream --format '{{.MemUsage}}' "$APP_CONTAINER")
  echo "memory of the container after the checks: $usage"
  SUMMARY_ROWS+=("| memory of the container after the checks | $usage |")
}

# An invalid required value must make /api/health answer 500 and the log name the key, never the value.
check_bad_environment() {
  local name="invalid $BAD_ENV_KEY"
  docker run -d --name "$BAD_CONTAINER" -p "127.0.0.1:$BAD_IMAGE_PORT:3000" -e "$BAD_ENV_KEY=$BAD_ENV_VALUE" "$IMAGE" >/dev/null
  BASE=http://127.0.0.1:$BAD_IMAGE_PORT
  if ! wait_for "$SERVER_WAIT_SECONDS" curl -s --max-time "$REQUEST_TIMEOUT_SECONDS" -o /dev/null "$BASE/api/health"; then
    fail "$name" "the container never answered"
    return
  fi
  http /api/health
  local named="Invalid environment: $BAD_ENV_KEY"
  if [ "$STATUS" != 500 ]; then
    fail "$name" "/api/health answered $STATUS, expected 500"
  elif ! wait_for "$LOG_WAIT_SECONDS" bash -c "docker logs '$BAD_CONTAINER' 2>&1 | grep -qF '$named'"; then
    fail "$name" "the log does not say '$named'"
  elif docker logs "$BAD_CONTAINER" 2>&1 | grep -qF "$BAD_ENV_VALUE"; then
    fail "$name" "the log prints the value"
  elif grep -qF "$BAD_ENV_VALUE" "$BODY" "$HEAD"; then
    fail "$name" "the response prints the value"
  else
    pass "$name: /api/health 500, the log names the key and not the value"
  fi
}

check_image() {
  [ "${GITHUB_ACTIONS:-}" = true ] || die "image mode runs docker and is for GitHub-hosted runners only"
  IMAGE=$1
  docker run -d --name "$APP_CONTAINER" -p "127.0.0.1:$IMAGE_PORT:3000" --health-interval 2s "$IMAGE" >/dev/null
  if ! wait_for "$SERVER_WAIT_SECONDS" is_healthy "$APP_CONTAINER"; then
    docker logs "$APP_CONTAINER" 2>&1 | tail -n 30
    die "the container is not healthy after ${SERVER_WAIT_SECONDS} s (status: $(container_health "$APP_CONTAINER"))"
  fi
  pass "container healthy"
  EXPECT_COMMIT=${GITHUB_SHA:-} check_app "http://127.0.0.1:$IMAGE_PORT"
  check_memory
  check_bad_environment
}

write_summary() {
  [ -n "${GITHUB_STEP_SUMMARY:-}" ] || return 0
  {
    echo "## System checks"
    echo
    echo "| Check | Result |"
    echo "| --- | --- |"
    printf '%s\n' "${SUMMARY_ROWS[@]}"
  } >>"$GITHUB_STEP_SUMMARY"
}

case "${1:-}" in
  app)
    [ -n "${2:-}" ] || die "usage: system.sh app <base-url>"
    wait_for "$SERVER_WAIT_SECONDS" curl -sf --max-time "$REQUEST_TIMEOUT_SECONDS" -o /dev/null "$2/api/health" ||
      die "no healthy server at $2 after ${SERVER_WAIT_SECONDS} s"
    check_app "$2"
    ;;
  image)
    [ -n "${2:-}" ] || die "usage: system.sh image <image>"
    check_image "$2"
    ;;
  *) die "usage: system.sh app <base-url> | image <image>" ;;
esac

write_summary
if [ "$FAILED" -gt 0 ]; then
  echo "$FAILED check(s) failed" >&2
  exit 1
fi
echo "all checks passed"

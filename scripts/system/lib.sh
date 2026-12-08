# Shared by system.sh: settings, the values the checks read from the repository, and the helpers. Sourced, never run.
# shellcheck disable=SC2034 # the variables are read by the other files

REQUEST_TIMEOUT_SECONDS=20
SERVER_WAIT_SECONDS=90
LOG_WAIT_SECONDS=15

env_example() { grep -m1 "^$1=" .env.example | cut -d= -f2-; }

WALLET=$(jq -r .wallet.address fixtures/manifest.json)
SWAPS=$(jq -r .wallet.swaps fixtures/manifest.json)
TOKEN=$(env_example DEFAULT_TOKEN_MINT)
# A valid address that is no token: the system check and the live smoke ask for its pools.
UNKNOWN_TOKEN="So11111111111111111111111111111111111111111"
GUARD_PATH="/api/headline/guard"
# The limit of the guard group that check_rate_limit expects. `image` mode sets it on the container.
GUARD_LIMIT=${RATE_LIMIT_GUARD:-$(env_example RATE_LIMIT_GUARD)}

WORK=$(mktemp -d)
BODY=$WORK/body
HEAD=$WORK/head
SUMMARY_ROWS=()
FAILED=0
BASE=""
STATUS=""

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

# http <path> [curl args]: sets STATUS (000 when nothing answered), $BODY and $HEAD.
http() {
  local path=$1
  shift
  STATUS=$(curl -sS --max-time "$REQUEST_TIMEOUT_SECONDS" -o "$BODY" -D "$HEAD" -w '%{http_code}' "$@" "$BASE$path" 2>/dev/null) || STATUS=000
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

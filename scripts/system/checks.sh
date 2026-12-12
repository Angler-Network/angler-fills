# The checks of a running server in demo mode. Sourced by system.sh, never run.
# Route logic and response shapes are tested in tests/integration; these checks prove the built artifact.
# shellcheck disable=SC2034 # BASE is read by http

# expect_status <name> <path> <status> [curl args]
expect_status() {
  http "$2" "${@:4}"
  if [ "$STATUS" = "$3" ]; then pass "$1"; else fail "$1" "status $STATUS, expected $3"; fi
}

check_health() {
  http /api/health
  local want=${EXPECT_COMMIT:-}
  if [ "$STATUS" != 200 ]; then
    fail health "status $STATUS"
  elif ! jq -e --arg commit "$want" '.status == "ok" and .commit == (if $commit == "" then null else $commit end)' \
    "$BODY" >/dev/null 2>&1; then
    fail health "body is not {status: ok, commit: '${want:-null}'}: $(head -c 200 "$BODY")"
  else
    pass "health (commit ${want:-null})"
  fi
}

check_pages() {
  expect_status "page /" / 200
  expect_status "page /report (redirects to the demo wallet)" /report 200 -L
  expect_status "page /report/<demo wallet>" "/report/$WALLET" 200
  expect_status "page /headline" /headline 200
}

# The fixtures ship in the artifact: the report of the demo wallet holds as many swaps as the manifest says.
check_fixtures() {
  http "/api/report/$WALLET"
  if [ "$STATUS" != 200 ]; then
    fail "report of the demo wallet" "status $STATUS: $(head -c 200 "$BODY")"
  elif ! jq -e --argjson swaps "$SWAPS" '.mode == "demo" and .counts.swaps == $swaps and (.rows | length) == $swaps' \
    "$BODY" >/dev/null 2>&1; then
    fail "report of the demo wallet" "not the $SWAPS swaps of fixtures/manifest.json in demo mode"
  else
    pass "report of the demo wallet holds the $SWAPS recorded swaps"
  fi
}

# public/ and .next/static are in the artifact: a script of the page and security.txt are served.
check_static() {
  http /
  local asset
  asset=$(grep -Eo '/_next/static/[^"\\]+\.(js|css)' "$BODY" | head -n 1 || true)
  if [ "$STATUS" != 200 ] || [ -z "$asset" ]; then
    fail "static asset" "the HTML of / links no /_next/static script or style"
  else
    expect_status "static asset $asset" "$asset" 200
  fi
  expect_status "/.well-known/security.txt" /.well-known/security.txt 200
}

# An unknown token answers the app's own JSON error with 404, never a 502 or 504 (which Cloudflare would replace with
# its own page) and never a page that is not JSON. In demo mode the 404 is "not in the recording".
check_unknown_token() {
  local name="unknown token answers 404 with the JSON error"
  http "/api/spot/pools?token=$UNKNOWN_TOKEN"
  if [ "$STATUS" = 502 ] || [ "$STATUS" = 504 ]; then
    fail "$name" "status $STATUS: Cloudflare replaces the body of these"
  elif [ "$STATUS" != 404 ]; then
    fail "$name" "status $STATUS, expected 404"
  elif ! jq -e '(.error | type == "string" and length > 0) and (.message | type == "string" and length > 0)' "$BODY" >/dev/null 2>&1; then
    fail "$name" "404 body is not the JSON error: $(head -c 200 "$BODY")"
  else
    pass "$name ($(jq -r .error "$BODY"))"
  fi
}

# GUARD_LIMIT requests of the guard group pass and the next is refused with the JSON error and a Retry-After.
check_rate_limit() {
  local name="rate limit on $GUARD_PATH" n retry_after
  for ((n = 1; n <= GUARD_LIMIT; n++)); do
    http "$GUARD_PATH?token=$TOKEN"
    if [ "$STATUS" != 200 ]; then
      fail "$name" "request $n of the $GUARD_LIMIT that the limit allows answered $STATUS"
      return
    fi
  done
  http "$GUARD_PATH?token=$TOKEN"
  retry_after=$(grep -i '^retry-after:' "$HEAD" | tr -d '\r' | awk '{print $2}' || true)
  if [ "$STATUS" != 429 ]; then
    fail "$name" "request $((GUARD_LIMIT + 1)) answered $STATUS, expected 429"
  elif ! [[ "$retry_after" =~ ^[1-9][0-9]*$ ]]; then
    fail "$name" "429 without a Retry-After in seconds (got '${retry_after}')"
  elif ! jq -e '(.error | type == "string") and (.message | type == "string")' "$BODY" >/dev/null 2>&1; then
    fail "$name" "429 body is not the JSON error"
  else
    pass "$name ($GUARD_LIMIT pass, then 429, retry in ${retry_after} s)"
  fi
}

check_app() {
  BASE=$1
  check_health
  check_pages
  check_fixtures
  check_static
  check_unknown_token
  check_rate_limit
}

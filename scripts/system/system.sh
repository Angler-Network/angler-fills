#!/usr/bin/env bash
# System checks of the built app, from outside, with plain HTTP.
#
#   system.sh app <base-url>   Checks a running server in demo mode. Locally: `pnpm build && pnpm start`.
#   system.sh image <image>    Runs the image with docker, checks it, then starts it with an invalid value.
#                              GitHub-hosted runners only: it refuses to run anywhere else.
#
# The route handlers and their logic are tested in tests/integration. These checks prove that the built artifact
# starts, ships its fixtures and assets, limits requests, and fails loudly on a bad environment.
set -euo pipefail

here=$(dirname "${BASH_SOURCE[0]}")
cd "$here/../.."
# shellcheck source=lib.sh
source "$here/lib.sh"
# shellcheck source=checks.sh
source "$here/checks.sh"
# shellcheck source=image.sh
source "$here/image.sh"

on_exit() {
  local code=$?
  rm -rf "$WORK"
  if [ "${GITHUB_ACTIONS:-}" = true ]; then cleanup_containers "$code"; fi
}
trap on_exit EXIT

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

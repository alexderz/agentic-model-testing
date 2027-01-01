#!/usr/bin/env bash
# Local headless Chromium render smoke test for the v2 Peacock Obsidian site.
# Verifies zero render errors across primary routes (#overview, #showcases, #models, #suites, #speed).
set -euo pipefail
here=$(cd "$(dirname "$0")" && pwd)
site=$(cd "$here/.." && pwd)
for tool in chromium-browser python3 node mktemp; do
  command -v "$tool" >/dev/null || { echo "missing: $tool" >&2; exit 2; }
done

work=$(mktemp -d /var/tmp/amt-render-smoke.XXXXXX)
server_pid=""
stop_server() {
  if [ -n "$server_pid" ]; then
    kill "$server_pid" 2>/dev/null || true
    wait "$server_pid" 2>/dev/null || true
    server_pid=""
  fi
}
trap 'stop_server; rm -rf -- "$work"' EXIT

echo "== running validate_v2.mjs & check_site.mjs"
node "$site/tools/validate_v2.mjs"
node "$site/tools/check_site.mjs"

python3 -u -m http.server 0 --bind 127.0.0.1 --directory "$site" > "$work/server.log" 2>&1 &
server_pid=$!
port=""
for _ in $(seq 1 50); do
  port=$(sed -n 's/.*port \([0-9]*\).*/\1/p' "$work/server.log" | head -1)
  [ -n "$port" ] && break
  sleep 0.1
done
[ -n "$port" ] || { echo "FAIL: static server did not bind"; exit 1; }

failures=0
for route in overview frontier showcases canvases models suites speed; do
  dom="$work/$route.dom.html"
  chromium-browser --headless=new --no-sandbox --disable-gpu --hide-scrollbars \
    --user-data-dir="$work/profile-$route" --virtual-time-budget=8000 --window-size=1440,900 \
    --dump-dom "http://127.0.0.1:$port/#$route" > "$dom" 2> "$work/$route.chromium.log" || true
  problems=()
  grep -q 'data-rendered="1"' "$dom" || problems+=("did not finish rendering")
  grep -q 'data-render-error=' "$dom" && problems+=("render error reported")
  grep -q 'id="load-error"[^>]*hidden' "$dom" || problems+=("load-error visible")
  grep -q '<iframe' "$dom" && problems+=("unexpected iframe before viewer open")
  if [ "${#problems[@]}" -eq 0 ]; then
    echo "  ok   #$route rendered cleanly"
  else
    failures=$((failures + 1))
    echo "  FAIL #$route: ${problems[*]}"
  fi
done

[ "$failures" -eq 0 ] && echo "all renders passed" || exit 1

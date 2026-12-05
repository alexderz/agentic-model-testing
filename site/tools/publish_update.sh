#!/usr/bin/env bash
# Deterministic site refresh: canon -> versioned JSON -> validate -> push -> verify.
#
# Replaces the model-driven publisher for routine updates. Cheap, reproducible, and
# it cannot invent rows: every number comes from the lab's canonical tables.
#
# Usage:
#   site/tools/publish_update.sh --repo /path/to/site-checkout --lab /path/to/lab-repo
#                                [--dry-run] [--no-push]
#
# Exit codes: 0 = published or nothing to publish; 1 = check failed, nothing pushed;
#             2 = another run holds the lock; 3 = lab canon unreadable.
set -Eeuo pipefail

REPO=""
LAB="${BAKEOFF_LAB_DIR:-}"
DRY_RUN=0
PUSH=1

while [ $# -gt 0 ]; do
  case "$1" in
    --repo) REPO="${2:?--repo needs a path}"; shift 2 ;;
    --lab) LAB="${2:?--lab needs a path}"; shift 2 ;;
    --dry-run) DRY_RUN=1; shift ;;
    --no-push) PUSH=0; shift ;;
    -h|--help) sed -n '2,15p' "$0"; exit 0 ;;
    *) echo "unknown argument: $1" >&2; exit 1 ;;
  esac
done

[ -n "$REPO" ] || { echo "ERROR: --repo is required" >&2; exit 1; }
[ -n "$LAB" ] || { echo "ERROR: --lab (or BAKEOFF_LAB_DIR) is required" >&2; exit 1; }
REPO="$(cd "$REPO" && pwd)"
cd "$REPO"
[ -d .git ] || { echo "ERROR: $REPO is not a git checkout" >&2; exit 1; }

LOCK="${TMPDIR:-/tmp}/site-update.lock"
exec 9>"$LOCK"
if ! flock -n 9; then
  echo "another site update is running (lock: $LOCK); nothing done"
  exit 2
fi

log() { printf '%s %s\n' "$(date '+%H:%M:%S')" "$*"; }

# 1. Canon must be readable before we touch anything.
if ! git -C "$LAB" rev-parse --verify --quiet nas/master >/dev/null; then
  echo "ERROR: no readable canon ref nas/master in $LAB" >&2
  exit 3
fi
CANON_REV="$(git -C "$LAB" rev-parse --short nas/master)"
log "canon $CANON_REV"

# 2. Bring the checkout up to date (merge, never rebase or force).
if [ "$PUSH" = 1 ]; then
  git fetch --quiet origin main
  if [ "$(git rev-parse HEAD)" != "$(git rev-parse origin/main)" ]; then
    log "main moved; merging"
    git merge --no-edit origin/main >/dev/null
  fi
fi

# 3. Regenerate. The timestamp is the canon commit's own time (UTC), so the output is a
#    pure function of the canon revision: unchanged canon produces an identical tree
#    and therefore no commit.
STAMP="$(date -u -d "$(git -C "$LAB" log -1 --format=%cI nas/master)" +%Y-%m-%dT%H:%M:%SZ)"
python3 -I site/tools/sync_canon.py --lab-dir "$LAB" --timestamp "$STAMP" >/tmp/site-sync.log 2>&1 \
  || { echo "ERROR: sync failed, see /tmp/site-sync.log" >&2; tail -20 /tmp/site-sync.log >&2; exit 1; }
log "sync ok ($(grep -o '"runs": [0-9]*' /tmp/site-sync.log | head -1))"

# 4. Gate. Nothing publishes unless both validators are green.
node site/tools/validate_v2.mjs >/tmp/site-validate.log 2>&1 \
  || { echo "ERROR: validate_v2 failed" >&2; tail -30 /tmp/site-validate.log >&2; exit 1; }
node site/tools/check_site.mjs >/tmp/site-check.log 2>&1 \
  || { echo "ERROR: check_site failed" >&2; tail -30 /tmp/site-check.log >&2; exit 1; }
python3 site/tools/test_sync_canon.py >/tmp/site-unit.log 2>&1 \
  || { echo "ERROR: unit checks failed" >&2; tail -30 /tmp/site-unit.log >&2; exit 1; }
python3 site/tools/check_v1_superset.py >/tmp/site-superset.log 2>&1 \
  || { echo "ERROR: v1 superset check failed" >&2; tail -20 /tmp/site-superset.log >&2; exit 1; }
log "gates green"

# 5. Anything to publish?
if git diff --quiet -- site; then
  log "no change: canon $CANON_REV produced identical site data"
  exit 0
fi

COUNTS="$(python3 - <<'PY'
import json
m = json.load(open("site/data/v2/manifest.json"))
c = m["counts"]
print(f"runs {c['runs']} (canon {c['canon_runs']}), models {c['models']}, "
      f"showcases {c['showcases']}, playable {c['playable_live']}, mazes {c['labyrinths']}")
PY
)"
log "changes staged: $COUNTS"

if [ "$DRY_RUN" = 1 ]; then
  git status --short -- site | sed -n '1,20p'
  log "dry run: not committing"
  exit 0
fi

# 6. Commit and push to main (project rule: site refreshes need no approval).
if [ -z "$(git config user.email || true)" ]; then
  echo "ERROR: set a commit identity in this checkout (git config user.email) first" >&2
  exit 1
fi
git add -- site
git commit -q -m "data: refresh from canon $CANON_REV — $COUNTS"
COMMIT="$(git rev-parse --short HEAD)"
log "committed $COMMIT"

if [ "$PUSH" = 0 ]; then
  log "--no-push: leaving $COMMIT local"
  exit 0
fi

git push --quiet origin HEAD:main
log "pushed $COMMIT to main"

# 7. Verify the deploy actually carried it.
if command -v gh >/dev/null; then
  for _ in 1 2 3 4 5 6 7 8 9 10; do
    sleep 6
    run_state="$(gh run list --workflow pages.yml --limit 1 --json status,conclusion --jq '.[0] | "\(.status)/\(.conclusion)"' 2>/dev/null || echo unknown)"
    case "$run_state" in
      completed/success) log "pages deploy succeeded"; break ;;
      completed/*) echo "ERROR: pages deploy $run_state" >&2; exit 1 ;;
      *) ;;
    esac
  done
fi
log "done"

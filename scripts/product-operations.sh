#!/usr/bin/env bash
# Run the actual shipyard command on a fresh, isolated LastDB node and print
# what it prints. The node is a `lastdb dev` session that this script creates
# and deletes: it never touches a real LastDB home. The app runs as the
# installed app does, on the app socket with only the access in its manifest.
#
# Needs `lastdb` (with `lastdb dev`), `bun` and Python 3 on PATH.
set -euo pipefail
cd "$(dirname "$0")/.."

SESSION="shipyard-ops-$$"
dev() { lastdb dev --session "$SESSION" "$@"; }
cleanup() { dev down --delete >/dev/null 2>&1 || true; }
trap cleanup EXIT

dev up >/dev/null
dev install owner . >/dev/null
export SHIPYARD_ACTOR=ci SHIPYARD_YARD=ci-yard

shipyard() { dev exec --as-app shipyard owner -- ./bin/shipyard "$@"; }
step() {
  printf '\n$ shipyard %s\n' "$*"
  shipyard "$@"
}
# A command that the app must refuse. A success here stops the run.
refused() {
  printf '\n$ shipyard %s   (a refusal is the right answer)\n' "$*"
  if shipyard "$@"; then
    echo "shipyard accepted a command it must refuse" >&2
    exit 1
  fi
}

step --version
step board
step add semantic-search --name "Semantic search" --area brain,lastseek --owner brain-agent \
  --north-star "Ask the brain a question and get the right record first." --reason "first idea"
step add team-billing --name "Team billing" --area cloud --status spike
refused add semantic-search --name "Again"
step set semantic-search spike --reason "worth an experiment"
step set semantic-search building --reason "the spike worked" --by cto-agent
refused set semantic-search building --reason "no change"
refused set semantic-search shipped --reason "not a status"
refused set semantic-search alpha
refused set no-such-project alpha --reason "missing"
step edit semantic-search --public-text "Ask your brain in plain words." --link https://example.com/semantic-search
step set semantic-search public --reason "stable; nothing changed for two weeks"
step drop team-billing --reason "paused until next quarter"
refused drop team-billing --reason "already dropped"
step board
step board --dropped
step board --area cloud --dropped
step restore team-billing --reason "back on the plan"
step show semantic-search
step history team-billing
step list --status public --json
step board --json

# The same records after the node stops and starts again.
dev stop owner >/dev/null
dev start owner >/dev/null
step board

# The manual prints from the installed app: count its sections.
printf '\n$ shipyard manual | grep -c "^## "\n'
shipyard manual | grep -c '^## '

# An app without a grant gets nothing. The node takes the app from the socket
# the launcher binds, not from LASTDB_APP, so the refusal is asked of the
# launcher: an app id that is not installed gets no socket.
printf '\n$ (an app id that is not installed: a refusal is the right answer)\n'
if dev exec --as-app not-shipyard owner -- ./bin/shipyard board; then
  echo "an app without a grant read the board" >&2
  exit 1
fi

printf '\nproduct operations finished\n'

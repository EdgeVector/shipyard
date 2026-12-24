#!/usr/bin/env bash
# The merge gate: shell syntax, locked dependencies, types, and a manifest
# that agrees with package.json. No node is needed.
set -euo pipefail
cd "$(dirname "$0")/.."

echo "== app versioning =="
python3 scripts/check-app-versioning.py

echo "== shell syntax =="
for f in bin/shipyard scripts/*.sh; do
  echo "bash -n $f"
  bash -n "$f"
done

echo "== dependencies =="
bun install --frozen-lockfile

echo "== types =="
bun run typecheck

echo "== lastdb-app.json =="
want_version=$(jq -r .version package.json)
jq -e --arg version "$want_version" '
  ([.schemas[] | "shipyard/\(.name)"]) as $names
  | .app_id == "shipyard" and .app_api_version == 6 and .version == $version
  and (.schemas | all(.fields | type == "object" and all(.type != null))) and .audience == "public" and .dependencies == {}
  and (.schemas | length == 2)
  and .access == {"read": $names, "write": $names, "extensions": []}
' lastdb-app.json >/dev/null || {
  echo "lastdb-app.json: the version, access or dependencies differ from package.json and the schemas" >&2
  exit 1
}

echo "== command starts =="
./bin/shipyard --help >/dev/null
test "$(./bin/shipyard --version)" = "shipyard $want_version"

echo "== manual =="
# The manual is what people and agents read: it must print, and name every command.
./bin/shipyard manual > /dev/null
for command in board list show history log add edit set drop restore serve manual; do
  grep -q "shipyard \[\{0,1\}$command" MANUAL.md || {
    echo "MANUAL.md does not describe: shipyard $command" >&2
    exit 1
  }
done

echo "ci gate passed"

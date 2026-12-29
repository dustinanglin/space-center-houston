#!/usr/bin/env bash
# Checks that the published pages load and that Mission Control accepts the passcode.
set -uo pipefail
base=$1
for i in 1 2 3 4 5 6; do
  page=$(curl -sL -o /dev/null -w '%{http_code}' "$base"); control=$(curl -s -o /dev/null -w '%{http_code}' "$base/control")
  api=$(curl -s -o /dev/null -w '%{http_code}' -H "x-host-key: $HOST_KEY" "$base/api/host/games")
  echo "game $page, Mission Control $control, passcode $api"
  [ "$page $control $api" = "200 200 200" ] && exit 0
  sleep 5
done
echo "::error::The publish step finished, but the live check did not pass."; exit 1

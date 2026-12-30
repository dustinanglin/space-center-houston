#!/usr/bin/env bash
# Checks that the published pages load and that Mission Control accepts the passcode.
set -uo pipefail
base=$1
for i in 1 2 3 4 5 6; do
  page=$(curl -sL -o /dev/null -w '%{http_code}' "$base"); control=$(curl -s -o /dev/null -w '%{http_code}' "$base/control")
  api=$(curl -s -o /dev/null -w '%{http_code}' -H "x-host-key: $HOST_KEY" "$base/api/host/games")
  echo "game $page, Mission Control $control, passcode $api"
  if [ "$page $control $api" = "200 200 200" ]; then
    # Round trip with a throwaway game: save it, send a tiny photo, read it back, delete it.
    j=(-s -o /dev/null -w '%{http_code}' -H 'content-type: application/json'); cid=$(openssl rand -hex 12); g=$(openssl rand -hex 3 | tr a-f0-9 A-FA-J)
    a=$(curl "${j[@]}" -d '{"after":0,"state":{"v":1,"code":"'"$g"'","ship":"Publish check","crew":["",""],"phase":"intro","parts":{},"waiting":{},"tries":{},"log":[],"lastCmd":0}}' "$base/api/sync")
    b=$(curl "${j[@]}" -d "{\"code\":\"$g\",\"cid\":\"$cid\",\"data\":\"/9j/4AAQ\"}" "$base/api/photo")
    c=$(curl "${j[@]}" "$base/api/photo/$g/$cid")
    p=$(curl "${j[@]}" -H "x-host-key: $HOST_KEY" "$base/api/host/push-key")
    d=$(curl "${j[@]}" -H "x-host-key: $HOST_KEY" -d "{\"code\":\"$g\"}" "$base/api/host/delete")
    e=$(curl "${j[@]}" "$base/api/photo/$g/$cid")
    echo "save $a, photo $b, read $c, alert key $p, delete $d, gone $e"
    [ "$a $b $c $p $d $e" = "200 200 200 200 200 404" ] && exit 0
  fi
  sleep 5
done
echo "::error::The publish step finished, but the live check did not pass."; exit 1

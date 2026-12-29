#!/usr/bin/env bash
# Used by .github/workflows/publish.yml. Safe to run again: it reuses the database and only adds missing tables.
set -euo pipefail
for v in CLOUDFLARE_API_TOKEN CLOUDFLARE_ACCOUNT_ID HOST_KEY; do
  [ -n "${!v:-}" ] || { echo "::error::The repository secret $v is missing."; exit 1; }
done
db_id() { wrangler d1 list --json | node -e 'let s="";process.stdin.on("data",d=>s+=d).on("end",()=>console.log(JSON.parse(s).find(d=>d.name==="jsc713")?.uuid||""))'; }
id=$(db_id)
if [ -z "$id" ]; then wrangler d1 create jsc713 </dev/null; id=$(db_id); fi
[[ "$id" =~ ^[0-9a-f-]{36}$ ]] || { echo "::error::Could not find or create the jsc713 database."; exit 1; }
sed -i "s/REPLACE_ME/$id/" wrangler.jsonc
wrangler d1 execute jsc713 --remote --yes --file schema.sql
secrets=$(mktemp); trap 'rm -f "$secrets"' EXIT
node -e 'process.stdout.write(JSON.stringify({ HOST_KEY: process.env.HOST_KEY }))' > "$secrets"
wrangler deploy --secrets-file "$secrets"

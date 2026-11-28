#!/usr/bin/env bash
set -euo pipefail

usage() {
  cat <<'HELP'
Usage: r2-create-buckets.sh <local|prod> [--apply]

Without --apply, print the two planned bucket names without contacting Cloudflare.
To apply, first run wrangler login and set CLOUDFLARE_ACCOUNT_ID to the target
account ID. This script creates only missing buckets. It does not change CORS,
public access, DNS, credentials, or existing data.
HELP
}

case "${1:-}" in
  -h|--help) usage; exit 0 ;;
  local|prod) stage=$1 ;;
  *) usage >&2; exit 2 ;;
esac
if (( $# > 2 )) || { (( $# == 2 )) && [[ $2 != --apply ]]; }; then
  usage >&2
  exit 2
fi

buckets=("brillipoint-$stage-public" "brillipoint-$stage-private")
if (( $# == 1 )); then
  printf 'Plan only (no Cloudflare requests):\n'
  printf '  %s\n' "${buckets[@]}"
  exit 0
fi

if [[ ! ${CLOUDFLARE_ACCOUNT_ID:-} =~ ^[[:xdigit:]]{32}$ ]]; then
  printf 'Set CLOUDFLARE_ACCOUNT_ID to the 32-character Cloudflare account ID.\n' >&2
  exit 2
fi
if ! command -v wrangler >/dev/null 2>&1; then
  printf 'Install Wrangler and run wrangler login before applying.\n' >&2
  exit 2
fi

scratch=$(mktemp -d)
trap 'rm -r -- "$scratch"' EXIT
config="$scratch/wrangler.json"
printf '{"name":"r2-bucket-provisioning","account_id":"%s","send_metrics":false}\n' \
  "$CLOUDFLARE_ACCOUNT_ID" > "$config"

# Use the explicitly selected account and the operator's Wrangler OAuth
# session, never inherited API tokens or project-local configuration.
cd -- "$scratch"
unset CLOUDFLARE_API_TOKEN CF_API_TOKEN CLOUDFLARE_API_KEY CF_API_KEY
unset CLOUDFLARE_EMAIL CF_EMAIL
export CLOUDFLARE_ACCOUNT_ID

missing=()
for bucket in "${buckets[@]}"; do
  if result=$(wrangler --config "$config" r2 bucket info "$bucket" --json 2>&1); then
    printf 'Already exists: %s\n' "$bucket"
  elif [[ $result == *'The specified bucket does not exist. [code: 10006]'* ]]; then
    missing+=("$bucket")
  else
    printf 'Could not inspect %s. Check your Wrangler login, account ID and R2 access.\n' "$bucket" >&2
    exit 1
  fi
done

# Probe both names before creating either. An inspection error is never
# treated as absence unless Wrangler reports Cloudflare's NoSuchBucket.
for bucket in "${missing[@]+"${missing[@]}"}"; do
  if ! wrangler --config "$config" r2 bucket create "$bucket" --update-config=false >/dev/null 2>&1; then
    printf 'Could not create %s. Check R2 access and retry to resume.\n' "$bucket" >&2
    exit 1
  fi
  printf 'Created: %s\n' "$bucket"
done

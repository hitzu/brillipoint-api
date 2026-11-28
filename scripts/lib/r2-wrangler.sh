#!/usr/bin/env bash

# Initialize a temporary Wrangler config pinned to the operator-selected account.
# Callers must invoke this only in apply mode.
r2_init_wrangler() {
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
}

r2_wrangler() {
  wrangler --config "$config" r2 bucket "$@"
}

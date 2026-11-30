#!/usr/bin/env bash
set -euo pipefail

usage() {
  cat <<'HELP'
Usage: r2-configure-local.sh [--origin http://localhost:4000] [--apply]

Without --apply, print an offline plan. With --apply, create missing local buckets,
replace CORS with browser GET/HEAD/PUT and Content-Type on both, and enable the
public development URL on brillipoint-local-public only.
Use an explicit HTTP loopback origin with a port. The default matches the
frontend development command. No wildcard or remote origin is accepted.
Apply requires CLOUDFLARE_ACCOUNT_ID and a Wrangler OAuth session. Unexpected exposure
stops configuration before CORS writes. Does not touch prod/DNS, copy files,
or issue credentials.
HELP
}

fail() { printf '%s\n' "$1" >&2; exit 1; }
bad_usage() { usage >&2; exit 2; }

origin='http://localhost:4000'
origin_seen=false
apply=false
while (( $# )); do
  case "$1" in
    --help|-h) usage; exit 0 ;;
    --origin)
      (( $# >= 2 )) && ! "$origin_seen" || bad_usage
      origin=$2; origin_seen=true; shift 2 ;;
    --apply)
      ! "$apply" || bad_usage
      apply=true; shift ;;
    *) bad_usage ;;
  esac
done
if [[ ! $origin =~ ^http://(localhost|127\.0\.0\.1):([1-9][0-9]{0,4})$ ]] ||
   (( ${BASH_REMATCH[2]} > 65535 )); then
  printf 'Use an explicit loopback HTTP origin with a port from 1 to 65535.\n' >&2
  exit 2
fi

public=brillipoint-local-public
private=brillipoint-local-private
policy=$(printf '{"rules":[{"allowed":{"origins":["%s"],"methods":["GET","HEAD","PUT"],"headers":["Content-Type"]},"maxAgeSeconds":3600}]}\n' "$origin")
if ! "$apply"; then
  printf 'Plan only (no Cloudflare requests):\n  Create if missing and replace CORS on %s and %s\n  %s\n  Enable r2.dev only on %s\n' "$public" "$private" "$policy" "$public"
  exit 0
fi

script_dir=$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)
bash "$script_dir/r2-create-buckets.sh" local --apply
source "$script_dir/lib/r2-wrangler.sh"
r2_init_wrangler
export NO_COLOR=1 TERM=dumb LC_ALL=C
printf '%s\n' "$policy" > "$scratch/cors.json"

# Preflight both roles before changing CORS or enabling public access. Never remove or reconfigure an
# existing custom domain; report unexpected exposure for operator review.
for bucket in "$private" "$public"; do
  domains=$(r2_wrangler domain list "$bucket" 2>/dev/null) || fail "Could not inspect custom domains on $bucket."
  grep -Fxq 'There are no custom domains connected to this bucket.' <<< "$domains" ||
    fail "Unexpected custom domains on $bucket. No CORS or access changes applied."
done

read_dev_url() {
  local bucket=$1 output disabled='Public access via the r2.dev URL is disabled.'
  local enabled_re="^Public access is enabled at '(https://[a-z0-9-]+\.r2\.dev)'\.$"
  output=$(r2_wrangler dev-url get "$bucket" 2>/dev/null) || return 1
  local line count=0 found=''
  while IFS= read -r line; do
    if [[ $line == "$disabled" ]]; then
      count=$((count + 1))
      found=disabled
    elif [[ $line =~ $enabled_re ]]; then
      count=$((count + 1))
      found=${BASH_REMATCH[1]}
    fi
  done <<< "$output"
  [[ $count == 1 ]] || return 1
  printf '%s\n' "$found"
}

private_url=$(read_dev_url "$private") || fail "Could not verify private r2.dev status."
[[ $private_url == disabled ]] || fail "Private bucket has r2.dev enabled. No CORS or access changes applied."
public_url=$(read_dev_url "$public") || fail "Could not verify public r2.dev status."

# Both local policies are owned by this command: replace rather than parsing
# the display output of cors list (which can fail when no policy exists).
for bucket in "$private" "$public"; do
  r2_wrangler cors set "$bucket" --file "$scratch/cors.json" --force >/dev/null ||
    fail "Could not set CORS on $bucket. Inspect current settings and rerun."
  printf 'CORS configured: %s\n' "$bucket"
done
if [[ $public_url == disabled ]]; then
  r2_wrangler dev-url enable "$public" --force >/dev/null 2>&1 ||
    fail "Could not enable r2.dev on $public. Inspect current settings and rerun."
  public_url=$(read_dev_url "$public") || fail "Could not verify the new public URL."
  [[ $public_url != disabled ]] || fail "Public URL is still disabled."
fi
printf 'Public URL: %s\n' "$public_url"

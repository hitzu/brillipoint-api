#!/usr/bin/env bash
set -euo pipefail

usage() {
  cat <<'HELP'
Usage: r2-configure-prod.sh --origin https://app.example.com [--origin ...]
                            [--domain media.example.com --zone-id <32-hex>] [--apply]

Without --apply, print an offline plan and contact nothing. With --apply, create the
missing prod buckets, replace CORS with browser GET/HEAD/PUT and Content-Type for the
given origins on both, and enable the r2.dev development URL on brillipoint-prod-public
only. The r2.dev URL is an interim public URL (rate limited, not meant for sustained
production traffic). With --domain and --zone-id, also connect that custom domain to
brillipoint-prod-public (minimum TLS 1.2); the zone must already be active in the account.
r2.dev stays enabled so you can switch the public URL only after the domain works; turning
it off is a separate manual step.

Each --origin must be an exact https origin: no wildcard, port, path or trailing slash.
At most 5 origins. There is no default: name the real front origins explicitly.
Apply requires CLOUDFLARE_ACCOUNT_ID of the prod account and a Wrangler OAuth session.
Any custom domain other than the requested one, or an r2.dev URL on the private bucket,
stops configuration before any CORS write. Does not edit DNS records, copy files, issue
credentials or delete data.
HELP
}

fail() { printf '%s\n' "$1" >&2; exit 1; }
bad_usage() { usage >&2; exit 2; }

origins=()
domain=''
zone_id=''
apply=false
while (( $# )); do
  case "$1" in
    --help|-h) usage; exit 0 ;;
    --origin)
      (( $# >= 2 )) || bad_usage
      origins+=("$2"); shift 2 ;;
    --domain)
      (( $# >= 2 )) && [[ -z $domain ]] || bad_usage
      domain=$2; shift 2 ;;
    --zone-id)
      (( $# >= 2 )) && [[ -z $zone_id ]] || bad_usage
      zone_id=$2; shift 2 ;;
    --apply)
      ! "$apply" || bad_usage
      apply=true; shift ;;
    *) bad_usage ;;
  esac
done

(( ${#origins[@]} >= 1 && ${#origins[@]} <= 5 )) || bad_usage
origin_host_re='^[a-z0-9]([a-z0-9-]*[a-z0-9])?(\.[a-z0-9]([a-z0-9-]*[a-z0-9])?)+$'
origin_re='^https://[a-z0-9]([a-z0-9-]*[a-z0-9])?(\.[a-z0-9]([a-z0-9-]*[a-z0-9])?)+$'
for origin in "${origins[@]}"; do
  [[ $origin =~ $origin_re ]] || {
    printf 'Invalid origin "%s": use an exact https origin (no wildcard, port, path or trailing slash).\n' "$origin" >&2
    exit 2
  }
done

if [[ -n $domain || -n $zone_id ]]; then
  [[ -n $domain && -n $zone_id ]] || bad_usage
  [[ $domain =~ $origin_host_re ]] || {
    printf 'Invalid domain "%s": use a bare hostname such as media.example.com.\n' "$domain" >&2
    exit 2
  }
  [[ $zone_id =~ ^[[:xdigit:]]{32}$ ]] || {
    printf 'Invalid zone id: expected 32 hexadecimal characters.\n' >&2
    exit 2
  }
fi

origins_json=$(printf '"%s",' "${origins[@]}")
origins_json="[${origins_json%,}]"

public=brillipoint-prod-public
private=brillipoint-prod-private
policy=$(printf '{"rules":[{"allowed":{"origins":%s,"methods":["GET","HEAD","PUT"],"headers":["Content-Type"]},"maxAgeSeconds":3600}]}\n' "$origins_json")
if ! "$apply"; then
  printf 'Plan only (no Cloudflare requests):\n  Create if missing and replace CORS on %s and %s\n  %s\n  Enable r2.dev only on %s (interim public URL)\n' "$public" "$private" "$policy" "$public"
  [[ -z $domain ]] || printf '  Connect custom domain %s to %s (zone %s, min TLS 1.2)\n' "$domain" "$public" "$zone_id"
  exit 0
fi

script_dir=$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)
bash "$script_dir/r2-create-buckets.sh" prod --apply
source "$script_dir/lib/r2-wrangler.sh"
r2_init_wrangler
export NO_COLOR=1 TERM=dumb LC_ALL=C
printf '%s\n' "$policy" > "$scratch/cors.json"

# Preflight both roles before changing CORS or enabling public access. Never remove or reconfigure an
# existing custom domain; report unexpected exposure for operator review. Only the requested domain
# may already be connected, and only to the public bucket.
check_domains() {
  local bucket=$1 allowed=$2 out line
  local found=()
  out=$(r2_wrangler domain list "$bucket" 2>/dev/null) || fail "Could not inspect custom domains on $bucket."
  if grep -Fxq 'There are no custom domains connected to this bucket.' <<< "$out"; then
    printf 'none\n'
    return 0
  fi
  [[ -n $allowed ]] || fail "Unexpected custom domains on $bucket. No CORS or access changes applied."
  while IFS= read -r line; do
    if [[ $line =~ ^domain:[[:space:]]+([^[:space:]]+)$ ]]; then
      found+=("${BASH_REMATCH[1]}")
    fi
  done <<< "$out"
  [[ ${#found[@]} == 1 && ${found[0]} == "$allowed" ]] ||
    fail "Unexpected custom domains on $bucket. No CORS or access changes applied."
  printf 'present\n'
}

check_domains "$private" '' >/dev/null || exit 1
public_domain_state=$(check_domains "$public" "$domain") || exit 1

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

# Both prod policies are owned by this command: replace rather than parsing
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
if [[ -n $domain ]]; then
  if [[ $public_domain_state == none ]]; then
    r2_wrangler domain add "$public" --domain "$domain" --zone-id "$zone_id" --min-tls 1.2 --force >/dev/null 2>&1 ||
      fail "Could not connect $domain to $public. Check that the zone is active in this account and rerun."
    printf 'Custom domain connected: https://%s (it can take a few minutes to become active)\n' "$domain"
  else
    printf 'Custom domain already connected: https://%s\n' "$domain"
  fi
fi

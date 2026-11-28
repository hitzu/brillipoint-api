#!/usr/bin/env bash
set -euo pipefail

usage() {
  cat <<'HELP'
Usage: r2-configure-local.sh [--origin http://localhost:4000] [--apply]

Without --apply, print an offline plan. With --apply, configure browser
GET/HEAD/PUT with Content-Type on both existing local buckets, and enable the
public development URL on brillipoint-local-public only.
Use an explicit HTTP loopback origin with a port. The default matches the
frontend development command. No wildcard or remote origin is accepted.
Apply requires CLOUDFLARE_ACCOUNT_ID and a Wrangler OAuth session. If existing
CORS differs, or a local bucket has unexpected exposure, stop without writing.
Does not create buckets, touch prod/DNS, copy files, or issue credentials.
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
  printf 'Plan only (no Cloudflare requests):\n  CORS on %s and %s\n  %s\n  Enable r2.dev only on %s\n' "$public" "$private" "$policy" "$public"
  exit 0
fi

script_dir=$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)
source "$script_dir/lib/r2-wrangler.sh"
r2_init_wrangler
export NO_COLOR=1 TERM=dumb LC_ALL=C
printf '%s\n' "$policy" > "$scratch/cors.json"

# Wrangler currently renders labeled rows rather than JSON for CORS. Only
# recognize our exact single rule (method order/header case may be normalized).
cors_matches() {
  awk -v origin="$origin" '
    /^allowed_origins:[[:space:]]*/ {
      sub(/^allowed_origins:[[:space:]]*/, "")
      if ($0 == origin) valid++
      fields++
    }
    /^allowed_methods:[[:space:]]*/ {
      sub(/^allowed_methods:[[:space:]]*/, "")
      n = split($0, methods, /,[[:space:]]*/)
      for (i=1; i<=n; i++) seen[methods[i]]++
      if (n == 3 && seen["GET"] == 1 && seen["HEAD"] == 1 && seen["PUT"] == 1) valid++
      fields++
    }
    /^allowed_headers:[[:space:]]*/ {
      sub(/^allowed_headers:[[:space:]]*/, "")
      if (tolower($0) == "content-type") valid++
      fields++
    }
    /^exposed_headers:[[:space:]]*\(no exposed headers\)$/ { valid++; fields++ }
    /^max_age_seconds:[[:space:]]*3600$/ { valid++; fields++ }
    END { exit !(valid == 5 && fields == 5) }
  '
}

# Preflight both roles before any change. Never remove or reconfigure an
# existing custom domain; report unexpected exposure for operator review.
for bucket in "$private" "$public"; do
  domains=$(r2_wrangler domain list "$bucket" 2>/dev/null) || fail "Could not inspect custom domains on $bucket."
  grep -Fxq 'There are no custom domains connected to this bucket.' <<< "$domains" ||
    fail "Unexpected custom domains on $bucket. No changes applied."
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
[[ $private_url == disabled ]] || fail "Private bucket has r2.dev enabled. No changes applied."
public_url=$(read_dev_url "$public") || fail "Could not verify public r2.dev status."

# Match the provider's missing-policy response for this exact bucket. Ignore
# only Wrangler presentation lines; contradictory/unknown diagnostics fail closed.
cors_is_missing_error() {
  local bucket=$1
  awk -v endpoint="/accounts/$CLOUDFLARE_ACCOUNT_ID/r2/buckets/$bucket/cors" \
    -v listing="Listing CORS rules for bucket '$bucket'..." \
    -v esc="$(printf '\033')" '
      # Wrangler 4.169.0 forces esbuild color output even with NO_COLOR.
      # Remove only ANSI SGR styling; leave other control sequences unreadable.
      {
        gsub(esc "[[][0-9;]*m", "")
        sub(/^[[:space:]]+/, "")
        sub(/[[:space:]]+$/, "")
      }
      $0 == "" || $0 == listing { next }
      /^⛅️?[[:space:]]+wrangler [0-9]+\.[0-9]+\.[0-9]+$/ || /^(─)+$/ { next }
      $0 == "If you think this is a bug, please open an issue at:" ||
      $0 == "https://github.com/cloudflare/workers-sdk/issues/new/choose" { next }
      /^🪵[[:space:]]+Logs were written to "[^"]+"$/ { next }
      { sub(/^✘[[:space:]]+\[ERROR\][[:space:]]+/, "") }
      $0 == "A request to the Cloudflare API (" endpoint ") failed." { api_errors++; next }
      $0 == "The CORS configuration does not exist. [code: 10059]" { missing++; next }
      { unexpected++ }
      END { exit !(api_errors == 1 && missing == 1 && !unexpected) }
    '
}

missing_cors=()
for bucket in "$public" "$private"; do
  if ! current=$(r2_wrangler cors list "$bucket" 2>"$scratch/cors.error"); then
    # Wrangler can report a missing policy as a nonzero Cloudflare API
    # response rather than the success-path message below.
    diagnostic=$(printf '%s\n' "$current"; cat "$scratch/cors.error")
    if cors_is_missing_error "$bucket" <<< "$diagnostic"; then
      missing_cors+=("$bucket")
      continue
    fi
    fail "Could not inspect CORS on $bucket."
  fi
  if grep -Fxq "There is no CORS configuration defined for bucket '$bucket'." <<< "$current" &&
    ! grep -q '^allowed_' <<< "$current"; then
    missing_cors+=("$bucket")
  elif cors_matches <<< "$current"; then
    printf 'CORS already matches: %s\n' "$bucket"
  else
    fail "Existing CORS differs on $bucket. No changes applied."
  fi
done

for bucket in "${missing_cors[@]+"${missing_cors[@]}"}"; do
  r2_wrangler cors set "$bucket" --file "$scratch/cors.json" --force >/dev/null 2>&1 ||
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

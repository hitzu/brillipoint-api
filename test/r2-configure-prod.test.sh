#!/usr/bin/env bash
set -euo pipefail
root=$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")/.." && pwd)
scratch=$(mktemp -d)
trap 'rm -r -- "$scratch"' EXIT
mkdir -p "$scratch/bin" "$scratch/home" "$scratch/state"

# Fake wrangler: records every call in $TRACE and keeps bucket state in $STATE.
cat > "$scratch/bin/wrangler" <<'WRANGLER'
#!/usr/bin/env bash
set -euo pipefail
[[ $1 == --config && $3 == r2 && $4 == bucket ]]
grep -q '"account_id":"22222222222222222222222222222222"' "$2"
[[ -z ${CLOUDFLARE_API_TOKEN+x} ]]
if [[ $5 == info || $5 == create ]]; then
  bucket=$6
  [[ $bucket == brillipoint-prod-public || $bucket == brillipoint-prod-private ]]
  printf '%s %s\n' "$5" "$bucket" >> "$TRACE"
  if [[ $5 == info ]]; then
    [[ $7 == --json ]]
    if [[ ! -e "$STATE/$bucket.exists" ]]; then
      echo 'The specified bucket does not exist. [code: 10006]' >&2
      exit 1
    fi
  else
    [[ $7 == --update-config=false ]]
    touch "$STATE/$bucket.exists"
  fi
  exit 0
fi
bucket=$7
[[ $bucket == brillipoint-prod-public || $bucket == brillipoint-prod-private ]]
printf '%s %s %s\n' "$5" "$6" "$bucket" >> "$TRACE"
case "$5/$6" in
  domain/list)
    if [[ ${DRIFT:-} == custom && $bucket == *-private ]]; then
      printf 'domain:  receipts.example.test\n'
    elif [[ ${DRIFT:-} == otherdomain && $bucket == *-public ]]; then
      printf 'domain:  other.example.test\n'
    elif [[ -e "$STATE/$bucket.domain" ]]; then
      printf 'domain:  %s\n' "$(cat "$STATE/$bucket.domain")"
    else
      printf 'There are no custom domains connected to this bucket.\n'
    fi ;;
  dev-url/get)
    if [[ ( ${DRIFT:-} == exposed && $bucket == *-private ) || -e "$STATE/$bucket.enabled" ]]; then
      printf "Public access is enabled at 'https://pub-prod-example.r2.dev'.\n"
    else
      printf 'Public access via the r2.dev URL is disabled.\n'
    fi ;;
  domain/add)
    [[ $bucket == brillipoint-prod-public && $8 == --domain && ${10} == --zone-id && ${11} == 0123456789abcdef0123456789abcdef ]]
    [[ ${12} == --min-tls && ${13} == 1.2 && ${14} == --force ]]
    printf '%s' "$9" > "$STATE/$bucket.domain" ;;
  dev-url/enable)
    [[ $bucket == brillipoint-prod-public && $8 == --force ]]
    touch "$STATE/$bucket.enabled" ;;
  cors/set)
    [[ $8 == --file && ${10} == --force ]]
    cp "$9" "$STATE/$bucket.cors" ;;
  *) exit 93 ;;
esac
WRANGLER
chmod +x "$scratch/bin/wrangler"

run() {
  local expected=$1 actual=0
  shift
  : > "$scratch/trace"
  env -i PATH="$scratch/bin:/usr/bin:/bin" HOME="$scratch/home" TMPDIR="$scratch" TRACE="$scratch/trace" STATE="$scratch/state" DRIFT="${DRIFT:-}" CLOUDFLARE_ACCOUNT_ID="${ACCOUNT:-22222222222222222222222222222222}" CLOUDFLARE_API_TOKEN=synthetic /bin/bash "$root/scripts/r2-configure-prod.sh" "$@" >"$scratch/out" 2>"$scratch/err" || actual=$?
  if [[ $actual != "$expected" ]]; then
    printf 'Expected exit %s, got %s\n' "$expected" "$actual" >&2
    cat "$scratch/err" >&2
    exit 1
  fi
}
reset_state() { rm -f "$scratch"/state/*; : > "$scratch/trace"; }

# The plan is offline and names the prod buckets, origins and the interim r2.dev URL.
run 0 --origin https://app.example.com --origin https://www.example.com
[[ ! -s $scratch/trace ]]
grep -q 'brillipoint-prod-public' "$scratch/out"
grep -q '"origins":\["https://app.example.com","https://www.example.com"\]' "$scratch/out"
grep -q 'Enable r2.dev only on brillipoint-prod-public' "$scratch/out"

# Origins are required and strictly validated; nothing reaches Cloudflare.
run 2
run 2 --apply
for bad in http://app.example.com 'https://*.example.com' https://app.example.com/ https://app.example.com:443 https://app.example.com/path https://localhost https://-bad.example.com 'https://a b.example.com'; do
  run 2 --origin "$bad" --apply
  [[ ! -s $scratch/trace ]]
done
run 2 --origin https://a.example.com --origin https://b.example.com --origin https://c.example.com --origin https://d.example.com --origin https://e.example.com --origin https://f.example.com

# Apply needs the account id.
ACCOUNT=not-an-id run 2 --origin https://app.example.com --apply

# Apply creates both buckets, sets CORS on both and enables r2.dev on the public one only.
reset_state
run 0 --origin https://app.example.com --apply
grep -qx 'create brillipoint-prod-public' "$scratch/trace"
grep -qx 'create brillipoint-prod-private' "$scratch/trace"
grep -qx 'cors set brillipoint-prod-public' "$scratch/trace"
grep -qx 'cors set brillipoint-prod-private' "$scratch/trace"
grep -qx 'dev-url enable brillipoint-prod-public' "$scratch/trace"
! grep -q 'dev-url enable brillipoint-prod-private' "$scratch/trace"
grep -q 'Public URL: https://pub-prod-example.r2.dev' "$scratch/out"
grep -q '"origins":\["https://app.example.com"\]' "$scratch/state/brillipoint-prod-public.cors"
cmp "$scratch/state/brillipoint-prod-public.cors" "$scratch/state/brillipoint-prod-private.cors"

# A second run changes nothing: no creates and no r2.dev enable.
run 0 --origin https://app.example.com --apply
! grep -q '^create ' "$scratch/trace"
! grep -q 'dev-url enable' "$scratch/trace"

# Drift stops configuration before any CORS write.
reset_state
DRIFT=custom run 1 --origin https://app.example.com --apply
! grep -q 'cors set' "$scratch/trace"
reset_state
DRIFT=exposed run 1 --origin https://app.example.com --apply
! grep -q 'cors set' "$scratch/trace"
! grep -q 'dev-url enable' "$scratch/trace"

# --domain: plan names it, inputs are validated, apply connects it once and only to the public bucket.
ZONE=0123456789abcdef0123456789abcdef
run 0 --origin https://app.example.com --domain media.example.com --zone-id "$ZONE"
[[ ! -s $scratch/trace ]]
grep -q "Connect custom domain media.example.com to brillipoint-prod-public" "$scratch/out"
run 2 --origin https://app.example.com --domain media.example.com
run 2 --origin https://app.example.com --zone-id "$ZONE"
run 2 --origin https://app.example.com --domain 'https://media.example.com' --zone-id "$ZONE"
run 2 --origin https://app.example.com --domain media.example.com --zone-id not-a-zone

reset_state
run 0 --origin https://app.example.com --domain media.example.com --zone-id "$ZONE" --apply
grep -qx 'domain add brillipoint-prod-public' "$scratch/trace"
! grep -q 'domain add brillipoint-prod-private' "$scratch/trace"
grep -q 'Custom domain connected: https://media.example.com' "$scratch/out"
run 0 --origin https://app.example.com --domain media.example.com --zone-id "$ZONE" --apply
! grep -q 'domain add' "$scratch/trace"
grep -q 'Custom domain already connected' "$scratch/out"

reset_state
DRIFT=otherdomain run 1 --origin https://app.example.com --domain media.example.com --zone-id "$ZONE" --apply
! grep -q 'cors set' "$scratch/trace"
! grep -q 'domain add' "$scratch/trace"
reset_state
DRIFT=custom run 1 --origin https://app.example.com --domain media.example.com --zone-id "$ZONE" --apply
! grep -q 'cors set' "$scratch/trace"

echo 'r2-configure-prod.test.sh: ok'

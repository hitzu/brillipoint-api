#!/usr/bin/env bash
set -euo pipefail
root=$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")/.." && pwd)
scratch=$(mktemp -d)
trap 'rm -r -- "$scratch"' EXIT
mkdir -p "$scratch/bin" "$scratch/home" "$scratch/state"

cat > "$scratch/bin/wrangler" <<'WRANGLER'
#!/usr/bin/env bash
set -euo pipefail
[[ $1 == --config && $3 == r2 && $4 == bucket ]]
grep -q '"account_id":"11111111111111111111111111111111"' "$2"
[[ -z ${CLOUDFLARE_API_TOKEN+x} ]]
bucket=$7
[[ $bucket == brillipoint-local-public || $bucket == brillipoint-local-private ]]
printf '%s %s %s\n' "$5" "$6" "$bucket" >> "$TRACE"
case "$5/$6" in
  domain/list)
    if [[ ${DRIFT:-} == unknown-domain ]]; then
      printf 'Unrecognized domain status\n'
    elif [[ ${DRIFT:-} == custom && $bucket == *-private ]]; then
      printf 'domain:  receipts.example.test\n'
    else
      printf 'There are no custom domains connected to this bucket.\n'
    fi ;;
  dev-url/get)
    if [[ ${DRIFT:-} == unknown-url ]]; then
      printf 'Unrecognized managed URL status\n'
    elif [[ ( ${DRIFT:-} == exposed && $bucket == *-private ) || -e "$STATE/$bucket.enabled" ]]; then
      printf "Public access is enabled at 'https://pub-local-example.r2.dev'.\n"
    else
      printf 'Public access via the r2.dev URL is disabled.\n'
    fi ;;
  dev-url/enable)
    [[ $bucket == brillipoint-local-public && $8 == --force ]]
    touch "$STATE/$bucket.enabled" ;;
  cors/list)
    if [[ ${DRIFT:-} == unknown-cors ]]; then
      printf 'Unrecognized CORS status\n'
    elif [[ ${DRIFT:-} == cors && $bucket == *-private ]]; then
      printf 'allowed_origins:      http://localhost:9999\n'
    elif [[ -f "$STATE/$bucket.cors" ]]; then
      origin=$(sed -n 's/.*"origins":\["\([^"]*\)"\].*/\1/p' "$STATE/$bucket.cors")
      printf 'allowed_origins:  %s\nallowed_methods:  HEAD, GET, PUT\nallowed_headers:  content-type\nexposed_headers:  (no exposed headers)\nmax_age_seconds:  3600\n' "$origin"
    else
      printf "There is no CORS configuration defined for bucket '%s'.\n" "$bucket"
    fi ;;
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
  env -i PATH="$scratch/bin:/usr/bin:/bin" HOME="$scratch/home" TMPDIR="$scratch" TRACE="$scratch/trace" STATE="$scratch/state" DRIFT="${DRIFT:-}" CLOUDFLARE_ACCOUNT_ID="${ACCOUNT:-11111111111111111111111111111111}" CLOUDFLARE_API_TOKEN=synthetic /bin/bash "$root/scripts/r2-configure-local.sh" "$@" >"$scratch/out" 2>"$scratch/err" || actual=$?
  if [[ $actual != "$expected" ]]; then
    printf 'Expected exit %s, got %s\n' "$expected" "$actual" >&2
    cat "$scratch/err" >&2
    exit 1
  fi
}

run 0
grep -Fq 'http://localhost:4000' "$scratch/out"
run 2 --origin '*'
run 2 --origin 'https://example.test'
run 2 --origin 'http://localhost:99999'
ACCOUNT=wrong run 2 --apply
[[ ! -e "$scratch/trace" ]]

for drift in custom exposed cors unknown-domain unknown-url unknown-cors; do
  DRIFT="$drift" run 1 --apply
  [[ -z "$(ls -A "$scratch/state")" ]]
done
! grep -Eq '^(dev-url enable|cors set)' "$scratch/trace"

run 0 --origin http://127.0.0.1:5020 --apply
for role in public private; do
  grep -Fq '"origins":["http://127.0.0.1:5020"]' "$scratch/state/brillipoint-local-$role.cors"
  grep -Fq '"methods":["GET","HEAD","PUT"]' "$scratch/state/brillipoint-local-$role.cors"
  grep -Fq '"headers":["Content-Type"]' "$scratch/state/brillipoint-local-$role.cors"
done
[[ -e "$scratch/state/brillipoint-local-public.enabled" ]]
[[ ! -e "$scratch/state/brillipoint-local-private.enabled" ]]
grep -Fxq 'Public URL: https://pub-local-example.r2.dev' "$scratch/out"
run 0 --origin http://127.0.0.1:5020 --apply
[[ $(grep -c '^cors set ' "$scratch/trace") == 2 ]]
[[ $(grep -c '^dev-url enable ' "$scratch/trace") == 1 ]]
run 1 --apply
[[ $(grep -c '^cors set ' "$scratch/trace") == 2 ]]
printf 'Local R2 CORS and public access: all offline checks passed.\n'

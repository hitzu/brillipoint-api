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
    if [[ ${DRIFT:-} == auth ]]; then
      printf 'Access denied. [code: 10003]\n' >&2
      exit 1
    elif [[ ${DRIFT:-} == network ]]; then
      printf 'Connection interrupted.\n' >&2
      exit 1
    elif [[ ${DRIFT:-} == mixed-network || ${DRIFT:-} == mixed-policy || ${DRIFT:-} == non-sgr ]]; then
      printf '✘ [ERROR] A request to the Cloudflare API (/accounts/%s/r2/buckets/%s/cors) failed.\n' "$CLOUDFLARE_ACCOUNT_ID" "$bucket" >&2
      printf '  \033[1mThe CORS configuration does not exist.\033[0m [code: 10059]\n' >&2
      case "$DRIFT" in
        mixed-network) printf '\033[31mConnection interrupted.\033[m\n' >&2 ;;
        mixed-policy) printf '\033[1mallowed_origins: https://existing.example\033[0m\n' >&2 ;;
        non-sgr) printf '\033[2K' >&2 ;;
      esac
      exit 1
    elif [[ ${DRIFT:-} == mixed-code ]]; then
      printf '  The CORS configuration does not exist. [code: 10059]\nAccess denied. [code: 10003]\n' >&2
      exit 1
    elif [[ ${DRIFT:-} == wrong-message ]]; then
      printf 'An unexpected error occurred. [code: 10059]\n' >&2
      exit 1
    elif [[ ${DRIFT:-} == unknown-cors ]]; then
      printf 'Unrecognized CORS status\n'
    elif [[ ${DRIFT:-} == cors && $bucket == *-private ]]; then
      printf 'allowed_origins:      http://localhost:9999\n'
    elif [[ -f "$STATE/$bucket.cors" ]]; then
      origin=$(sed -n 's/.*"origins":\["\([^"]*\)"\].*/\1/p' "$STATE/$bucket.cors")
      printf 'allowed_origins:  %s\nallowed_methods:  HEAD, GET, PUT\nallowed_headers:  content-type\nexposed_headers:  (no exposed headers)\nmax_age_seconds:  3600\n' "$origin"
    elif [[ ${EMPTY_STYLE:-} == success ]]; then
      printf "There is no CORS configuration defined for bucket '%s'.\n" "$bucket"
    else
      printf "⛅️ wrangler 4.169.0\n────────────────────\nListing CORS rules for bucket '%s'...\n" "$bucket"
      if [[ ${EMPTY_STYLE:-} == plain-error ]]; then
        printf '✘ [ERROR] A request to the Cloudflare API (/accounts/%s/r2/buckets/%s/cors) failed.\n\n' "$CLOUDFLARE_ACCOUNT_ID" "$bucket" >&2
        printf '  The CORS configuration does not exist. [code: 10059]\n\n' >&2
      else
        printf '\033[31m✘ \033[0m[\033[31;1mERROR\033[0m] A request to the Cloudflare API (/accounts/%s/r2/buckets/%s/cors) failed.\n\n' "$CLOUDFLARE_ACCOUNT_ID" "$bucket" >&2
        printf '  \033[1mThe CORS configuration does not exist.\033[0m [code: 10059]\033[m\n\n' >&2
      fi
      printf '  If you think this is a bug, please open an issue at:\n' >&2
      printf '  https://github.com/cloudflare/workers-sdk/issues/new/choose\n\n' >&2
      printf '🪵  Logs were written to "/tmp/wrangler-offline-test.log"\n' >&2
      exit 1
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
  env -i PATH="$scratch/bin:/usr/bin:/bin" HOME="$scratch/home" TMPDIR="$scratch" TRACE="$scratch/trace" STATE="$scratch/state" DRIFT="${DRIFT:-}" EMPTY_STYLE="${EMPTY_STYLE:-}" CLOUDFLARE_ACCOUNT_ID="${ACCOUNT:-11111111111111111111111111111111}" CLOUDFLARE_API_TOKEN=synthetic /bin/bash "$root/scripts/r2-configure-local.sh" "$@" >"$scratch/out" 2>"$scratch/err" || actual=$?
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

for drift in custom exposed cors unknown-domain unknown-url unknown-cors auth network mixed-code wrong-message mixed-network mixed-policy non-sgr; do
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
mv "$scratch/state" "$scratch/provider-error-state"
mv "$scratch/trace" "$scratch/provider-error-trace"
mkdir "$scratch/state"
for style in success plain-error; do
  EMPTY_STYLE="$style" run 0 --apply
  [[ $(grep -c '^cors set ' "$scratch/trace") == 2 ]]
  [[ $(grep -c '^dev-url enable ' "$scratch/trace") == 1 ]]
  mv "$scratch/state" "$scratch/$style-state"
  mv "$scratch/trace" "$scratch/$style-trace"
  mkdir "$scratch/state"
done
printf 'Local R2 CORS and public access: all offline checks passed.\n'

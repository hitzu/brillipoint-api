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
if [[ $5 == info || $5 == create ]]; then
  bucket=$6
  [[ $bucket == brillipoint-local-public || $bucket == brillipoint-local-private ]]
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

touch "$scratch/state/brillipoint-local-public.exists" "$scratch/state/brillipoint-local-private.exists"
for drift in custom exposed unknown-domain unknown-url; do
  DRIFT="$drift" run 1 --apply
done
if grep -Eq '^(dev-url enable|cors set|create)' "$scratch/trace"; then exit 1; fi

rm "$scratch/state/brillipoint-local-public.exists"
echo 'old CORS' > "$scratch/state/brillipoint-local-private.cors"
run 0 --origin http://127.0.0.1:5020 --apply
for role in public private; do
  file="$scratch/state/brillipoint-local-$role"
  [[ -e "$file.exists" ]]
  grep -Fq '"origins":["http://127.0.0.1:5020"]' "$file.cors"
  grep -Fq '"methods":["GET","HEAD","PUT"]' "$file.cors"
  grep -Fq '"headers":["Content-Type"]' "$file.cors"
done
grep -Fxq 'Public URL: https://pub-local-example.r2.dev' "$scratch/out"
run 0 --apply
[[ $(grep -c '^create ' "$scratch/trace") == 1 ]]
[[ $(grep -c '^dev-url enable ' "$scratch/trace") == 1 ]]
[[ ! -e "$scratch/state/brillipoint-local-private.enabled" ]]
for role in public private; do
  grep -Fq '"origins":["http://localhost:4000"]' "$scratch/state/brillipoint-local-$role.cors"
done
printf 'Local R2 provisioning: all offline checks passed.\n'

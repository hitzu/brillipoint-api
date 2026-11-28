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
[[ -z ${CLOUDFLARE_API_TOKEN+x} && -z ${CF_API_TOKEN+x} ]]
action=$5
name=$6
printf '%s %s\n' "$action" "$name" >> "$TRACE"
case "$action" in
  info)
    [[ $7 == --json ]]
    if [[ ${DENY:-} == yes || ${DENY:-} == "$name" ]]; then
      printf 'Denied [code: 10000] sentinel-that-must-not-leak\n' >&2
      exit 1
    fi
    if [[ -e $STATE/$name ]]; then
      printf '{"name":"%s"}\n' "$name"
    else
      printf 'The specified bucket does not exist. [code: 10006]\n' >&2
      exit 1
    fi ;;
  create)
    [[ $7 == --update-config=false ]]
    [[ ${FAIL_CREATE:-} != "$name" ]] || exit 1
    : > "$STATE/$name" ;;
  *) exit 93 ;;
esac
WRANGLER
chmod +x "$scratch/bin/wrangler"

run() {
  env -i PATH="$scratch/bin:/usr/bin:/bin" \
    HOME="$scratch/home" TMPDIR="$scratch" \
    STATE="${FIXTURE_STATE:-$scratch/state}" TRACE="$scratch/trace" \
    CLOUDFLARE_ACCOUNT_ID="${ACCOUNT:-11111111111111111111111111111111}" \
    CLOUDFLARE_API_TOKEN=synthetic-token CF_API_TOKEN=synthetic-token-alias \
    DENY="${DENY:-no}" FAIL_CREATE="${FAIL_CREATE:-}" \
    /bin/bash "$root/scripts/r2-create-buckets.sh" "$@"
}

status() {
  local actual=0
  run "$@" >"$scratch/out" 2>"$scratch/err" || actual=$?
  [[ $actual == "$expected" ]] || {
    printf 'Expected exit %s, got %s\n' "$expected" "$actual" >&2
    cat "$scratch/err" >&2
    exit 1
  }
}

expected=0 status local
grep -Fxq '  brillipoint-local-public' "$scratch/out"
grep -Fxq '  brillipoint-local-private' "$scratch/out"
[[ ! -e $scratch/trace ]]

expected=2 status staging --apply
expected=2 status local ""
expected=2 ACCOUNT=invalid status prod --apply
[[ ! -e $scratch/trace ]]

expected=0 status local --apply
expected=0 status local --apply
expected=0 status prod --apply
expected=0 status prod --apply
grep '^create ' "$scratch/trace" > "$scratch/creates"
printf '%s\n' \
  'create brillipoint-local-public' 'create brillipoint-local-private' \
  'create brillipoint-prod-public' 'create brillipoint-prod-private' > "$scratch/want"
diff -u "$scratch/want" "$scratch/creates"
[[ $(find "$scratch/state" -type f | wc -l | tr -d ' ') == 4 ]]
grep -Fxq 'Already exists: brillipoint-prod-private' "$scratch/out"

expected=1 DENY=yes status prod --apply
grep -Fq 'Could not inspect brillipoint-prod-public' "$scratch/err"
! grep -Fq 'sentinel-that-must-not-leak' "$scratch/err"
[[ $(tail -1 "$scratch/trace") == 'info brillipoint-prod-public' ]]
mkdir "$scratch/partial"
export FIXTURE_STATE="$scratch/partial"
expected=1 DENY=brillipoint-local-private status local --apply
[[ ! -e $FIXTURE_STATE/brillipoint-local-public ]]
[[ ! -e $FIXTURE_STATE/brillipoint-local-private ]]

expected=1 FAIL_CREATE=brillipoint-local-private status local --apply
[[ -e $FIXTURE_STATE/brillipoint-local-public ]]
[[ ! -e $FIXTURE_STATE/brillipoint-local-private ]]
expected=0 status local --apply
grep -Fxq 'Already exists: brillipoint-local-public' "$scratch/out"
grep -Fxq 'Created: brillipoint-local-private' "$scratch/out"
[[ -e $FIXTURE_STATE/brillipoint-local-private ]]

printf 'R2 bucket creation: all offline checks passed.\n'

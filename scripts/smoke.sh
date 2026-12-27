#!/usr/bin/env bash
set -euo pipefail

BASE_URL="${1:-${BASE_URL:-}}"
if [[ $# -gt 1 || -z "$BASE_URL" ]]; then
  echo "Usage: $0 BASE_URL" >&2
  exit 2
fi

BASE_URL="${BASE_URL%/}"

check() {
  local path="$1"
  local response status body
  response="$(curl -sS --max-time 30 -w $'\n%{http_code}' "${BASE_URL}${path}")"
  status="${response##*$'\n'}"
  body="${response%$'\n'*}"

  if [[ "$status" != 200 ]]; then
    echo "FAIL ${path}: expected HTTP 200, received ${status}" >&2
    exit 1
  fi
  if [[ "$path" == /api/health && "${body//[[:space:]]/}" != '{"ok":true}' ]]; then
    echo "FAIL ${path}: expected a healthy database" >&2
    exit 1
  fi

  echo "PASS ${path}: HTTP ${status}"
}

check_login_redirect() {
  local path="$1" response status target
  response="$(curl -sS --max-time 30 -o /dev/null -w '%{http_code} %{redirect_url}' "${BASE_URL}${path}")"
  status="${response%% *}"
  target="${response#* }"
  if [[ ! "$status" =~ ^30[12378]$ || "${target%%\?*}" != "${BASE_URL}/fa/login" ]]; then
    echo "FAIL ${path}: expected login redirect, received ${response}" >&2
    exit 1
  fi
  echo "PASS ${path}: HTTP ${status} to /fa/login"
}

check /api/health
check /fa
check /en
check /fa/tournaments
check /en/tournaments
check /fa/blog
check /en/blog
check /fa/demo-guide
check /en/demo-guide
check_login_redirect /fa/wallet
check_login_redirect /fa/registrations

callback_status="$(curl -sS --max-time 30 -o /dev/null -w '%{http_code}' "${BASE_URL}/api/payments/callback")"
if [[ ! "$callback_status" =~ ^[1-4][0-9]{2}$ ]]; then
  echo "FAIL /api/payments/callback: expected non-5xx, received ${callback_status}" >&2
  exit 1
fi
echo "PASS /api/payments/callback without parameters: HTTP ${callback_status}"

# One real tournament detail page: take the first linked slug from the list,
# falling back to a seeded tournament slug.
TOURNAMENT_PATH="$(curl -sS --max-time 30 "${BASE_URL}/fa/tournaments" \
  | grep -oE 'href="/fa/tournaments/[A-Za-z0-9_-]+"' \
  | head -n 1 \
  | sed -E 's/href="([^"]+)"/\1/' || true)"
if [[ -z "${TOURNAMENT_PATH}" ]]; then
  TOURNAMENT_PATH="/fa/tournaments/tehran-classical-championship-sample"
fi
check "${TOURNAMENT_PATH}"

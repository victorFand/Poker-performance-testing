#!/usr/bin/env bash
# Run poker load tests. Allocate session runs first (mandatory); then FPS steps. Pass step names to run only those; no args = all steps.
#
# Examples:
#   ./run-tests.sh                    # allocate_session + all FPS steps
#   ./run-tests.sh get_balance        # allocate_session + get_balance
#   ./run-tests.sh get_balance credit_funds
#   FPS_API=https://fps.example.com ./run-tests.sh get_balance
#
# After the run, an HTML report is written to history/report-YYYY-MM-DDTHH-mm-ss.html (or set REPORT_PATH).
#
# TLS: Internal FPS host often uses a cert not in system trust. We skip verify for local runs.
#      To use proper certs instead: set SSL_CERT_FILE or add your CA to the system keychain and
#      run with K6_INSECURE_SKIP_TLS_VERIFY=false (or unset).
#
set -e
cd "$(dirname "$0")"

# Load .env if present (FPS_API, TOTAL_USERS, DURATION, RPS, TEST_NAME, etc.)
if [[ -f .env ]]; then
  set -a
  source .env
  set +a
fi

if [[ $# -gt 0 ]]; then
  STEPS=$(IFS=,; echo "$*")
  export STEPS
  echo "Running steps: $STEPS"
else
  if [[ -n "${STEPS:-}" ]]; then
    echo "Running steps (from .env): $STEPS"
  else
    unset STEPS
    echo "Running all steps"
  fi
fi

# Skip TLS verify for *.fndlint.net / internal certs (dev). Unset or set to false for production.
export K6_INSECURE_SKIP_TLS_VERIFY="${K6_INSECURE_SKIP_TLS_VERIFY:-true}"

mkdir -p history
npm run build:poker
k6 run dist/fps-poker-load.js
K6_EXIT=$?
if [[ $K6_EXIT -eq 0 ]] && [[ -f scripts/html-to-pdf.js ]]; then
  LATEST_REPORT=$(ls -t history/report-*.html 2>/dev/null | head -1)
  if [[ -n "$LATEST_REPORT" && -f "$LATEST_REPORT" ]]; then
    echo "Converting latest report to PDF..."
    if node scripts/html-to-pdf.js "$LATEST_REPORT"; then
      echo "PDF written to historypdf/$(basename "$LATEST_REPORT" .html).pdf"
    else
      echo "PDF conversion failed (HTML report is in history/)."
    fi
  fi
fi
exit $K6_EXIT

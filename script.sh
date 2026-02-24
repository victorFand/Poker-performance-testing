#!/usr/bin/env bash
set -e
cd "$(dirname "$0")"

echo "==> Installing npm dependencies..."
npm install

echo "==> Checking for k6..."
if command -v k6 >/dev/null 2>&1; then
  echo "    k6 already installed: $(k6 version)"
else
  echo "==> Installing k6..."
  if [[ "$(uname)" == "Darwin" ]]; then
    if command -v brew >/dev/null 2>&1; then
      brew install k6
    else
      echo "    Homebrew not found. Install k6 manually: https://k6.io/docs/get-started/installation/"
      exit 1
    fi
  else
    echo "    Install k6 manually: https://k6.io/docs/get-started/installation/"
    echo "    e.g. Linux: sudo gpg -k && sudo apt-key adv --keyserver hkp://keyserver.ubuntu.com:80 --recv-keys C5AD17C747E3415A3642D57D77C6C491D6AC1D69 && echo 'deb https://dl.k6.io/deb stable main' | sudo tee /etc/apt/sources.list.d/k6.list && sudo apt-get update && sudo apt-get install k6"
    exit 1
  fi
fi

echo "==> Type-check and build..."
npm run typecheck
npm run build
npm run build:poker

echo "==> Done. Run tests with: npm test  or  npm run test:poker"

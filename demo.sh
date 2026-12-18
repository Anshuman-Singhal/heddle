#!/usr/bin/env bash
# Scripted tour: tests, three structures, analysis, exports.
set -euo pipefail
cd "$(dirname "$0")"

echo "== tests =="
npm test --silent 2>&1 | tail -4

echo
echo "== cellular twill, rule 30 (ASCII drawdown) =="
node bin/heddle.js generate --pattern cellular-twill --rule 30 --seed 7 \
  --ends 48 --picks 24 --warp "#1d3557,#e63946" --weft "#f1faee" --show

echo
echo "== point twill with Fibonacci color order, exported as WIF =="
node bin/heddle.js generate --pattern point-twill --shafts 8 \
  --ends 64 --picks 64 --color-order fibonacci \
  --warp "#264653,#2a9d8f,#e9c46a" --weft "#14213d" \
  --out /tmp/heddle-point-twill.wif

echo
echo "== re-importing that WIF and analyzing it =="
node bin/heddle.js analyze /tmp/heddle-point-twill.wif

echo
echo "== satin: the coprime-step rule, enforced =="
node bin/heddle.js generate --pattern satin --shafts 8 --step 3 --ends 40 --picks 40
node bin/heddle.js generate --pattern satin --shafts 6 --step 2 || true

echo
echo "== sett recommendation =="
node bin/heddle.js sett --wraps 16 --structure twill

echo
echo "For the interactive editor: node server.js, then open http://localhost:4173"

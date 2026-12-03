#!/usr/bin/env bash
# SEC-01: unit suites, then API end-to-end, against the local test containers.
export NODE_PATH='F:\Code\dss-universe-ch2\node_modules\.pnpm\node_modules'
N=(fnm exec --using=24.22.3 --)
OUT="$1"
cd /f/Code/dss-universe-ch2
run() { name="$1"; shift; "$@" > "$OUT/test-$name.txt" 2>&1; echo "$name exit $?" >> "$OUT/test-summary.txt"; }
(cd apps/api && run api-unit "${N[@]}" node node_modules/jest/bin/jest.js src)
for pkg in web editor worker; do
  dir=apps/$pkg; [ "$pkg" = editor ] && dir=packages/editor
  (cd $dir && run $pkg "${N[@]}" node node_modules/vitest/vitest.mjs run --testTimeout=30000)
done
(cd packages/storage && run storage "${N[@]}" node node_modules/vitest/vitest.mjs run --maxWorkers=2)
(cd apps/api && DATABASE_URL=postgresql://dss_test:dss_test@127.0.0.1:5435/dss_test REDIS_HOST=127.0.0.1 REDIS_PORT=6381 \
  run api-e2e "${N[@]}" node node_modules/jest/bin/jest.js --config ./test/jest-e2e.json --runInBand --forceExit --testTimeout=30000)
echo done >> "$OUT/test-summary.txt"

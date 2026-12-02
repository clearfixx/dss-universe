#!/usr/bin/env bash
# SEC-01: lint, typecheck, build and policy tests in one pass (local only).
export NODE_PATH='F:\Code\dss-universe-ch2\node_modules\.pnpm\node_modules'
N=(fnm exec --using=24.22.3 --)
cd /f/Code/dss-universe-ch2
for step in lint typecheck build "test:full-policy" "test:api-build-entry"; do
  "${N[@]}" cmd //c "corepack pnpm run $step" > "$1/static-$step.txt" 2>&1
  echo "$step exit $?" >> "$1/static-summary.txt"
done
echo done >> "$1/static-summary.txt"

#!/usr/bin/env bash
# Before Claude Code stops, runs the checks CI runs (formatting, typecheck,
# tests) if anything is uncommitted. A failure blocks stopping and shows Claude
# the output, so it fixes the problem before handing back. Turbo's cache keeps
# packages that didn't change fast.
input=$(cat)
cd "$CLAUDE_PROJECT_DIR" || exit 0

# Nothing changed: nothing to check.
[ -n "$(git status --porcelain)" ] || exit 0

# The graphing calculator's browser tests take about a minute, so they run only
# if something uncommitted could change them. CI always runs them.
tests=(pnpm test)
if [ -z "$(git status --porcelain -- apps/graphing-calculator packages \
  package.json pnpm-lock.yaml pnpm-workspace.yaml turbo.json \
  ':(exclude,glob)**/*.md' ':(exclude,glob)packages/*/src/**/*.test.ts' \
  ':(exclude,glob)packages/*/test/**' ':(exclude,glob)packages/*/docs/**')" ]; then
  tests+=("--filter=!graphing-calculator")
fi

log=$(mktemp)
if { pnpm format:check && pnpm typecheck && "${tests[@]}"; } >"$log" 2>&1; then
  rm -f "$log"
  exit 0
fi

# Already blocked once and still failing: stop rather than loop, but say so.
if [ "$(jq -r '.stop_hook_active // false' <<<"$input")" = "true" ]; then
  rm -f "$log"
  jq -n '{systemMessage: "Checks are still failing (pnpm format:check, typecheck, test). Run them to see why."}'
  exit 0
fi

{
  echo "Checks failed. Fix these before finishing (pnpm format:check, pnpm typecheck, pnpm test):"
  grep -v '^\s*$' "$log" | tail -n 80
} >&2
rm -f "$log"
exit 2

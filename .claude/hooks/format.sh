#!/usr/bin/env bash
# Formats each file Claude Code writes or edits with the repo's Prettier config.
file_path=$(jq -r '.tool_input.file_path // empty')
[ -n "$file_path" ] || exit 0
cd "$CLAUDE_PROJECT_DIR" && pnpm exec prettier --write --ignore-unknown --log-level warn "$file_path" >&2 || true

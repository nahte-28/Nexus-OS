#!/bin/bash
# Installs the npm workspaces at the start of a Claude Code cloud session, so typecheck,
# tests and the build work right away (CLAUDE.md: "Nieuwe container: eerst npm ci").
# Local machines are left alone: there you run npm ci yourself when you want to.
set -euo pipefail

if [ "${CLAUDE_CODE_REMOTE:-}" != "true" ]; then
  exit 0
fi

cd "${CLAUDE_PROJECT_DIR:-.}"

# Install only when something that decides the install changed since the last success.
# The hash file lives in node_modules, so it disappears together with the packages.
hashes=node_modules/.session-start.sha256
if ! sha256sum --check --status "$hashes" 2>/dev/null; then
  rm -f "$hashes"
  npm ci --no-audit --no-fund
  sha256sum .claude/hooks/session-start.sh package.json package-lock.json \
    apps/*/package.json packages/*/package.json > "$hashes" || rm -f "$hashes"
fi

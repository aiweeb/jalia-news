#!/usr/bin/env bash
# publish.sh "<message>" <command>: applies <command> on the newest main, rebuilds news.json and pushes.
# The collector and the form can finish at the same time, so a rejected push starts again from the new main.
set -euo pipefail

main() {
  # `git reset --hard` below would delete unsaved work on a normal computer.
  [ "${GITHUB_ACTIONS:-}" = "true" ] || { echo "publish.sh runs only in GitHub Actions" >&2; exit 1; }
  local message=$1; shift
  git config user.name "news-bot"
  git config user.email "news-bot@users.noreply.github.com"
  for attempt in 1 2 3 4 5; do
    git fetch -q origin main
    git reset -q --hard origin/main
    "$@"
    node collector/build.mjs
    git add -A content config docs collector/state
    if git diff --cached --quiet; then echo "nothing to publish"; return 0; fi
    git commit -q -m "$message"
    if git push -q origin HEAD:main; then return 0; fi
    sleep $((attempt * 3))
  done
  echo "push failed 5 times" >&2
  return 1
}

main "$@"; exit

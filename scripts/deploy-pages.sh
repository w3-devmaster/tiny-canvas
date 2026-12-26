#!/usr/bin/env bash
# Builds for https://<owner>.github.io/<repo>/ and publishes the result as the gh-pages branch.
# Usage: pnpm deploy:pages   (builds the working tree as it is; does not touch out/ or your branch)
set -euo pipefail
cd "$(dirname "$0")/.."

remote=$(git remote get-url origin)
export BASE_PATH="/$(basename "$remote" .git)" OUT_DIR=out-pages
rm -rf "$OUT_DIR"
npx next build
node scripts/build-sw.mjs
touch "$OUT_DIR/.nojekyll" # Otherwise GitHub drops _next/.

# A throwaway repository: gh-pages holds only the current build, with no history.
source=$(git rev-parse --short HEAD)
[ -z "$(git status --porcelain)" ] || source="$source plus uncommitted changes"
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT
export GIT_DIR="$work/git" GIT_WORK_TREE="$PWD/$OUT_DIR"
git init -q -b gh-pages
cd "$OUT_DIR"
git add -A
git commit -q -m "Deploy $source"
git push --force "$remote" gh-pages

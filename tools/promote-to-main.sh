#!/usr/bin/env bash
# Fast-forward `main` to the current `appjet` branch.
#
# Why this exists: AppJet commits to the branch selected for the workspace
# (currently `appjet`) and its GitHub connection cannot move `main` itself.
# This script does the promotion with your own credentials, and refuses to run
# unless the move is a clean fast-forward, so `main` can never end up with a
# rewritten history.
#
# Usage:
#   tools/promote-to-main.sh              # origin, appjet -> main
#   tools/promote-to-main.sh origin appjet main
#
# Recovery: `appjet` is never modified by this script, so if `main` ever needs
# to go back, reset it to an earlier commit or re-run this script.

set -euo pipefail

REMOTE="${1:-origin}"
SOURCE="${2:-appjet}"
TARGET="${3:-main}"

git fetch "$REMOTE" --prune --quiet

if ! git rev-parse --verify --quiet "refs/remotes/$REMOTE/$SOURCE" >/dev/null; then
  echo "error: $REMOTE/$SOURCE not found. Fetch the branch first." >&2
  exit 1
fi

if ! git rev-parse --verify --quiet "refs/remotes/$REMOTE/$TARGET" >/dev/null; then
  echo "note: $REMOTE/$TARGET does not exist yet; it will be created."
else
  if ! git merge-base --is-ancestor "refs/remotes/$REMOTE/$TARGET" "refs/remotes/$REMOTE/$SOURCE"; then
    echo "error: $TARGET is not an ancestor of $SOURCE, so this is not a fast-forward." >&2
    echo "       Merge $TARGET into $SOURCE first, then run this script again." >&2
    exit 1
  fi
fi

AHEAD="$(git rev-list --count "refs/remotes/$REMOTE/$TARGET..refs/remotes/$REMOTE/$SOURCE" 2>/dev/null || echo 0)"
echo "Promoting $REMOTE/$SOURCE -> $REMOTE/$TARGET ($AHEAD commit(s) ahead)."

git push "$REMOTE" "refs/remotes/$REMOTE/$SOURCE:refs/heads/$TARGET"

echo "Done. $TARGET now points at $(git rev-parse --short "refs/remotes/$REMOTE/$SOURCE")."
echo "Tip: switch the AppJet workspace branch to $TARGET in Settings so future commits land there directly."

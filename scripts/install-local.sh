#!/usr/bin/env bash
set -euo pipefail

REPO_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
DIST_BIN="$REPO_ROOT/packages/cli/dist/tk2"
LOCAL_BIN_DIR="$HOME/.local/bin"
LOCAL_LINK="$LOCAL_BIN_DIR/tk2"

(cd "$REPO_ROOT" && bun run --filter @tk2/cli build)

mkdir -p "$LOCAL_BIN_DIR"
ln -sfn "$DIST_BIN" "$LOCAL_LINK"

"$DIST_BIN" skills install --symlink

echo "Installed tk2 binary symlink at $LOCAL_LINK -> $DIST_BIN" >&2

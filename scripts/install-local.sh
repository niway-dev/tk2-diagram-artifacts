#!/usr/bin/env bash
# Install the global `tk2` command and the tk2 skill from this clone.
# For contributors: it builds the CLI and links the clone's files, so edits show up at once.
# Package users run `npm i -g @niway-dev/tk2 && tk2 skills install`, which copies instead.
#   scripts/install-local.sh              build and link everything (idempotent)
#   scripts/install-local.sh --uninstall  remove the links this script made
# A pre-existing real file or directory at a target is moved to
# ~/.local/state/tk2-install/backup/<timestamp>/, never deleted.
set -euo pipefail

mode=install
case "${1:-}" in
  "") ;;
  --uninstall) mode=uninstall ;;
  *) echo "usage: install-local.sh [--uninstall]" >&2; exit 2 ;;
esac

root="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd -P)"
if [[ "$(git -C "$root" rev-parse --git-common-dir)" != "$(git -C "$root" rev-parse --git-dir)" ]]; then
  echo "install-local: $root is a linked worktree, which is temporary. Run this from your main clone." >&2
  exit 1
fi

home="${HOME%/}"
stamp="$(date +%Y%m%d-%H%M%S)"
backup_dir="$home/.local/state/tk2-install/backup/$stamp"

link() { # link <source> <target>
  local src="$1" target="$2"
  if [[ -L "$target" ]]; then
    if [[ "$(readlink "$target")" == "$src" ]]; then
      echo "skip    $target (already linked)"
      return
    fi
    ln -sfn "$src" "$target"
    echo "repoint $target -> $src"
    return
  fi
  if [[ -e "$target" ]]; then
    mkdir -p "$backup_dir"
    local rel="${target#"$home"/}"
    local dest="$backup_dir/${rel//\//_}"
    mv "$target" "$dest"
    echo "backup  $target -> $dest"
  fi
  mkdir -p "$(dirname "$target")"
  ln -s "$src" "$target"
  echo "link    $target -> $src"
}

unlink_ours() { # unlink_ours <source> <target>
  local src="$1" target="$2"
  if [[ -L "$target" && "$(readlink "$target")" == "$src" ]]; then
    rm "$target"
    echo "unlink  $target"
  else
    echo "skip    $target (not ours)"
  fi
}

skill_dirs=("$home/.agents/skills")
for d in "$home/.claude" "$home"/.claude-*; do
  if [[ -d "$d" ]]; then skill_dirs+=("$d/skills"); fi
done
if [[ -n "${CLAUDE_CONFIG_DIR:-}" && -d "$CLAUDE_CONFIG_DIR" ]]; then
  skill_dirs+=("${CLAUDE_CONFIG_DIR%/}/skills")
fi

apply() { # apply <function>
  "$1" "$root/packages/cli/bin/tk2.js" "$home/.local/bin/tk2"
  local seen=" " s
  for s in "${skill_dirs[@]}"; do
    if [[ "$seen" == *" $s "* ]]; then continue; fi
    seen+="$s "
    "$1" "$root/skills/tk2" "$s/tk2"
  done
}

if [[ "$mode" == install ]]; then
  # The launcher runs packages/cli/dist/cli.js and the skill copy under packages/cli/skills, so build first.
  (cd "$root" && bun run build:cli)
  [[ -x "$root/packages/cli/bin/tk2.js" ]] || chmod +x "$root/packages/cli/bin/tk2.js"
  apply link
  echo "note    this links tk2 and its skill from your clone, for contributors; if you installed the npm package, run \`npm i -g @niway-dev/tk2 && tk2 skills install\` instead (it copies the skill)"
  case ":$PATH:" in
    *":$home/.local/bin:"*) ;;
    *) echo "warn    $home/.local/bin is not on your PATH; add it in your shell profile" >&2 ;;
  esac
else
  apply unlink_ours
fi

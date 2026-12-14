# What tk2 installs, runs, reads, writes, and sends

This is the complete trust inventory for `tk2-diagram-artifacts`. Before installing `tk2`, audit the code at the tagged commit against this list. If the code does anything not listed here, stop and do not install.

## Network calls

**None.** `tk2` makes **zero** network requests at runtime, during `render`, `grid`, `validate`, `schema`, `skills install`, `init`, or `doctor`. No telemetry, no analytics, no remote rendering server, no credential access.

## Runtime dependencies

`@tk2/core` has exactly **two** runtime dependencies (both MIT-licensed, zero transitive sub-dependencies):

- `pele` (Obsidian's synchronous, CSS-variable Mermaid SVG renderer)
- `yaml` (pure JavaScript YAML parser)

## Files read

- The YAML/JSON or `.mmd` input file you pass (or `stdin` when `-` is used).
- Local image files explicitly referenced in `annotate` blocks (`tk2 render`) or passed to `tk2 grid <image>`, to read dimensions and embed them as base64 data URIs.
- `skills/tk2/SKILL.md` when running `tk2 skills install`.
- Target `AGENTS.md` / `CLAUDE.md` only if you explicitly run optional `tk2 init` (to check for existing `<!-- tk2:begin -->` / `<!-- tk2:end -->` markers).

## Files written

- `tk2 render` / `tk2 grid`: writes one `.html` or `.svg` file to the `-o` path you pass (or to the OS temp directory under `tk2/` when `-o` is omitted).
- `tk2 skills install`: copies or symlinks `SKILL.md` into `~/.agents/skills/tk2/` and `~/.claude/skills/tk2/` (default `--global`), or `<project>/.claude/skills/tk2/` (`--project`).
- `tk2 init` *(optional)*: creates or updates the managed `<!-- tk2:begin --> ... <!-- tk2:end -->` block inside `AGENTS.md` (or `--file <path>`). Never touches lines outside those markers.
- `scripts/install-local.sh` (local install): compiles `packages/cli/dist/tk2` and symlinks `~/.local/bin/tk2`, `~/.agents/skills/tk2`, and `~/.claude/skills/tk2`.

## Secrets and environment variables

`tk2` never asks for, reads, prints, or stores API keys, tokens, or credentials.

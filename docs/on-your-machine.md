# What tk2 installs, runs, reads, writes, and sends

This is the complete trust inventory for `tk2-diagram-artifacts` and the `@niway-dev/tk2` npm package (`tk2` CLI). Before installing `tk2`, audit the code at the tagged commit against this list. If the code does anything not listed here, stop and do not install.

## Network calls

**None at runtime.** `tk2` makes **zero** network requests during `render`, `grid`, `validate`, `schema`, `skills install`, `init`, or `doctor`. No telemetry, no analytics, no remote rendering server, no credential access.

The only network activity is the npm registry download when you run `npm i -g @niway-dev/tk2` (or `bun add -g @niway-dev/tk2`), which your package manager performs.

## Install scripts

**None.** `@niway-dev/tk2`, `pele`, and `yaml` have no `postinstall` or `install` scripts, so `npm i -g @niway-dev/tk2 --ignore-scripts` works identically.

## Runtime dependencies

`tk2` has exactly **two** runtime dependencies, both MIT-licensed, with zero transitive sub-dependencies:

- `pele` (Obsidian's synchronous, CSS-variable Mermaid SVG renderer)
- `yaml` (pure JavaScript YAML parser)

It runs on Node.js >= 20 or Bun >= 1.4.5.

## Files read

- The YAML/JSON or `.mmd` input file you pass (or `stdin` when `-` is used).
- Local image files explicitly referenced in `annotate` blocks (`tk2 render`) or passed to `tk2 grid <image>`, to read dimensions and embed them as base64 data URIs.
- The bundled `skills/tk2/SKILL.md` when running `tk2 skills install`.
- Target `AGENTS.md` / `CLAUDE.md` only if you explicitly run optional `tk2 init` (to check for existing `<!-- tk2:begin -->` / `<!-- tk2:end -->` markers).

## Files written

- `npm i -g @niway-dev/tk2`: your package manager writes the package into its global directory. Nothing else.
- `tk2 render` / `tk2 grid`: writes one `.html` or `.svg` file to the `-o` path you pass (or to the OS temp directory under `tk2/` when `-o` is omitted).
- `tk2 skills install`: copies `SKILL.md` into `~/.agents/skills/tk2/` and `~/.claude/skills/tk2/`, plus any existing `~/.claude-*` and `$CLAUDE_CONFIG_DIR` skill directories (default `--global`), or into `<project>/.claude/skills/tk2/` (`--project <dir>`).
- `tk2 init` *(optional)*: creates or updates the managed `<!-- tk2:begin --> ... <!-- tk2:end -->` block inside `AGENTS.md` (or `--file <path>`). Never touches lines outside those markers.
- `scripts/install-local.sh` *(contributors only)*: from a local clone, builds `packages/cli/dist/cli.js` and links `~/.local/bin/tk2` and the skill directories to it. `--uninstall` removes those links. Not needed when you install from npm.

## Secrets and environment variables

`tk2` never asks for, reads, prints, or stores API keys, tokens, or credentials.

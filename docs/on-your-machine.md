# What tk2 installs, runs, reads, writes, and sends

This is the complete trust inventory for `tk2-diagram-artifacts` and the `tk2-cli` npm package (`tk2` CLI). Before installing `tk2`, audit the code at the tagged commit against this list. If the code does anything not listed here, stop and do not install.

## Network calls

**None at runtime.** `tk2` makes **zero** network requests during `render`, `grid`, `validate`, `schema`, `skills install`, `init`, or `doctor`. No telemetry, no analytics, no remote rendering server, no credential access.

The only network activity is the npm registry download when you run `npm i -g tk2-cli` (or `bun add -g tk2-cli`), which your package manager performs.

## Processes spawned

**None, unless you pass `--open`.** `tk2 render --open` and `tk2 grid --open` hand the file they just wrote to your operating system's default opener, detached (no intermediate shell on macOS and Linux; on Windows `start` needs `cmd`):

- macOS: `open <file>`
- Linux and other Unix: `xdg-open <file>`
- Windows: `cmd /d /s /c start "" "<file>"` (`start` is a `cmd` builtin)

In the published package, that opener is the only process `tk2` may spawn (the contributor-only `bin/tk2.js` fallback for an unbuilt checkout runs `bun`). Without `--open`, nothing is spawned. The opener may start your browser, which is your machine's own behavior; `tk2` itself still makes no network request. A missing or failing opener is reported in the JSON result and never fails the command.

## Install scripts

**None.** `tk2-cli`, `pele`, and `yaml` have no `postinstall` or `install` scripts, so `npm i -g tk2-cli --ignore-scripts` works identically.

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

- `npm i -g tk2-cli`: your package manager writes the package into its global directory. Nothing else.
- `tk2 render` / `tk2 grid`: writes one `.html` or `.svg` file to the `-o` path you pass (or to the OS temp directory under `tk2/` when `-o` is omitted). With `--open`, the OS opener may in turn write its own state (for example a browser profile); `tk2` writes nothing else.
- `tk2 skills install`: copies `SKILL.md` into `~/.agents/skills/tk2/` and `~/.claude/skills/tk2/`, plus any existing `~/.claude-*` and `$CLAUDE_CONFIG_DIR` skill directories (default `--global`), or into `<project>/.claude/skills/tk2/` (`--project <dir>`).
- `tk2 init` *(optional)*: creates or updates the managed `<!-- tk2:begin --> ... <!-- tk2:end -->` block inside `AGENTS.md` (or `--file <path>`). Never touches lines outside those markers.
- `scripts/install-local.sh` *(contributors only)*: from a local clone, builds `packages/cli/dist/cli.js` and links `~/.local/bin/tk2` and the skill directories to it. `--uninstall` removes those links. Not needed when you install from npm.

## Secrets and environment variables

`tk2` never asks for, reads, prints, or stores API keys, tokens, or credentials.

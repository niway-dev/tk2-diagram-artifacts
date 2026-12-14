# tk2-diagram-artifacts

**tk2** (from Southern Quechua *Tiktu* — drawing: creativity and simplicity) is a **local-first, ADE-agnostic CLI** that compiles short YAML specs into clean visual artifacts and diagrams for any AI coding agent (Claude, Gemini/Neon, Codex/ChatGPT, Cursor, T3 Code, Threadbear, or plain terminal).

- **1 runtime dependency:** [`pele`](https://github.com/obsidianmd/pele) (Obsidian's zero-dep, synchronous, CSS-variable Mermaid SVG renderer).
- **Zero servers, zero telemetry, ~90% fewer tokens:** an agent writes ~20 lines of YAML, runs `tk2 render -`, and passes the generated file path to its viewer instead of hand-coding hundreds of lines of HTML/SVG.
- **Calma design system:** crisp typography, high legibility, automatic Light & Dark themes, and restrained emphasis (highlight only what matters).

## Install & build

Requires [Bun](https://bun.sh) ≥ 1.4.

```bash
bun install
bun run verify     # tsgo (TypeScript 7.0) typecheck + bun test
bun run build      # compiles standalone binary to dist/tk2
```

Install the `tk2` CLI and agent skill locally:

```bash
ln -sf "$PWD/dist/tk2" ~/.local/bin/tk2
ln -sf "$PWD/skills/tk2" ~/.agents/skills/tk2
```

Optional: copy the 6-line trigger rule from [`docs/trigger-rule.md`](docs/trigger-rule.md) into your global `AGENTS.md` / `CLAUDE.md`.

## Usage

```bash
# Render a YAML spec to a temporary embed-ready HTML file (prints JSON with path)
tk2 render examples/architecture-brief.yaml

# Pipe YAML directly from stdin (zero temp spec files)
tk2 render - -o /tmp/brief.html < examples/offline-sync.yaml

# Standalone browser HTML with built-in Light/Dark toggle
tk2 render examples/architecture-brief.yaml --standalone -o /tmp/brief.html

# Export a themed standalone SVG (from a spec or a .mmd Mermaid file)
tk2 render examples/offline-sync.yaml --format svg -o /tmp/sync.svg

# Validate a spec or print the compact block cheat sheet
tk2 validate examples/architecture-brief.yaml
tk2 schema
```

## Available blocks

`kpis` · `diagram` (Pele / Mermaid 12.1 with adaptive `highlight` / `good` / `warn` / `dashed` node styling) · `grid` (with `unchanged` pills) · `layers` · `compare` · `table` (accepts raw Markdown tables + `[ok:...]` / `[warn:...]` / `[accent:...]` / `[muted:...]` badges + row/column highlight) · `metrics` (horizontal, stacked delta, and ruler bars) · `callout` · `copybox` · `decision` · `steps` · `wireframe`.

## License

MIT

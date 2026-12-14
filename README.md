# tk2-diagram-artifacts

**tk2** (from Southern Quechua *Tiktu* — drawing: creativity and simplicity) is an **agent-first, local-first visual artifact compiler** built on [`pele`](https://github.com/obsidianmd/pele), [Bun](https://bun.sh), and TypeScript 7 (`tsgo`).

**[tk2.niway.dev](https://tk2.niway.dev)** · [npm](https://www.npmjs.com/package/@niway-dev/tk2) · [Agent Install](docs/agent-install.md) · [On Your Machine](docs/on-your-machine.md)

Instead of burning thousands of tokens hand-writing HTML or SVG—or dumping walls of Markdown—any AI coding agent pipes ~20 lines of YAML into `tk2 render -` and delivers the compiled file path to its viewer (T3 Code, Threadbear, browser, or PR SVG).

- **Built-in Light & Dark theme:** Crisp typography, tabular numbers, solid & stacked delta bars, restrained emphasis, rapid UI wireframes, and red-marker screenshot annotations.
- **Ultra-fast, zero servers, ~85–90% fewer tokens:** Synchronous local rendering via `pele` (0 sub-deps, MIT) + Bun compiled binary + browser-safe YAML parsing.
- **Agent-first CLI:** Deterministic versioned JSON output (`tk2.*-result/1`), structured validation hints (`tk2.error/1`), localized UI chrome (`en`, `es`, `pt`, `fr`), and zero interactive prompts.

## Monorepo layout

| Path | Package / Role |
| --- | --- |
| [`packages/core`](packages/core) | `@tk2/core` — pure TypeScript compiler (13 visual blocks + Pele SVG + i18n), shared by CLI and web |
| [`packages/cli`](packages/cli) | `@niway-dev/tk2` — agent-first `tk2` CLI, published to npm as [`@niway-dev/tk2`](https://www.npmjs.com/package/@niway-dev/tk2) (`render`, `validate`, `schema`, `skills`, `init`, `doctor`) |
| [`packages/config`](packages/config) | `@tk2/config` — shared strict `tsconfig.base.json` (`tsgo`-compatible) |
| [`skills/tk2`](skills/tk2/SKILL.md) | Public agent skill with Visual Decision Matrix and ADE delivery rules |
| [`apps/web`](apps/web) | Astro 5 site — Home, live client-side YAML playground (zero backend), and docs |
| [`examples`](examples) | Canonical YAML specs verified against `@tk2/core` |
| [`docs`](docs) | Single source of truth for CLI, agent workflow, block reference, and ADRs |

## Install

Requires Node.js >= 20 or Bun >= 1.4.5.

```bash
npm i -g @niway-dev/tk2  # or: bun add -g @niway-dev/tk2
tk2 skills install       # installs /tk2 globally for your agents
tk2 doctor               # verifies runtime, Pele rendering, skill & PATH
```

Now your agent uses `tk2` automatically for visual briefs, or you can invoke `/tk2` after any long answer to turn it into a diagram, table, wireframe, or annotated screenshot. (Optional per-repo pointer: `tk2 init`.)

`tk2` has two runtime dependencies (`pele`, `yaml`), **zero postinstall scripts**, and makes **zero network calls** at runtime.

**Using an AI agent?** Have it clone this repo into a temporary directory, audit it against [docs/on-your-machine.md](docs/on-your-machine.md), and wait for your approval before installing. The copy-paste prompt is on [tk2.niway.dev](https://tk2.niway.dev), and the full procedure is [docs/agent-install.md](docs/agent-install.md).

## Developing from source

For contributors. Requires [Bun](https://bun.sh) >= 1.4.5.

```bash
bun install
bun run verify     # oxlint + oxfmt --check + tsgo + bun test + turbo build
bun run build      # compiles packages/cli/dist/cli.js and apps/web
./scripts/install-local.sh   # links the local build as tk2 and the global /tk2 skill (--uninstall to remove)
tk2 doctor
```

## CLI examples

```bash
# Pipe YAML from stdin -> returns JSON { schema, path, blocks, diagrams, bytes }
tk2 render - < examples/offline-sync.yaml

# Standalone browser HTML with built-in Light/Dark toggle
tk2 render examples/architecture-brief.yaml --standalone -o /tmp/brief.html

# Themed standalone SVG (from a YAML spec or a .mmd file) for PRs/docs
tk2 render examples/uml-sequence.yaml --format svg -o /tmp/sequence.svg

# Overlay a 0–100% coordinate ruler on a screenshot and read its W×H px
tk2 grid ./screenshot.png

# Validate a spec or inspect one block's fields on demand
tk2 validate examples/comparison-table.yaml
tk2 schema annotate
```

## The 13 blocks

`kpis` · `diagram` (Pele / Mermaid 12.1 with adaptive `highlight`/`good`/`warn`/`dashed` nodes) · `grid` (with `unchanged` pills) · `layers` · `compare` · `table` (Markdown or structured rows + `[ok:]`/`[warn:]`/`[accent:]`/`[muted:]` badges + inline `` `code` `` + `highlightCol`/`highlightRows`) · `metrics` (solid horizontal & stacked delta bars) · `callout` · `copybox` · `decision` · `steps` · `wireframe` (window frame, action stubs, sidebar layout & row/column spans) · `annotate` (red-marker boxes, rings, arrows & pins over screenshots).

## Documentation

- [Agent Install](docs/agent-install.md) — audit-first install procedure for coding agents
- [On Your Machine](docs/on-your-machine.md) — what `tk2` installs, runs, reads, writes, and sends
- [Releasing](docs/releasing.md) — how `tk2` is published to npm
- [CLI Reference](docs/cli.md) — commands, flags, versioned JSON schemas, exit codes
- [Agent-First Guide](docs/agents.md) — workflow, token math, `tk2 init` managed block, ADE delivery matrix
- [Blocks & Visual Decision Matrix](docs/blocks.md) — when to pick each block + YAML snippets for all 13 blocks
- [Public Agent Skill](skills/tk2/SKILL.md) — compact trigger-first skill installed by `tk2 skills install`
- [ADRs](docs/adr/0001-pele-and-calma.md) — [0001: Rendering & Theme Architecture](docs/adr/0001-pele-and-calma.md), [0002: Agent-First CLI](docs/adr/0002-agent-first-cli.md)

## License

MIT

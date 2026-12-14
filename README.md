# tk2-diagram-artifacts

**tk2** (from Southern Quechua *Tiktu* — drawing: creativity and simplicity) is an **agent-first, local-first visual artifact compiler** powered by [`pele`](https://github.com/obsidianmd/pele) and the **Calma** design system.

Instead of burning thousands of tokens hand-writing HTML or SVG—or dumping walls of Markdown—any AI coding agent pipes ~20 lines of YAML into `tk2 render -` and delivers the compiled file path to its viewer (T3 Code, Threadbear, browser, or PR SVG).

- **Pure Calma (Light & Dark):** Crisp typography, tabular numbers, solid & stacked delta bars, restrained emphasis, and automatic dark/light theme adaptation.
- **Zero servers, ~85–90% fewer tokens:** Synchronous local rendering via `pele` (0 sub-deps, MIT) + browser-safe YAML parsing.
- **Agent-first CLI:** Deterministic versioned JSON output (`tk2.*-result/1`), structured validation hints (`tk2.error/1`), localized UI chrome (`en`, `es`, `pt`, `fr`), and zero interactive prompts.

## Monorepo layout

| Path | Package / Role |
| --- | --- |
| [`packages/core`](packages/core) | `@tk2/core` — pure TypeScript compiler (12 Calma blocks + Pele SVG + i18n), shared by CLI and web |
| [`packages/cli`](packages/cli) | `@tk2/cli` (`tk2`) — agent-first CLI binary & npm package (`render`, `validate`, `schema`, `skills`, `init`, `doctor`) |
| [`packages/config`](packages/config) | `@tk2/config` — shared strict `tsconfig.base.json` (`tsgo`-compatible) |
| [`skills/tk2`](skills/tk2/SKILL.md) | Public agent skill with Visual Decision Matrix and ADE delivery rules |
| [`apps/web`](apps/web) | Astro 5 site — Home, live client-side YAML playground (zero backend), and docs |
| [`examples`](examples) | Canonical YAML specs verified against `@tk2/core` |
| [`docs`](docs) | Single source of truth for CLI, agent workflow, block reference, and ADRs |

## Quick start

Requires [Bun](https://bun.sh) >= 1.4.

```bash
bun install
bun run verify     # oxlint + oxfmt --check + tsgo + bun test + turbo build
bun run build      # compiles packages/cli/dist/tk2 and apps/web
```

Install the public skill and wire a managed trigger block into your repo:

```bash
tk2 skills install --global
tk2 init                     # adds idempotent <!-- tk2:begin/end --> pointer to AGENTS.md
tk2 doctor                   # verifies runtime, Pele rendering, and skill setup
```

## CLI examples

```bash
# Pipe YAML from stdin -> returns JSON { schema, path, blocks, diagrams, bytes }
tk2 render - < examples/offline-sync.yaml

# Standalone browser HTML with built-in Light/Dark toggle
tk2 render examples/architecture-brief.yaml --standalone -o /tmp/brief.html

# Themed standalone SVG (from a YAML spec or a .mmd file) for PRs/docs
tk2 render examples/uml-sequence.yaml --format svg -o /tmp/sequence.svg

# Validate a spec or inspect one block's fields on demand
tk2 validate examples/comparison-table.yaml
tk2 schema table
```

## The 12 Calma blocks

`kpis` · `diagram` (Pele / Mermaid 12.1 with adaptive `highlight`/`good`/`warn`/`dashed` nodes) · `grid` (with `unchanged` pills) · `layers` · `compare` · `table` (Markdown or structured rows + `[ok:]`/`[warn:]`/`[accent:]`/`[muted:]` badges + inline `` `code` `` + `highlightCol`/`highlightRows`) · `metrics` (solid horizontal & stacked delta bars) · `callout` · `copybox` · `decision` · `steps` · `wireframe`.

## Documentation

- [CLI Reference](docs/cli.md) — commands, flags, versioned JSON schemas, exit codes
- [Agent-First Guide](docs/agents.md) — workflow, token math, `tk2 init` managed block, ADE delivery matrix
- [Blocks & Visual Decision Matrix](docs/blocks.md) — when to pick each block + YAML snippets for all 12 blocks
- [Public Agent Skill](skills/tk2/SKILL.md) — compact trigger-first skill installed by `tk2 skills install`
- [ADRs](docs/adr/0001-pele-and-calma.md) — [0001: Pele & Calma](docs/adr/0001-pele-and-calma.md), [0002: Agent-First CLI](docs/adr/0002-agent-first-cli.md)

## License

MIT

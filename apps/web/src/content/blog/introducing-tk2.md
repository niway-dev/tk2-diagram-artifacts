---
title: "Why we built tk2: local-first visual artifacts for any AI agent"
description: "Stop letting coding agents burn thousands of tokens hand-coding HTML and SVG. Write 20 lines of YAML, compile locally with Pele + Calma, and deliver crisp visual briefs."
pubDate: 2026-12-14
author: "tk2 team"
tags: ["architecture", "agents", "pele", "calma"]
---

Every time an AI coding agent needs to explain a distributed flow, compare four benchmark candidates, or present an architecture decision with trade-offs, it faces an awkward choice:

1. **Dump a wall of Markdown** — dense paragraphs and brittle ASCII boxes that force the human to reconstruct the topology in their head.
2. **Hand-code HTML and SVG** — hundreds of lines of inline styles, broken dark-mode colors, clipped SVG coordinates, and 3,000+ wasted output tokens on layout boilerplate.

We built **tk2** (from Southern Quechua *Tiktu* — drawing: creativity and simplicity) to eliminate that false choice.

## 20 lines of YAML, not 400 lines of HTML

With `tk2`, an agent never writes CSS, layout grids, or SVG coordinates. Instead, it writes a short semantic YAML spec describing *what* needs emphasis — KPIs, a Pele/Mermaid diagram, a comparison table, horizontal or stacked metric bars, or a decision card — and pipes it directly to the local CLI:

```bash
tk2 render - <<'EOF'
title: "Move auth checks to the edge worker?"
blocks:
  - kind: diagram
    highlight: [Edge]
    source: |
      flowchart LR
        Client --> Edge[Edge Auth] --> API[Core API]
EOF
```

In under 50 milliseconds, `tk2` compiles a self-contained HTML artifact (or standalone SVG) and prints a single deterministic JSON line:

```json
{"schema":"tk2.render-result/1","path":"/tmp/tk2-a1b2c3.html","blocks":1,"diagrams":1,"bytes":9412}
```

The agent passes that path to its host viewer — T3 Code, Cursor, Claude, Gemini, Codex, or a browser tab — and spends **~85–90% fewer tokens** while producing consistent, accessible visuals every time.

## Powered by Pele + Calma

Under the hood, `@tk2/core` has a single rendering dependency: **[Pele](https://github.com/obsidianmd/pele)**, Obsidian's synchronous, zero-sub-dependency Mermaid SVG renderer driven entirely by CSS variables.

On top of Pele sits **Calma**, our restrained visual design system:

- **Automatic Light and Dark themes** mapped directly to `--pele-*` variables so diagrams and prose cards share one cohesive palette.
- **Restrained emphasis** — neutral surfaces (`#F3F4F6` / `#0F1115`) keep cognitive load low so Indigo (`#4B42DE` / `#A29DFF`), Emerald (`#047857` / `#4FD6A2`), and Amber (`#A44E07` / `#F4B35A`) only highlight what actually changed or requires a decision.
- **Zero servers, zero telemetry** — the exact same `@tk2/core` compiler runs inside the CLI binary and client-side in the [live playground](/playground).

## Built for agents first

Most CLIs are designed for humans and tolerated by LLMs. `tk2` flips that priority:

- **Versioned JSON on stdout** (`tk2.render-result/1`, `tk2.validate-result/1`) and structured errors (`tk2.error/1`) with exact field paths and fix hints so an agent recovers from invalid YAML in one retry.
- **Zero interactive prompts** and predictable exit codes (`0` success, `1` runtime error, `2` validation or argument error).
- **Public skill with explicit restraint** — `tk2 skills install` teaches agents not only *how* to pick between a table, bar chart, or UML diagram, but also *when not to use a visual at all* and stay in plain Markdown.

Try writing a spec live in the [Playground](/playground), or read the [Agent Quick Start](/docs) to install `tk2` in your workflow.

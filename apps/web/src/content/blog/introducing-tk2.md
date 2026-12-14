---
title: "Why we built tk2: ultra-fast, local-first visual artifacts for any AI agent"
description: "Stop letting coding agents burn thousands of tokens hand-coding HTML and SVG. Write 20 lines of YAML, compile locally with Pele + Bun + TypeScript 7, and deliver crisp visual briefs."
pubDate: 2026-12-14
author: "tk2 team"
tags: ["architecture", "agents", "pele", "bun", "typescript"]
---

Every time an AI coding agent needs to explain a distributed flow, sketch a quick UI wireframe, mark a change on a screenshot, or present an architecture decision with trade-offs, it faces an awkward choice:

1. **Dump a wall of Markdown** — dense paragraphs and brittle ASCII boxes that force the human to reconstruct the layout or topology in their head.
2. **Hand-code HTML and SVG** — hundreds of lines of inline styles, broken dark-mode colors, clipped SVG coordinates, and 3,000+ wasted output tokens on layout boilerplate.

We built **tk2** (from Southern Quechua *Tiktu* — drawing: creativity and simplicity) to eliminate that false choice.

## 20 lines of YAML, not 400 lines of HTML

With `tk2`, an agent never writes CSS, layout grids, or SVG coordinates. Instead, it writes a short semantic YAML spec describing *what* needs emphasis — a Pele/Mermaid diagram, a UI wireframe, a red-marker screenshot annotation, KPIs, a comparison table, metric bars, or a decision card — and pipes it directly to the local CLI:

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

## Built for speed: Pele + Bun + TypeScript 7

Every layer of `tk2` is chosen for instant local execution with near-zero dependency overhead:

- **[Pele](https://github.com/obsidianmd/pele)** — Obsidian's synchronous, zero-sub-dependency Mermaid SVG renderer driven entirely by CSS variables, so Light and Dark themes switch instantly with zero re-render.
- **Bun + TypeScript 7 (`tsgo`)** — native compiled CLI binary and sub-second typechecking/tests so compiling a visual feels instantaneous inside an agent loop.
- **Restrained built-in Light & Dark styling** — neutral surfaces (`#F3F4F6` / `#0F1115`) keep cognitive load low so accent indigo, emerald, amber, and red screenshot markers only highlight what actually changed or requires a decision.
- **Zero servers, zero telemetry** — the exact same `@tk2/core` compiler runs inside the CLI binary and client-side in the [live playground](/playground).

## Built for agents first

Most CLIs are designed for humans and tolerated by LLMs. `tk2` flips that priority:

- **Versioned JSON on stdout** (`tk2.render-result/1`, `tk2.validate-result/1`) and structured errors (`tk2.error/1`) with exact field paths and fix hints so an agent recovers from invalid YAML in one retry.
- **Zero interactive prompts** and predictable exit codes (`0` success, `1` runtime error, `2` validation or argument error).
- **Practical UI blocks too** — `wireframe` sketches screen layouts with window chrome, sidebar grids, and row/column spans, while `annotate` places red marker boxes, arrows, and numbered callouts directly over any local screenshot (embedded automatically as a data URI).
- **Public skill with explicit restraint** — `tk2 skills install` teaches agents not only *how* to pick between a table, bar chart, wireframe, screenshot annotation, or diagram, but also *when not to use a visual at all* and stay in plain Markdown.

Try writing a spec live in the [Playground](/playground), or read the [Agent Quick Start](/docs) to install `tk2` in your workflow.

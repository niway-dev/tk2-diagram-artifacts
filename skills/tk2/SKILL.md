---
name: tk2
description: Compile compact YAML specs into Calma visual artifacts and Pele UML/graph diagrams via the local `tk2` CLI. Use when synthesizing >=2 sources or subagents, comparing >=3 benchmarks or deltas, explaining a topology or flow of >=3 services, presenting a multi-criteria comparison table, or asking for a decision with trade-offs and a CTA. Not for simple lookups, single numbers, yes/no answers, 2-item text comparisons, or short code snippets.
---

# tk2 — Local Visual Artifacts & Diagrams

**Hard rule:** Never hand-write HTML or SVG yourself: choose the blocks, pipe compact YAML to `tk2 render -`, inspect the JSON output, and deliver the returned `path`.

## 1. Visual Decision Matrix

Pick the highest-signal representation for the data. Stay in **plain Markdown** for simple lookups, single numbers, yes/no answers, 2-item lists, or short code snippets.

| When you need to show... | Pick | Key fields & notes |
| --- | --- | --- |
| Simple lookup, single metric, yes/no, short snippet | **Plain Markdown** | Do **not** invoke `tk2`. |
| >=3 rows x >=3 criteria comparison | `table` | `markdown` (or `columns`/`rows`), `[ok:]` `[warn:]` `[accent:]` `[muted:]` badges, inline `` `code` ``, `highlightCol`, `highlightRows`, `rowTones`, `compact` |
| Numeric benchmarks, latency, additive deltas (`+SSO`) | `metrics` | `items` or `groups` (`value` for solid horizontal bars, `segments` for stacked delta bars, `max`, `hint`, `highlight`) |
| Flows, interactions, lifecycles, data models, schedules | `diagram` | Pele / Mermaid 12.1 (`flowchart`, `sequenceDiagram`, `stateDiagram-v2`, `erDiagram`, `timeline`, `gantt`, `mindmap`); adaptive `highlight`, `good`, `warn`, `dashed` node IDs |
| Service inventory (with untouched items) | `grid` | `columns` (2–4), `items: [{ title, body?, badge?, tone?, meta?, tags? }]`, `unchangedLabel?`, `unchanged: [...]` |
| Architecture stack / horizontal tiers | `layers` | `layers: [{ name, description?, badge?, tone?, items: [...] }]` |
| Binary or ternary trade-off options | `compare` | `columns: [{ title, subtitle?, badge?, recommended?, items: ["+ pro", "- con"] }]` |
| Executive status (2–4 headline figures) | `kpis` | `items: [{ label, value, note?, badge?, tone? }]` |
| Critical risk, caveat, or key finding | `callout` | `title`, `body` (supports `` `code` `` and `**bold**`), `tone`, `badge?` |
| Copyable command, snippet, or message draft | `copybox` | `title?`, `language?`, `prose?`, `content` |
| Pending approval / next-step CTA | `decision` | `title?`, `question`, `options?`, `deliverables?`, `badge?` |
| Sequential rollout / runbook | `steps` | `layout?` (`horizontal`\|`vertical`), `items: [{ title, detail?, badge?, tone? }]` |
| Screen or layout structure | `wireframe` | `columns?` (2\|3), `zones: [{ label, note?, span?, undecided?, items? }]` |

Tones across all blocks: `neutral | accent | good | warn | muted`. Highlight **only** the decisive node, recommended option, or risk; leave everything else calm.

## 2. Clarity & Language Rules

- **Language (`lang`):** Set `lang:` to match the user's language (`en`, `es`, `pt`, `fr`) for chat briefs so built-in chrome (`Copy`, `Recommended`, `Unchanged`, `Deliverables`, `Action`) localizes automatically. Use `lang: en` for durable PR or repository docs.
- **Framing:** `title` states the question; `subtitle` states the conclusion; `caveat` states assumptions or limits.
- **Honesty & density:** Never invent measurements; label proposals clearly. Keep each `diagram` to <=8 nodes (split larger topologies).

## 3. Compile Workflow

Pipe YAML directly to `tk2 render -` (stdout returns versioned JSON with `path`, never raw HTML):

```bash
tk2 render - << 'EOF'
lang: en
title: "Which sync strategy avoids silent overwrites?"
subtitle: "Per-item CRDT merge keeps parallel offline edits with low overhead."
blocks:
  - kind: diagram
    highlight: [Merge]
    dashed: [Manual]
    source: |
      flowchart LR
        Local[Local Client] --> Delta[Item Delta] --> Merge[CRDT Merge] --> Sync[Synced State]
        Merge -. same field .-> Manual[Conflict Queue]
  - kind: table
    highlightRows: [2]
    markdown: |
      | Strategy | Bundle delta | Conflict handling | Status |
      | --- | ---: | --- | --- |
      | Last-write-wins | `+0 KB` | [warn:Drops edits] | [muted:Rejected] |
      | **Per-item CRDT** | `+246 KB` | [ok:Field-level merge] | [accent:Recommended] |
caveat: "Benchmark measured on SQLite local store."
EOF
```

- On validation error (exit code `2`), read the returned `issues[].path` and `hint` from JSON and fix in one retry.
- Run `tk2 schema <block>` anytime for exact fields of a single block without loading extra docs.

## 4. ADE Delivery Matrix

Use the `path` returned by `tk2 render -`:

| Host / Surface | Delivery steps |
| --- | --- |
| **T3 Code** | Call `html_preview(path: "<path>")`, verify layout & console, then `html_render(path: "<path>", height: <contentHeight>)`. Never inline raw HTML. |
| **Threadbear / HTML artifact hosts** | Pass the static HTML file at `path` directly to the host artifact viewer. |
| **PRs, issues, Markdown docs** | Run `tk2 render - --format svg -o diagram.svg` (or pass a `.mmd` file) and embed the themed standalone SVG. |
| **Standalone browser / sharing** | Run `tk2 render - --standalone -o /tmp/brief.html` for a self-contained page with a Light/Dark toggle. |

In your text reply, add only context the visual does not cover—never repeat the title, subtitle, or table.

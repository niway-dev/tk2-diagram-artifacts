---
name: tk2
description: Compile short YAML specs into crisp visual artifacts and diagrams using the local tk2 CLI (Pele + Calma). Use whenever synthesizing multiple sources, comparing benchmarks/options, explaining architectures or flows, or presenting a decision brief with a CTA.
---

# tk2 — Visual Artifacts for Any Agent

Use `tk2` to turn dense technical explanations into scannable visual artifacts in **~20 lines of YAML** instead of walls of Markdown or hand-written HTML/SVG. 100% local, zero external servers, ~90% fewer tokens than writing HTML inline.

## 1. When to use `tk2` (objective threshold)

Render a `tk2` artifact when **any** of these is true:
- Synthesizing **≥ 2 sources or subagents** into an architecture or decision brief.
- Comparing **≥ 3 benchmarks/metrics** or deltas (bundle size, latency, cost).
- Explaining a **topology or flow of ≥ 3 pieces/services**.
- Presenting a **decision with trade-offs + CTA** or a **comparison table** where visual emphasis matters.
- The user asks for a diagram, artifact, or visual explanation.

**Stay in plain Markdown** for lookups, single numbers, yes/no answers, 2-item comparisons, or small code snippets.

## 2. Content → Block mapping

| Content | `kind` | Key fields |
| --- | --- | --- |
| Executive summary / status | `kpis` | `items: [{ label, value, note?, badge?, tone? }]` |
| Topology / inventory | `grid` | `columns?`, `items: [{ title, body?, badge?, tone?, tags? }]`, `unchanged?: [...]` |
| Stack / architecture bands | `layers` | `layers: [{ name, description?, badge?, tone?, items: [...] }]` |
| Flows, sequences, states, ER, gantt | `diagram` | `source` (Mermaid 12.1 via Pele), `highlight?: [ids]`, `good?: [ids]`, `warn?: [ids]`, `dashed?: [ids]` |
| Benchmarks / delta bars | `metrics` | `title?`, `hint?`, `style? (solid\|ruler)`, `items` or `groups` (`value` or stacked `segments`) |
| Structured comparison table | `table` | `markdown` (standard MD table + `[ok:x]` `[warn:x]` `[accent:x]` `[muted:x]` badges), `highlightCol?`, `highlightRows?`, `rowTones?` |
| Side-by-side options | `compare` | `columns: [{ title, badge?, recommended?, items: ["+ pro", "- con"] }]` |
| Risk / key finding | `callout` | `title`, `body`, `tone (accent\|good\|warn\|muted)` |
| Copyable draft / CLI / post | `copybox` | `title?`, `prose?`, `content` |
| Pending approval / CTA | `decision` | `question`, `options?`, `deliverables?` |
| Walkthrough / screen layout | `steps` / `wireframe` | `items` / `zones` (`undecided: true` draws dashed box) |

Tones: `neutral | accent | good | warn | muted`. Highlight **only the decisive node, recommended option, or risk**—leave everything else calm.

## 3. Rules for clarity

- `title` states the **question**; `subtitle` states the **conclusion**; `caveat` carries assumptions/limits.
- Match the reader's language for chat artifacts; use English for durable PR/repo docs.
- Never invent measurements; label proposals and unknowns clearly.
- Keep `diagram` nodes concise (≤ 8 nodes per diagram; split if larger).

## 4. Workflow (saves maximum tokens)

1. Pipe YAML into `tk2 render -` (returns JSON with `path`; never dumps HTML into stdout):

```bash
tk2 render - << 'EOF'
title: "¿Cómo sincronizar notas offline?"
subtitle: "Merge por ítem conserva cambios paralelos sin bloquear."
blocks:
  - kind: diagram
    highlight: [Merge]
    dashed: [Manual]
    source: |
      flowchart LR
        Local[Cliente] --> Delta[Delta] --> Merge[Merge CRDT] --> Sync[Sincronizado]
        Merge -. conflicto .-> Manual[Revisión]
  - kind: table
    highlightRows: [2]
    markdown: |
      | Estrategia | Pérdida de datos | Estado |
      | --- | --- | --- |
      | Último gana (LWW) | [warn:Alta] en paralelo | [muted:Descartada] |
      | **Merge por ítem** | [ok:Nula] por campo | [accent:Recomendada] |
caveat: "Propuesta inicial; falta elegir librería CRDT."
EOF
```

2. Deliver by ADE using the returned `path`:
   - **T3 Code**: call `html_preview(path: "<path>")`, verify screenshot/console, then `html_render(path: "<path>", height: <contentHeight>)`. Never paste raw HTML inline.
   - **Browser / standalone file**: pass `--standalone` to get a full page with Light/Dark toggle.
   - **PRs / Markdown**: pass `--format svg -o diagram.svg` for a themed standalone SVG.
3. In your text reply, add only what the visual does not say—never repeat the title, subtitle, or table.

Run `tk2 schema` anytime for the full field cheat sheet.

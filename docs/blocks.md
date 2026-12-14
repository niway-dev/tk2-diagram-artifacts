# Blocks Reference & Visual Decision Matrix

Every `tk2` artifact is a YAML or JSON document with top-level framing and an ordered list of Calma blocks.

## Top-level spec fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `title` | `string` | Yes | States the question this brief answers. |
| `blocks` | `Block[]` | Yes | Non-empty ordered list of blocks (see below). |
| `eyebrow` | `string` | No | Short monospace metadata tag above the title. |
| `subtitle` | `string` | No | One-sentence conclusion or summary. |
| `lang` | `en \| es \| pt \| fr` | No | Defaults to `en`. Localizes all built-in UI chrome. |
| `theme` | `auto \| light \| dark` | No | Defaults to `auto` (`prefers-color-scheme`). |
| `caveat` | `string` | No | Footer note for assumptions, scope, or caveats. |

**Semantic tones** supported across blocks: `neutral` (default), `accent` (indigo emphasis), `good` (emerald positive), `warn` (amber risk/cost), `muted` (de-emphasized). Emphasize only the decisive node, recommended choice, or risk.

---

## Visual Decision Matrix

| Content shape | Block `kind` | Why |
| --- | --- | --- |
| Simple lookup, single metric, yes/no, short snippet | *Plain Markdown* | Faster and cleaner than an artifact. |
| 2–4 executive headline figures | `kpis` | Monospace tabular numbers with optional tone and badge. |
| Flows, UML sequences, state machines, ER, timeline, gantt, mindmap | `diagram` | Synchronous Pele SVG with adaptive Calma light/dark colors. |
| Inventory of services/modules + untouched items | `grid` | 2–4 column cards plus a dedicated `unchanged` pills strip. |
| Stacked architecture tiers | `layers` | Horizontal bands with left-border tones and component chips. |
| 2–3 competing options with pros/cons | `compare` | Side-by-side cards with `+` / `-` markers and `recommended` ring. |
| >=3 rows x >=3 criteria comparison | `table` | Accepts Markdown or structured rows with badges, `` `code` ``, and row/col highlight. |
| Numeric benchmarks or additive deltas (`+SSO`) | `metrics` | Solid horizontal bars or stacked delta bars with auto-legend. |
| Critical warning, trade-off, or takeaway | `callout` | High-signal left-accented card with inline code/bold support. |
| Ready-to-copy command, config, or message draft | `copybox` | Built-in localized Copy button; `prose: true` for text drafts. |
| Pending decision / CTA with deliverables | `decision` | Highlights the question, options, and concrete deliverables. |
| Ordered rollout or runbook | `steps` | Numbered `01..N` cards (auto horizontal for <=4, vertical for >4). |
| Rough screen / layout structure | `wireframe` | 2–3 column zone grid with `span` and dashed `undecided` areas. |

---

## All 12 blocks

### 1. `kpis`

Fields: `title?`, `items: [{ label, value, note?, badge?, tone? }]`.

```yaml
- kind: kpis
  items:
    - label: "p95 read"
      value: "0.18 ms"
      note: "100k indexed rows"
      tone: good
    - label: "SSO bundle cost"
      value: "+890 KB"
      badge: "Phase 2"
      tone: warn
```

### 2. `diagram`

Fields: `title?`, `caption?`, `source` (Mermaid 12.1 via Pele), `highlight?: string[]`, `good?: string[]`, `warn?: string[]`, `dashed?: string[]`, `fontSize?`, `maxWidth?`, `autoDirection?`.

Supports `flowchart`, `sequenceDiagram`, `stateDiagram-v2`, `erDiagram`, `timeline`, `gantt`, `mindmap`, `classDiagram`, and more. Use `highlight`/`good`/`warn`/`dashed` with node IDs for theme-adaptive emphasis (never hardcode hex colors inside Mermaid).

```yaml
- kind: diagram
  title: "Offline write path"
  highlight: [Coord]
  dashed: [Fallback]
  source: |
    flowchart LR
      Client --> Gateway --> Coord[Sync Coordinator] --> DB[(SQLite)]
      Coord -. conflict .-> Fallback[Review Queue]
  caption: "Solid path handles normal writes; dashed path handles concurrent field edits."
```

### 3. `grid`

Fields: `title?`, `columns?: 2 | 3 | 4`, `items: [{ title, body?, badge?, tone?, meta?, tags? }]`, `unchangedLabel?`, `unchanged?: string[]`.

```yaml
- kind: grid
  title: "Service inventory"
  columns: 3
  items:
    - title: "Sync Coordinator"
      badge: "New"
      tone: good
      body: "Orders per-item deltas and emits incremental snapshots."
      tags: ["edge", "crdt"]
  unchanged: ["Billing", "Attachment storage"]
```

### 4. `layers`

Fields: `title?`, `layers: [{ name, description?, badge?, tone?, items?: string[] }]`.

```yaml
- kind: layers
  title: "Monorepo layers"
  layers:
    - name: "Delivery"
      badge: "Thin"
      tone: accent
      items: ["packages/cli", "apps/web", "skills/tk2"]
    - name: "Core Engine"
      description: "Pure TS, browser-safe"
      items: ["@tk2/core", "pele"]
```

### 5. `compare`

Fields: `title?`, `columns: [{ title, subtitle?, badge?, tone?, recommended?, items: string[] }]` (at least 2 columns). Prefix items with `+ ` (good), `- ` (warn), or omit for neutral bullet; inline `` `code` `` and `**bold**` are supported.

```yaml
- kind: compare
  columns:
    - title: "Last-write-wins"
      badge: "Risk"
      tone: warn
      items:
        - "+ Minimal schema"
        - "- Offline edits silently overwrite peers"
    - title: "Per-item CRDT"
      badge: "Recommended"
      recommended: true
      items:
        - "+ Merges parallel edits per field"
        - "- Requires logical clock + stable `item_id`"
```

### 6. `table`

Fields: `title?`, `caption?`, `markdown?` OR (`columns?` + `rows?`), `highlightCol?: number | string`, `highlightRows?: number[]`, `rowTones?: Record<string, Tone>`, `compact?: boolean`.

Inline cell syntax works in both `markdown` and string cells: `[ok:x]` / `[good:x]`, `[warn:x]`, `[accent:x]`, `[muted:x]`, `[neutral:x]`, `` `code` ``, and `**bold**`. Column/row highlight indices are 1-based.

```yaml
- kind: table
  title: "Storage candidates"
  highlightCol: "p95 Read"
  highlightRows: [1]
  markdown: |
    | Engine | Driver | p95 Read | Verdict |
    | --- | --- | ---: | --- |
    | **SQLite (WAL)** | `bun:sqlite` | **0.18 ms** | [ok:Recommended] |
    | Flat JSON | `Bun.file()` | 14.60 ms | [muted:Dev only] |
```

### 7. `metrics`

Fields: `title?`, `hint?`, `max?`, `items?` OR `groups?: [{ title, hint?, max?, items }]`.
Each item accepts `label`, `value?`, `display?`, `max?`, `highlight?`, `tone?`, or `segments?: [{ value, label?, tone? }]` for stacked delta bars (legend is generated automatically from segment labels).

```yaml
- kind: metrics
  groups:
    - title: "Client bundle size"
      hint: "KB · lower is better"
      max: 2100
      items:
        - label: "Core"
          value: 938
          display: "938 KB"
        - label: "Core + Sync + SSO"
          display: "2,074 KB"
          segments:
            - { value: 938, label: "Core", tone: neutral }
            - { value: 246, label: "+Sync", tone: accent }
            - { value: 890, label: "+SSO", tone: warn }
```

### 8. `callout`

Fields: `title`, `body` (supports `` `code` `` and `**bold**`), `tone?` (default `accent`), `badge?`.

```yaml
- kind: callout
  title: "Defer SSO to Phase 2"
  body: "Bundling `@app/sso` adds **890 KB** for fewer than 5% of initial workspaces."
  tone: warn
  badge: "Risk"
```

### 9. `copybox`

Fields: `title?`, `label?`, `language?`, `prose?: boolean`, `content`.

```yaml
- kind: copybox
  title: "Render locally"
  content: "tk2 render examples/architecture-brief.yaml --standalone -o /tmp/brief.html"
```

### 10. `decision`

Fields: `title?`, `question`, `options?: (string | { label, detail?, recommended? })[]`, `deliverables?: string[]`, `badge?`.

```yaml
- kind: decision
  question: "Approve Phase 1 with Option 2B (Sync Coordinator + direct SQL)?"
  options:
    - { label: "Option 2B", detail: "+246 KB bundle, 3.7x faster queries.", recommended: true }
    - { label: "Option 2A", detail: "Ships SSO day 1 (+890 KB)." }
  deliverables: ["PR 1: Sync Coordinator", "PR 2: Direct SQL migration"]
```

### 11. `steps`

Fields: `title?`, `layout?: "horizontal" | "vertical"` (defaults to `horizontal` for <=4 items, `vertical` for >4), `items: [{ title, detail?, badge?, tone? }]`.

```yaml
- kind: steps
  title: "Rollout sequence"
  items:
    - { title: "Ship schema", detail: "Add sync_ops table in WAL mode.", tone: accent }
    - { title: "Enable shadow sync", detail: "Compare deltas in staging.", badge: "Gate" }
    - { title: "Cut over clients", detail: "Roll out by workspace cohort.", tone: good }
```

### 12. `wireframe`

Fields: `title?`, `columns?: 2 | 3`, `zones: [{ label, note?, span?: 1 | 2 | 3, undecided?: boolean, items?: string[] }]`.

```yaml
- kind: wireframe
  title: "Playground layout"
  columns: 3
  zones:
    - { label: "YAML editor", span: 1, items: ["Preset selector", "Validation hints"] }
    - { label: "Live Calma preview", span: 2, note: "Client-side @tk2/core render" }
    - { label: "Shareable URL state", span: 3, undecided: true }
```

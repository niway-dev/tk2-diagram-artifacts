---
name: tk2
description: Compile compact YAML specs into visual artifacts, UI wireframes, red-marker screenshot annotations, and Pele UML/graph diagrams via the local `tk2` CLI. Trigger automatically when synthesizing >=2 sources or subagents, comparing >=3 benchmarks or deltas, explaining a topology or flow of >=3 services, sketching a UI screen layout, pointing out UI edits on a screenshot, presenting a multi-criteria table, or asking for a decision with trade-offs. Also trigger whenever invoked directly (`/tk2`, "haz un tk2 de eso", "explícalo visualmente") to distill the previous response into a high-signal visual. Not for simple lookups, single numbers, yes/no answers, or short code snippets.
---

# tk2 — Local Visual Artifacts, Wireframes & Screenshot Markup

**Hard rule:** Never hand-write HTML or SVG yourself. Pick the right blocks, pipe compact YAML to `tk2 render -`, read `path` from JSON, and deliver it. Works globally across every repo with zero per-project setup.

## 1. Two ways `/tk2` is used

1. **Automatic:** When an answer has structure, trade-offs, benchmarks, a flow, a UI mockup, or screenshot feedback where a visual beats Markdown.
2. **On-demand on a previous answer:** When the user runs `/tk2` (or says *"turn that into a tk2"*, *"diagram that"*, *"haz un tk2 de eso"*) right after any dense text answer, distill the previous explanation into the highest-signal `tk2` visual without repeating its prose.

## 2. Visual Decision Matrix

Stay in **plain Markdown** for simple lookups, single numbers, yes/no answers, 2-item lists, or short code snippets.

| When you need to show... | Pick | Key fields & notes |
| --- | --- | --- |
| Simple lookup, single metric, yes/no, short snippet | **Plain Markdown** | Do **not** invoke `tk2`. |
| >=3 rows x >=3 criteria comparison | `table` | `markdown` (or `columns`/`rows`), `[ok:]` `[warn:]` `[accent:]` `[muted:]` badges, inline `` `code` ``, `highlightCol`, `highlightRows`, `rowTones`, `compact` |
| Numeric benchmarks, latency, additive deltas (`+SSO`) | `metrics` | `items` or `groups` (`value` for solid horizontal bars, `segments` for stacked delta bars, `max`, `hint`, `highlight`) |
| Flows, interactions, lifecycles, data models, schedules | `diagram` | Pele / Mermaid 12.1 (`flowchart`, `sequenceDiagram`, `stateDiagram-v2`, `erDiagram`, `timeline`, `gantt`, `mindmap`); adaptive `highlight`, `good`, `warn`, `dashed` node IDs |
| Point out UI edits on a screenshot | `annotate` | `src` (local path auto-inlined by CLI), `unit?` (`percent`\|`px`), `grid?` (`true` for calibration ruler), `marks: [{ type: box\|ring\|arrow\|pin, x?, y?, w?, h?, from?, to?, tag?, label?, note?, tone?, dashed? }]` |
| Fast UI screen / layout mockup | `wireframe` | `frame?`, `actions?`, `layout?` (`equal`\|`sidebar`\|`sidebar-wide`), `columns?` (2–4), `zones: [{ label, note?, span?, rowSpan?, height?, tone?, badge?, undecided?, items? }]` |
| Service inventory (with untouched items) | `grid` | `columns` (2–4), `items: [{ title, body?, badge?, tone?, meta?, tags? }]`, `unchangedLabel?`, `unchanged: [...]` |
| Architecture stack / horizontal tiers | `layers` | `layers: [{ name, description?, badge?, tone?, items: [...] }]` |
| Binary or ternary trade-off options | `compare` | `columns: [{ title, subtitle?, badge?, recommended?, items: ["+ pro", "- con"] }]` |
| Executive status (2–4 headline figures) | `kpis` | `items: [{ label, value, note?, badge?, tone? }]` |
| Critical risk, caveat, or key finding | `callout` | `title`, `body` (supports `` `code` `` and `**bold**`), `tone`, `badge?` |
| Copyable command, snippet, or message draft | `copybox` | `title?`, `language?`, `prose?`, `content` |
| Pending approval / next-step CTA | `decision` | `title?`, `question`, `options?`, `deliverables?`, `badge?` |
| Sequential rollout / runbook | `steps` | `layout?` (`horizontal`\|`vertical`), `items: [{ title, detail?, badge?, tone? }]` |

Tones: `neutral | accent | good | warn | muted` (plus `danger` red default on `annotate` marks). Highlight **only** the decisive node, recommended option, or target change.

## 3. Precision workflow for `annotate` (no coordinate guessing)

- **User pasted a screenshot (no DOM):**
  1. Run `tk2 grid /path/to/screenshot.png` -> returns JSON `{ path, width, height }` with a labeled `0–100%` coordinate ruler overlaid on the image.
  2. Inspect that grid preview (e.g. via `html_preview`), read the exact `x, y, w, h` off the ticks, then render the final `annotate` spec **without** `grid: true`.
- **Live web app open in browser/preview:**
  1. Measure the exact target box with `getBoundingClientRect()` (scaled by `devicePixelRatio` if the screenshot is Retina).
  2. Pass raw pixel coordinates with `unit: px` — `tk2 render` reads `W×H` directly from the PNG/JPEG/WebP/SVG header and converts to `%` automatically (zero mental division).

## 4. Clarity, Language & Compile Loop

- **Language (`lang`):** Match the user's language (`en`, `es`, `pt`, `fr`) for chat briefs; use `lang: en` for durable repo/PR docs.
- **Framing:** `title` states the question; `subtitle` states the conclusion; `caveat` states assumptions. Keep each `diagram` to <=8 nodes.
- **Compile:** Pipe YAML directly to `tk2 render -` (stdout returns `tk2.render-result/1` JSON with `path`). On exit code `2`, fix `issues[].path` using `issues[].hint` and retry once. Run `tk2 schema <block>` anytime for exact fields.

```bash
tk2 render - << 'EOF'
lang: en
title: "Where should the new Share button go?"
blocks:
  - kind: annotate
    src: ./playground.png
    marks:
      - type: box
        x: 63
        y: 12
        w: 11.5
        h: 6.5
        dashed: true
        tag: "+ Share"
        label: "Place Share next to Block guide"
EOF
```

## 5. ADE Delivery Matrix

Use the `path` returned by `tk2 render -`:

| Host / Surface | Delivery steps |
| --- | --- |
| **T3 Code** | Call `html_preview(path: "<path>")`, verify layout & console, then `html_render(path: "<path>", height: <contentHeight>)`. Never inline raw HTML. |
| **Threadbear / HTML artifact hosts** | Pass the static HTML file at `path` directly to the host artifact viewer. |
| **PRs, issues, Markdown docs** | Run `tk2 render - --format svg -o diagram.svg` (or pass a `.mmd` file) and embed the themed standalone SVG. |
| **Plain terminal** (not T3 Code, not an artifact host) | Run `tk2 render - --open`: it writes a standalone page, opens it in the default browser, and returns `url`. Reply with that `file://` link. If `opened` is `false` (SSH, headless), report `path` and the takeaways instead; the link only helps a reader on the same machine. |
| **Standalone browser / sharing** | Run `tk2 render - --standalone -o /tmp/brief.html` for a self-contained page with a Light/Dark toggle. |

In your text reply, add only context the visual does not cover—never repeat the title, subtitle, or table.

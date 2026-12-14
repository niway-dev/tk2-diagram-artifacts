import type { BlockKind } from "@tk2/core";

export interface PlaygroundPreset {
  id: string;
  label: string;
  description: string;
  yaml: string;
}

export interface BlockDocItem {
  kind: BlockKind;
  name: string;
  summary: string;
  whenToUse: string;
  keyFields: string[];
  snippet: string;
  presetId: string;
}

export const HOME_DEMO_YAML = `eyebrow: "tk2 · architecture brief"
title: "Move auth checks to the edge worker?"
subtitle: "Cuts p95 latency by 42 ms while leaving billing and email untouched."
blocks:
  - kind: diagram
    highlight: [Edge]
    good: [Cache]
    source: |
      flowchart LR
        Client --> Edge[Edge Auth] --> API[Core API]
        Edge --> Cache[(JWKS Cache)]
  - kind: metrics
    title: "p95 auth latency"
    hint: "lower is better"
    max: 60
    items:
      - label: "Origin middleware"
        value: 54
        display: "54 ms"
      - label: "Edge JWKS cache"
        value: 12
        display: "12 ms"
        highlight: true`;

export const PLAYGROUND_PRESETS: readonly PlaygroundPreset[] = [
  {
    id: "decision-brief",
    label: "Decision Brief",
    description: "KPIs, highlighted topology, side-by-side trade-offs, and a clear approval CTA.",
    yaml: `eyebrow: "tk2 · decision brief"
title: "Adopt read replicas for analytics queries?"
subtitle: "Isolates heavy dashboard scans from checkout transactions with minimal operational overhead."
blocks:
  - kind: kpis
    items:
      - label: "Checkout p99"
        value: "18 ms"
        badge: "-64%"
        tone: good
        note: "After offloading BI scans"
      - label: "Replica lag"
        value: "< 120 ms"
        badge: "Within SLA"
        tone: accent
        note: "Async WAL streaming"
      - label: "Monthly delta"
        value: "+$240"
        badge: "1 instance"
        tone: neutral
        note: "Same region standby"

  - kind: diagram
    title: "Traffic split"
    highlight: [Replica]
    good: [Primary]
    source: |
      flowchart LR
        App[Checkout API] --> Primary[(Primary DB)]
        BI[Analytics Worker] --> Replica[(Read Replica)]
        Primary -. async WAL .-> Replica

  - kind: compare
    title: "Options considered"
    columns:
      - title: "Read replica"
        badge: "Recommended"
        recommended: true
        items:
          - "+ Zero schema changes; SQL stays identical."
          - "+ Isolates CPU and buffer pool from checkout."
          - "- Eventual consistency (~120 ms lag)."
      - title: "Separate warehouse"
        badge: "Deferred"
        tone: warn
        items:
          - "+ Better for multi-year OLAP rollups."
          - "- Requires CDC pipeline and new SQL dialect."

  - kind: decision
    title: "Approval required"
    question: "Provision a single read replica in us-east-1 before Friday's launch?"
    deliverables:
      - "Terraform module for replica + PgBouncer pool"
      - "Read-only connection string in analytics worker"
    options:
      - label: "Approve replica rollout"
        detail: "Ship this sprint; revisit warehouse in Q3"
        recommended: true
      - label: "Hold for warehouse RFC"
        detail: "Keep current query throttling for 3 more weeks"
caveat: "Latency figures measured on staging replay of 24h production traffic."`,
  },
  {
    id: "offline-sync",
    label: "Offline Sync",
    description:
      "CRDT merge flow with dashed manual-review path, compare cards, and metric groups.",
    yaml: `eyebrow: "tk2 · offline-sync"
title: "How should we sync offline notes without overwriting edits?"
subtitle: "Item-level CRDT deltas preserve concurrent edits without blocking offline users."
blocks:
  - kind: diagram
    title: "Sync pipeline"
    highlight: [Merge]
    dashed: [Manual]
    source: |
      flowchart LR
        Local[Local Client] --> Delta[Item Delta] --> Merge[CRDT Merge] --> Sync[Synced State]
        Merge -. same field .-> Manual[Manual Review]
        Manual -. resolved .-> Sync

  - kind: compare
    title: "Conflict strategy"
    columns:
      - title: "Last-Write-Wins (LWW)"
        badge: "Risk"
        tone: warn
        items:
          - "+ Simple timestamp comparison."
          - "- Offline edit can silently drop a teammate's changes."
      - title: "Item-level CRDT merge"
        badge: "Recommended"
        recommended: true
        items:
          - "+ Merges parallel field edits cleanly."
          - "- Requires logical clock and stable item IDs."

  - kind: metrics
    groups:
      - title: "Edit loss risk"
        hint: "lower is better"
        max: 10
        items:
          - label: "Last-Write-Wins"
            value: 8
            display: "8/10"
          - label: "Item-level CRDT"
            value: 1
            display: "1/10"
            highlight: true
      - title: "Implementation effort"
        hint: "lower is better"
        max: 10
        items:
          - label: "Last-Write-Wins"
            value: 2
            display: "2/10"
          - label: "Item-level CRDT"
            value: 6
            display: "6/10"
            highlight: true
caveat: "Illustrative architecture comparison compiled live with @tk2/core."`,
  },
  {
    id: "comparison-table",
    label: "Comparison Table",
    description:
      "Enhanced Markdown table with inline semantic badges, column highlight, and callout.",
    yaml: `eyebrow: "tk2 · runtime benchmark"
title: "Which SVG renderer fits a zero-server agent CLI?"
subtitle: "Comparing startup latency, dependencies, and dark-mode fidelity across candidates."
blocks:
  - kind: table
    title: "Renderer matrix"
    caption: "Inline badges parsed directly from standard Markdown table cells."
    highlightCol: "Pele (tk2)"
    markdown: |
      | Criterion | Pele (tk2) | Mermaid CLI | Custom SVG |
      | --- | --- | --- | --- |
      | Cold start | [ok:18 ms] | [warn:1,900 ms] | [ok:5 ms] |
      | Browser runtime | [ok:None] | [warn:Chromium] | [ok:None] |
      | Light / Dark CSS | [accent:Native vars] | Static inline | Manual |
      | UML + Flowcharts | [ok:12+ types] | [ok:15+ types] | [muted:Hand-coded] |
      | Agent token cost | [ok:~20 lines YAML] | ~25 lines | [warn:~350 lines] |

  - kind: metrics
    title: "Total render latency (ms)"
    hint: "stacked breakdown · lower is better"
    max: 100
    items:
      - label: "tk2 + Pele"
        display: "18 ms"
        highlight: true
        segments:
          - value: 6
            label: "YAML"
            tone: accent
          - value: 12
            label: "SVG"
            tone: good
      - label: "Headless browser"
        display: "1,900 ms (capped)"
        segments:
          - value: 78
            label: "Boot"
            tone: warn
          - value: 22
            label: "Render"
            tone: muted

  - kind: callout
    tone: good
    badge: "Takeaway"
    title: "Single-pass synchronous compilation"
    body: "Because Pele resolves layout synchronously without headless Chrome, the exact same @tk2/core bundle runs in both the local CLI and the browser."`,
  },
  {
    id: "uml-sequence",
    label: "UML Sequence",
    description:
      "Pele sequence + state diagrams paired with rollout steps and a ready-to-copy command.",
    yaml: `eyebrow: "tk2 · protocol flow"
title: "Webhook signature verification and replay guard"
subtitle: "Validates HMAC-SHA256 before enqueuing jobs and rejects stale timestamps."
blocks:
  - kind: diagram
    title: "Request handshake"
    source: |
      sequenceDiagram
        participant Provider
        participant Gateway
        participant Redis
        participant Queue
        Provider->>Gateway: POST /webhooks (X-Sig, X-Timestamp)
        Gateway->>Gateway: Verify HMAC-SHA256 & 5m window
        Gateway->>Redis: SETNX delivery_id EX 600
        alt New delivery
          Redis-->>Gateway: OK
          Gateway->>Queue: Enqueue event
          Gateway-->>Provider: 202 Accepted
        else Duplicate replay
          Redis-->>Gateway: nil
          Gateway-->>Provider: 200 Duplicate ignored
        end

  - kind: steps
    title: "Rollout sequence"
    layout: horizontal
    items:
      - title: "1. Shadow verify"
        badge: "Day 1"
        tone: neutral
        detail: "Log signature mismatches without rejecting traffic."
      - title: "2. Enforce HMAC"
        badge: "Day 3"
        tone: accent
        detail: "Return 401 on invalid digests or skewed clocks."
      - title: "3. Enable dedupe"
        badge: "Day 5"
        tone: good
        detail: "Activate 10-minute Redis replay key window."

  - kind: copybox
    title: "Verify locally"
    label: "CLI command"
    language: "bash"
    content: "tk2 render webhook-flow.yaml --standalone -o /tmp/webhook-flow.html"`,
  },
];

export const BLOCK_DOCS: readonly BlockDocItem[] = [
  {
    kind: "kpis",
    name: "KPIs",
    summary: "Executive stat cards for 2–4 headline metrics with optional delta badges.",
    whenToUse: "Opening a brief with key outcomes, latency drops, cost deltas, or SLA numbers.",
    keyFields: ["items[].label", "items[].value", "items[].badge", "items[].tone", "items[].note"],
    snippet: `- kind: kpis
  items:
    - label: "p95 latency"
      value: "12 ms"
      badge: "-78%"
      tone: good`,
    presetId: "decision-brief",
  },
  {
    kind: "diagram",
    name: "Diagram (Pele)",
    summary:
      "Mermaid 12.1 SVG via Pele with adaptive highlight, good, warn, and dashed node tones.",
    whenToUse: "Topologies, request flows, UML sequence, state machines, ER diagrams, timelines.",
    keyFields: ["source", "highlight", "good", "warn", "dashed", "caption"],
    snippet: `- kind: diagram
  title: "Auth flow"
  highlight: [Edge]
  source: |
    flowchart LR
      Client --> Edge --> API`,
    presetId: "offline-sync",
  },
  {
    kind: "table",
    name: "Table",
    summary: "Structured or raw Markdown tables with inline badges and column/row highlighting.",
    whenToUse:
      "Multi-criteria comparisons (3+ rows x 3+ columns) where scanning attributes matters.",
    keyFields: ["markdown", "columns", "rows", "highlightCol", "highlightRows", "compact"],
    snippet: `- kind: table
  highlightCol: "Pele"
  markdown: |
    | Engine | Startup | Deps |
    | --- | --- | --- |
    | Pele | [ok:18ms] | [accent:0] |`,
    presetId: "comparison-table",
  },
  {
    kind: "metrics",
    name: "Metrics",
    summary: "Pure Calma horizontal bars and stacked delta bars, optionally organized in groups.",
    whenToUse: "Numeric benchmarks, latency/cost breakdowns, or additive delta comparisons.",
    keyFields: ["items", "groups", "max", "hint", "items[].segments", "items[].highlight"],
    snippet: `- kind: metrics
  title: "Latency (ms)"
  max: 60
  items:
    - label: "Origin"
      value: 54
    - label: "Edge"
      value: 12
      highlight: true`,
    presetId: "offline-sync",
  },
  {
    kind: "compare",
    name: "Compare",
    summary: "Side-by-side option cards with recommended emphasis and +/- bullet styling.",
    whenToUse: "Binary or ternary architectural trade-offs with clear pros and cons.",
    keyFields: ["columns[].title", "columns[].items", "columns[].recommended", "columns[].tone"],
    snippet: `- kind: compare
  columns:
    - title: "Read replica"
      recommended: true
      items: ["+ Same SQL", "- 120ms lag"]
    - title: "Warehouse"
      items: ["+ OLAP scale", "- CDC setup"]`,
    presetId: "decision-brief",
  },
  {
    kind: "grid",
    name: "Grid",
    summary: "2–4 column service/component inventory cards with optional untouched pill strip.",
    whenToUse:
      "Listing affected modules, microservices, or blast radius alongside unchanged items.",
    keyFields: ["columns", "items[].title", "items[].tags", "unchanged", "unchangedLabel"],
    snippet: `- kind: grid
  columns: 2
  items:
    - title: "edge-auth"
      badge: "Modified"
      tone: accent
  unchanged: ["billing", "mailer"]`,
    presetId: "decision-brief",
  },
  {
    kind: "layers",
    name: "Layers",
    summary: "Stacked horizontal architecture bands showing system tiers and ownership.",
    whenToUse: "Stack overviews, security boundaries, or clean layered architecture diagrams.",
    keyFields: ["layers[].name", "layers[].description", "layers[].items", "layers[].tone"],
    snippet: `- kind: layers
  layers:
    - name: "Edge"
      tone: accent
      items: ["WAF", "JWKS verify"]
    - name: "Core"
      items: ["Orders API", "Postgres"]`,
    presetId: "decision-brief",
  },
  {
    kind: "callout",
    name: "Callout",
    summary: "Focused notice strip for risks, constraints, invariants, or key takeaways.",
    whenToUse: "Surfacing a critical caveat, migration hazard, or single crisp recommendation.",
    keyFields: ["title", "body", "tone", "badge"],
    snippet: `- kind: callout
  tone: warn
  badge: "Constraint"
  title: "Requires sticky sessions"
  body: "Drain active WebSockets before cutover."`,
    presetId: "comparison-table",
  },
  {
    kind: "decision",
    name: "Decision",
    summary: "Actionable CTA card with question, deliverables checklist, and selectable options.",
    whenToUse: "Ending a design review or RFC with an explicit sign-off prompt for the user.",
    keyFields: ["question", "deliverables", "options", "badge"],
    snippet: `- kind: decision
  question: "Ship read replica this sprint?"
  options:
    - label: "Approve"
      recommended: true
    - label: "Defer to Q3"`,
    presetId: "decision-brief",
  },
  {
    kind: "steps",
    name: "Steps",
    summary: "Numbered horizontal or vertical rollout milestones with tone badges.",
    whenToUse: "Migration phases, rollout playbooks, or sequential onboarding checklists.",
    keyFields: ["layout", "items[].title", "items[].detail", "items[].badge", "items[].tone"],
    snippet: `- kind: steps
  layout: horizontal
  items:
    - title: "Shadow mode"
      badge: "Day 1"
    - title: "Enforce"
      badge: "Day 3"
      tone: good`,
    presetId: "uml-sequence",
  },
  {
    kind: "copybox",
    name: "Copybox",
    summary: "One-click copyable command, snippet, or prose draft box with localized feedback.",
    whenToUse: "Ready-to-run shell commands, PR summaries, config blocks, or release drafts.",
    keyFields: ["content", "label", "language", "prose"],
    snippet: `- kind: copybox
  label: "Install"
  language: "bash"
  content: "tk2 skills install && tk2 init"`,
    presetId: "uml-sequence",
  },
  {
    kind: "wireframe",
    name: "Wireframe",
    summary: "Low-fidelity multi-column UI layout skeleton with optional undecided zones.",
    whenToUse: "Aligning on screen regions and information hierarchy before writing UI code.",
    keyFields: ["columns", "zones[].label", "zones[].span", "zones[].undecided", "zones[].items"],
    snippet: `- kind: wireframe
  columns: 3
  zones:
    - label: "Sidebar"
      items: ["Nav", "Filters"]
    - label: "Main canvas"
      span: 2
      undecided: true`,
    presetId: "decision-brief",
  },
];

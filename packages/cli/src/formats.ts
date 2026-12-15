import { readFileSync } from "node:fs";
import {
  BLOCK_KINDS,
  SpecValidationError,
  type BlockKind,
  type ThemeMode,
  type Tone,
  type ValidationIssue,
} from "@tk2/core";

// `src/formats.ts` and the bundled `dist/cli.js` both sit one level below package.json.
function readCliVersion(): string {
  try {
    const pkg = JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8")) as {
      version?: unknown;
    };
    return typeof pkg.version === "string" ? pkg.version : "0.0.0";
  } catch {
    return "0.0.0";
  }
}

export const CLI_VERSION = readCliVersion();

export const SCHEMA_RENDER_RESULT = "tk2.render-result/1" as const;
export const SCHEMA_GRID_RESULT = "tk2.grid-result/1" as const;
export const SCHEMA_VALIDATE_RESULT = "tk2.validate-result/1" as const;
export const SCHEMA_INFO = "tk2.schema/1" as const;
export const SCHEMA_SKILLS_INSTALL_RESULT = "tk2.skills-install-result/1" as const;
export const SCHEMA_INIT_RESULT = "tk2.init-result/1" as const;
export const SCHEMA_DOCTOR_RESULT = "tk2.doctor-result/1" as const;
export const SCHEMA_ERROR = "tk2.error/1" as const;

export const TONES: readonly Tone[] = ["neutral", "accent", "good", "warn", "muted"] as const;
export const THEMES: readonly ThemeMode[] = ["auto", "light", "dark"] as const;

export interface RenderResult {
  schema: typeof SCHEMA_RENDER_RESULT;
  ok: true;
  path: string;
  /** Absolute, percent-encoded `file://` URL of `path`. */
  url: string;
  format: "html" | "svg";
  theme: ThemeMode;
  lang: string;
  blocks: number;
  diagrams: number;
  bytes: number;
  /** Present only with `--open`: whether the OS opener launched. */
  opened?: boolean;
  /** Present only when `--open` failed: short reason. */
  openError?: string;
}

export interface GridResult {
  schema: typeof SCHEMA_GRID_RESULT;
  ok: true;
  path: string;
  /** Absolute, percent-encoded `file://` URL of `path`. */
  url: string;
  width: number | null;
  height: number | null;
  bytes: number;
  /** Present only with `--open`: whether the OS opener launched. */
  opened?: boolean;
  /** Present only when `--open` failed: short reason. */
  openError?: string;
}

export interface ValidateResult {
  schema: typeof SCHEMA_VALIDATE_RESULT;
  ok: true;
  title: string;
  lang: string;
  blocks: number;
  kinds: BlockKind[];
}

export interface BlockSchemaDoc {
  summary: string;
  required: string[];
  optional: string[];
  example: string;
}

export interface SchemaResult {
  schema: typeof SCHEMA_INFO;
  version: string;
  locales: string[];
  tones: Tone[];
  themes: ThemeMode[];
  blocks: Partial<Record<BlockKind, BlockSchemaDoc>>;
}

export interface SkillsInstallResult {
  schema: typeof SCHEMA_SKILLS_INSTALL_RESULT;
  ok: true;
  mode: "copy" | "symlink";
  targets: string[];
  source: string;
}

export interface InitResult {
  schema: typeof SCHEMA_INIT_RESULT;
  ok: true;
  file: string;
  action: "created" | "updated" | "unchanged";
}

export interface DoctorCheck {
  name: string;
  ok: boolean;
  detail: string;
}

export interface DoctorResult {
  schema: typeof SCHEMA_DOCTOR_RESULT;
  ok: boolean;
  checks: DoctorCheck[];
}

export interface ErrorResult {
  schema: typeof SCHEMA_ERROR;
  ok: false;
  code: string;
  message: string;
  issues?: ValidationIssue[];
}

export class CliError extends Error {
  readonly code: string;
  readonly exitCode: 1 | 2;
  readonly issues?: ValidationIssue[];

  constructor(code: string, message: string, exitCode: 1 | 2 = 1, issues?: ValidationIssue[]) {
    super(message);
    this.name = "CliError";
    this.code = code;
    this.exitCode = exitCode;
    this.issues = issues;
  }
}

export const BLOCK_SCHEMAS: Record<BlockKind, BlockSchemaDoc> = {
  kpis: {
    summary: "Executive summary strip of key metrics and status indicators.",
    required: ["kind", "items[{ label, value }]"],
    optional: ["title", "items[].note", "items[].badge", "items[].tone"],
    example: `- kind: kpis
  items:
    - label: "Bundle delta"
      value: "-78%"
      badge: "Verified"
      tone: good`,
  },
  diagram: {
    summary:
      "Mermaid diagram compiled locally to crisp SVG via Pele with semantic node highlights.",
    required: ["kind", "source"],
    optional: [
      "title",
      "caption",
      "highlight[]",
      "good[]",
      "warn[]",
      "dashed[]",
      "fontSize",
      "maxWidth",
      "autoDirection",
    ],
    example: `- kind: diagram
  title: "Sync flow"
  highlight: [Merge]
  source: |
    flowchart LR
      Client[Client] --> Merge[CRDT Merge] --> Store[Store]`,
  },
  grid: {
    summary: "Responsive card grid for service inventories, modules, or system topologies.",
    required: ["kind", "items[{ title }]"],
    optional: [
      "title",
      "columns (2|3|4)",
      "items[].body",
      "items[].badge",
      "items[].tone",
      "items[].meta",
      "items[].tags[]",
      "unchangedLabel",
      "unchanged[]",
    ],
    example: `- kind: grid
  columns: 3
  items:
    - title: "@tk2/core"
      badge: "Pure TS"
      tone: accent
      body: "Schema validation and HTML/SVG rendering."`,
  },
  layers: {
    summary: "Horizontal stacked architecture bands showing responsibilities across tiers.",
    required: ["kind", "layers[{ name }]"],
    optional: [
      "title",
      "layers[].description",
      "layers[].badge",
      "layers[].tone",
      "layers[].items[]",
    ],
    example: `- kind: layers
  layers:
    - name: "Presentation"
      tone: accent
      items: ["Built-in Light/Dark CSS", "Responsive HTML", "Standalone SVG"]`,
  },
  compare: {
    summary: "Side-by-side option cards highlighting trade-offs and a recommended choice.",
    required: ["kind", "columns[>=2 { title, items[] }]"],
    optional: [
      "title",
      "columns[].subtitle",
      "columns[].badge",
      "columns[].tone",
      "columns[].recommended",
    ],
    example: `- kind: compare
  columns:
    - title: "Last-write-wins"
      items: ["+ Simple", "- Loses concurrent edits"]
    - title: "CRDT merge"
      recommended: true
      items: ["+ Preserves parallel edits", "- Slightly larger state"]`,
  },
  table: {
    summary:
      "Structured comparison table supporting Markdown tables with inline [ok:x]/[warn:x]/[accent:x]/[muted:x] badges or explicit columns/rows.",
    required: ["kind", "markdown OR (columns[] and rows[])"],
    optional: ["title", "caption", "highlightCol", "highlightRows[]", "rowTones", "compact"],
    example: `- kind: table
  highlightRows: [2]
  markdown: |
    | Option | Delta | Status |
    | --- | ---: | :---: |
    | LWW | +12 KB | [warn:Lossy] |
    | **CRDT** | **+48 KB** | [ok:Recommended] |`,
  },
  metrics: {
    summary: "Horizontal benchmark or delta bars with optional stacked segments and groupings.",
    required: ["kind", "items[] OR groups[]"],
    optional: [
      "title",
      "hint",
      "max",
      "items[].value",
      "items[].display",
      "items[].highlight",
      "items[].tone",
      "items[].segments[]",
    ],
    example: `- kind: metrics
  title: "Render latency (ms)"
  items:
    - label: "Cold render"
      value: 18
      display: "18 ms"
      tone: good`,
  },
  callout: {
    summary: "Highlighted note, key finding, or risk banner.",
    required: ["kind", "title", "body"],
    optional: ["tone", "badge"],
    example: `- kind: callout
  tone: warn
  badge: "Risk"
  title: "Migration requires backfill"
  body: "Existing records must be re-indexed before enabling strict mode."`,
  },
  copybox: {
    summary: "Copy-ready command snippet, config block, or draft prose with a Copy button.",
    required: ["kind", "content"],
    optional: ["title", "label", "language", "prose"],
    example: `- kind: copybox
  title: "Render from stdin"
  language: bash
  content: "tk2 render - < spec.yaml"`,
  },
  decision: {
    summary: "Pending decision card with clear question, options, and deliverables CTA.",
    required: ["kind", "question"],
    optional: ["title", "options[]", "deliverables[]", "badge"],
    example: `- kind: decision
  question: "Adopt item-level CRDT merge?"
  options:
    - label: "Approve CRDT merge"
      recommended: true
    - label: "Keep LWW for v1"`,
  },
  steps: {
    summary: "Ordered walkthrough or implementation timeline in horizontal or vertical layout.",
    required: ["kind", "items[{ title }]"],
    optional: [
      "title",
      "layout (horizontal|vertical)",
      "items[].detail",
      "items[].badge",
      "items[].tone",
    ],
    example: `- kind: steps
  layout: horizontal
  items:
    - title: "Validate spec"
      detail: "tk2 validate spec.yaml"
    - title: "Render HTML"
      detail: "tk2 render spec.yaml"`,
  },
  wireframe: {
    summary:
      "Low-fidelity UI screen or layout mockup with optional window frame, action stubs, sidebar layout, row/column spans, and undecided dashed zones.",
    required: ["kind", "zones[{ label }]"],
    optional: [
      "title",
      "frame (string|boolean)",
      "actions[]",
      "columns (2|3|4)",
      "layout (equal|sidebar|sidebar-wide)",
      "zones[].note",
      "zones[].span (1|2|3|4)",
      "zones[].rowSpan (1|2|3)",
      "zones[].height (sm|md|lg)",
      "zones[].tone",
      "zones[].badge",
      "zones[].undecided",
      "zones[].items[]",
    ],
    example: `- kind: wireframe
  frame: "playground"
  actions: ["Share", "Guide", "Export"]
  layout: sidebar
  columns: 3
  zones:
    - label: "Examples rail"
      rowSpan: 2
      items: ["Structure", "Data"]
    - label: "Context bar"
      span: 2
    - label: "YAML editor"
      height: lg
      tone: accent
    - label: "Live preview"
      height: lg`,
  },
  annotate: {
    summary:
      "Screenshot or UI image with red markers (box, ring, arrow, pin), optional 10x10 calibration grid, percentage or auto-converted pixel coordinates, and a numbered change legend. Local paths are inlined automatically by CLI render.",
    required: ["kind", "src", "marks[{ type, ... }] (or grid: true)"],
    optional: [
      "title",
      "caption",
      "alt",
      "unit (percent|px)",
      "imageWidth",
      "imageHeight",
      "grid (boolean)",
      "marks[].x",
      "marks[].y",
      "marks[].w",
      "marks[].h",
      "marks[].from ([x, y])",
      "marks[].to ([x, y])",
      "marks[].tag",
      "marks[].label",
      "marks[].note",
      "marks[].tone (danger|accent|good|warn)",
      "marks[].dashed",
    ],
    example: `- kind: annotate
  title: "Proposed toolbar change"
  src: ./screenshot.png
  unit: px
  marks:
    - type: box
      x: 708
      y: 76
      w: 102
      h: 32
      dashed: true
      tag: "+ Share"
      label: "Place Share action next to Block guide"`,
  },
};

export function isBlockKind(value: string): value is BlockKind {
  return (BLOCK_KINDS as readonly string[]).includes(value);
}

export function formatError(err: unknown): { payload: ErrorResult; exitCode: number } {
  if (err instanceof SpecValidationError) {
    return {
      payload: {
        schema: SCHEMA_ERROR,
        ok: false,
        code: "SPEC_VALIDATION_ERROR",
        message: err.message,
        issues: err.issues,
      },
      exitCode: 2,
    };
  }

  if (err instanceof CliError) {
    return {
      payload: {
        schema: SCHEMA_ERROR,
        ok: false,
        code: err.code,
        message: err.message,
        ...(err.issues ? { issues: err.issues } : {}),
      },
      exitCode: err.exitCode,
    };
  }

  const message = err instanceof Error ? err.message : String(err);
  return {
    payload: {
      schema: SCHEMA_ERROR,
      ok: false,
      code: "ENGINE_ERROR",
      message,
    },
    exitCode: 1,
  };
}

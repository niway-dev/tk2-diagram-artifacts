import { parse as parseYaml } from "yaml";

export type Tone = "neutral" | "accent" | "good" | "warn" | "muted";
export type ThemeMode = "auto" | "light" | "dark";

export interface KpiItem {
  label: string;
  value: string | number;
  note?: string;
  badge?: string;
  tone?: Tone;
}

export interface KpisBlock {
  kind: "kpis";
  title?: string;
  items: KpiItem[];
}

export interface DiagramBlock {
  kind: "diagram";
  title?: string;
  caption?: string;
  source: string;
  highlight?: string[];
  good?: string[];
  warn?: string[];
  dashed?: string[];
  fontSize?: number;
  maxWidth?: number;
  autoDirection?: boolean;
}

export interface GridCard {
  title: string;
  body?: string;
  badge?: string;
  tone?: Tone;
  meta?: string;
  tags?: string[];
}

export interface GridBlock {
  kind: "grid";
  title?: string;
  columns?: 2 | 3 | 4;
  items: GridCard[];
  unchangedLabel?: string;
  unchanged?: string[];
}

export interface LayerBand {
  name: string;
  description?: string;
  badge?: string;
  tone?: Tone;
  items?: string[];
}

export interface LayersBlock {
  kind: "layers";
  title?: string;
  layers: LayerBand[];
}

export interface CompareColumn {
  title: string;
  subtitle?: string;
  badge?: string;
  tone?: Tone;
  recommended?: boolean;
  items: string[];
}

export interface CompareBlock {
  kind: "compare";
  title?: string;
  columns: CompareColumn[];
}

export interface TableColumn {
  label: string;
  align?: "left" | "center" | "right";
  highlight?: boolean;
}

export interface TableCellObj {
  text: string;
  badge?: string;
  tone?: Tone;
  strong?: boolean;
  mono?: boolean;
}

export type TableCell = string | number | TableCellObj;

export interface TableRowObj {
  cells: TableCell[];
  highlight?: boolean;
  tone?: Tone;
}

export type TableRow = TableCell[] | TableRowObj;

export interface TableBlock {
  kind: "table";
  title?: string;
  caption?: string;
  markdown?: string;
  columns?: (string | TableColumn)[];
  rows?: TableRow[];
  highlightCol?: number | string;
  highlightRows?: number[];
  rowTones?: Record<string, Tone>;
  compact?: boolean;
}

export interface MetricSegment {
  value: number;
  label?: string;
  tone?: Tone;
}

export interface MetricItem {
  label: string;
  value?: number;
  display?: string;
  max?: number;
  highlight?: boolean;
  tone?: Tone;
  segments?: MetricSegment[];
}

export interface MetricGroup {
  title: string;
  hint?: string;
  max?: number;
  items: MetricItem[];
}

export interface MetricsBlock {
  kind: "metrics";
  title?: string;
  hint?: string;
  max?: number;
  items?: MetricItem[];
  groups?: MetricGroup[];
}

export interface CalloutBlock {
  kind: "callout";
  title: string;
  body: string;
  tone?: Tone;
  badge?: string;
}

export interface CopyboxBlock {
  kind: "copybox";
  title?: string;
  label?: string;
  language?: string;
  prose?: boolean;
  content: string;
}

export interface DecisionOption {
  label: string;
  detail?: string;
  recommended?: boolean;
}

export interface DecisionBlock {
  kind: "decision";
  title?: string;
  question: string;
  deliverables?: string[];
  options?: (string | DecisionOption)[];
  badge?: string;
}

export interface StepItem {
  title: string;
  detail?: string;
  badge?: string;
  tone?: Tone;
}

export interface StepsBlock {
  kind: "steps";
  title?: string;
  layout?: "horizontal" | "vertical";
  items: StepItem[];
}

export interface WireframeZone {
  label: string;
  note?: string;
  span?: 1 | 2 | 3 | 4;
  rowSpan?: 1 | 2 | 3;
  height?: "sm" | "md" | "lg";
  tone?: Tone;
  badge?: string;
  undecided?: boolean;
  items?: string[];
}

export interface WireframeBlock {
  kind: "wireframe";
  title?: string;
  frame?: string | boolean;
  actions?: string[];
  columns?: 2 | 3 | 4;
  layout?: "equal" | "sidebar" | "sidebar-wide";
  zones: WireframeZone[];
}

export type AnnotateTone = "danger" | "accent" | "good" | "warn";
export type AnnotateUnit = "percent" | "px";

export interface AnnotateMark {
  type: "box" | "ring" | "arrow" | "pin";
  x?: number;
  y?: number;
  w?: number;
  h?: number;
  from?: [number, number];
  to?: [number, number];
  tag?: string;
  label?: string;
  note?: string;
  tone?: AnnotateTone;
  dashed?: boolean;
}

export interface AnnotateBlock {
  kind: "annotate";
  title?: string;
  caption?: string;
  src: string;
  alt?: string;
  unit?: AnnotateUnit;
  imageWidth?: number;
  imageHeight?: number;
  grid?: boolean;
  marks?: AnnotateMark[];
}

export type Block =
  | KpisBlock
  | DiagramBlock
  | GridBlock
  | LayersBlock
  | CompareBlock
  | TableBlock
  | MetricsBlock
  | CalloutBlock
  | CopyboxBlock
  | DecisionBlock
  | StepsBlock
  | WireframeBlock
  | AnnotateBlock;

export type BlockKind = Block["kind"];

export interface ArtifactSpec {
  eyebrow?: string;
  title: string;
  subtitle?: string;
  lang?: string;
  theme?: ThemeMode;
  blocks: Block[];
  caveat?: string;
}

export interface ValidationIssue {
  path: string;
  message: string;
  hint?: string;
}

export class SpecValidationError extends Error {
  readonly issues: ValidationIssue[];
  constructor(issues: ValidationIssue[]) {
    super(
      `Invalid tk2 spec:\n${issues
        .map((i) => `- ${i.path}: ${i.message}${i.hint ? ` (${i.hint})` : ""}`)
        .join("\n")}`,
    );
    this.name = "SpecValidationError";
    this.issues = issues;
  }
}

export const BLOCK_KINDS: readonly BlockKind[] = [
  "kpis",
  "diagram",
  "grid",
  "layers",
  "compare",
  "table",
  "metrics",
  "callout",
  "copybox",
  "decision",
  "steps",
  "wireframe",
  "annotate",
] as const;

const VALID_TONES = new Set<Tone>(["neutral", "accent", "good", "warn", "muted"]);
const VALID_ANNOTATE_TONES = new Set<AnnotateTone>(["danger", "accent", "good", "warn"]);
const VALID_ANNOTATE_TYPES = new Set<AnnotateMark["type"]>(["box", "ring", "arrow", "pin"]);
const VALID_ANNOTATE_UNITS = new Set<AnnotateUnit>(["percent", "px"]);
const VALID_THEMES = new Set<ThemeMode>(["auto", "light", "dark"]);
const VALID_KINDS = new Set<BlockKind>(BLOCK_KINDS);

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

function asNonEmptyString(v: unknown): string | null {
  return typeof v === "string" && v.trim().length > 0 ? v : null;
}

function checkTone(v: unknown, path: string, issues: ValidationIssue[]): void {
  if (v !== undefined && (typeof v !== "string" || !VALID_TONES.has(v as Tone))) {
    issues.push({
      path,
      message: `invalid tone "${String(v)}"`,
      hint: "use one of: neutral, accent, good, warn, muted",
    });
  }
}

function checkStringArray(v: unknown, path: string, issues: ValidationIssue[]): void {
  if (v === undefined) return;
  if (!Array.isArray(v) || v.some((x) => typeof x !== "string")) {
    issues.push({ path, message: "expected an array of strings" });
  }
}

export function parseSpecString(raw: string): unknown {
  const trimmed = raw.trim();
  if (!trimmed) {
    throw new SpecValidationError([
      {
        path: "$",
        message: "input is empty",
        hint: "provide a YAML or JSON object with title and blocks",
      },
    ]);
  }
  try {
    if (trimmed.startsWith("{")) {
      return JSON.parse(trimmed);
    }
    return parseYaml(raw);
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    throw new SpecValidationError([
      {
        path: "$",
        message: `failed to parse YAML/JSON: ${msg}`,
        hint: "check indentation and quote colons in strings",
      },
    ]);
  }
}

export function validateSpec(input: unknown): ArtifactSpec {
  const issues: ValidationIssue[] = [];

  if (!isRecord(input)) {
    throw new SpecValidationError([
      { path: "$", message: "root document must be a YAML/JSON object" },
    ]);
  }

  if (!asNonEmptyString(input.title)) {
    issues.push({
      path: "title",
      message: "required non-empty string",
      hint: "state the question this artifact answers",
    });
  }

  if (
    input.theme !== undefined &&
    (typeof input.theme !== "string" || !VALID_THEMES.has(input.theme as ThemeMode))
  ) {
    issues.push({
      path: "theme",
      message: `invalid theme "${String(input.theme)}"`,
      hint: "use auto, light, or dark",
    });
  }

  if (!Array.isArray(input.blocks) || input.blocks.length === 0) {
    issues.push({
      path: "blocks",
      message: "required non-empty array of visual blocks",
      hint: `valid kinds: ${BLOCK_KINDS.join(", ")}`,
    });
  } else {
    input.blocks.forEach((rawBlock, idx) => {
      const p = `blocks[${idx}]`;
      if (!isRecord(rawBlock)) {
        issues.push({ path: p, message: "block must be an object with a 'kind' field" });
        return;
      }
      const kind = rawBlock.kind;
      if (typeof kind !== "string" || !VALID_KINDS.has(kind as BlockKind)) {
        issues.push({
          path: `${p}.kind`,
          message: `unknown block kind "${String(kind)}"`,
          hint: `use one of: ${BLOCK_KINDS.join(", ")}`,
        });
        return;
      }

      switch (kind as BlockKind) {
        case "kpis": {
          if (!Array.isArray(rawBlock.items) || rawBlock.items.length === 0) {
            issues.push({
              path: `${p}.items`,
              message: "required non-empty array",
              hint: "each item needs { label, value }",
            });
          } else {
            rawBlock.items.forEach((item, i) => {
              if (!isRecord(item) || !asNonEmptyString(item.label) || item.value === undefined) {
                issues.push({ path: `${p}.items[${i}]`, message: "requires label and value" });
              } else {
                checkTone(item.tone, `${p}.items[${i}].tone`, issues);
              }
            });
          }
          break;
        }
        case "diagram": {
          if (!asNonEmptyString(rawBlock.source)) {
            issues.push({
              path: `${p}.source`,
              message: "required non-empty Mermaid/Pele diagram source",
              hint: "e.g. flowchart LR, sequenceDiagram, stateDiagram-v2, erDiagram",
            });
          }
          checkStringArray(rawBlock.highlight, `${p}.highlight`, issues);
          checkStringArray(rawBlock.good, `${p}.good`, issues);
          checkStringArray(rawBlock.warn, `${p}.warn`, issues);
          checkStringArray(rawBlock.dashed, `${p}.dashed`, issues);
          break;
        }
        case "grid": {
          if (!Array.isArray(rawBlock.items) || rawBlock.items.length === 0) {
            issues.push({ path: `${p}.items`, message: "required non-empty array of cards" });
          } else {
            rawBlock.items.forEach((item, i) => {
              if (!isRecord(item) || !asNonEmptyString(item.title)) {
                issues.push({ path: `${p}.items[${i}]`, message: "requires title" });
              } else {
                checkTone(item.tone, `${p}.items[${i}].tone`, issues);
              }
            });
          }
          checkStringArray(rawBlock.unchanged, `${p}.unchanged`, issues);
          break;
        }
        case "layers": {
          if (!Array.isArray(rawBlock.layers) || rawBlock.layers.length === 0) {
            issues.push({
              path: `${p}.layers`,
              message: "required non-empty array of { name, items? }",
            });
          } else {
            rawBlock.layers.forEach((layer, i) => {
              if (!isRecord(layer) || !asNonEmptyString(layer.name)) {
                issues.push({ path: `${p}.layers[${i}]`, message: "requires name" });
              } else {
                checkTone(layer.tone, `${p}.layers[${i}].tone`, issues);
              }
            });
          }
          break;
        }
        case "compare": {
          if (!Array.isArray(rawBlock.columns) || rawBlock.columns.length < 2) {
            issues.push({ path: `${p}.columns`, message: "requires at least 2 columns" });
          } else {
            rawBlock.columns.forEach((col, i) => {
              if (!isRecord(col) || !asNonEmptyString(col.title) || !Array.isArray(col.items)) {
                issues.push({
                  path: `${p}.columns[${i}]`,
                  message: "requires title and items array",
                });
              } else {
                checkTone(col.tone, `${p}.columns[${i}].tone`, issues);
              }
            });
          }
          break;
        }
        case "table": {
          const hasMd = asNonEmptyString(rawBlock.markdown) !== null;
          const hasStruct = Array.isArray(rawBlock.columns) && Array.isArray(rawBlock.rows);
          if (!hasMd && !hasStruct) {
            issues.push({
              path: p,
              message: "requires either 'markdown' table string or both 'columns' and 'rows'",
              hint: "markdown supports inline [ok:x], [warn:x], [accent:x], [muted:x] badges",
            });
          }
          break;
        }
        case "metrics": {
          const hasItems = Array.isArray(rawBlock.items) && rawBlock.items.length > 0;
          const hasGroups = Array.isArray(rawBlock.groups) && rawBlock.groups.length > 0;
          if (!hasItems && !hasGroups) {
            issues.push({ path: p, message: "requires non-empty 'items' or 'groups'" });
          }
          break;
        }
        case "callout": {
          if (!asNonEmptyString(rawBlock.title) || !asNonEmptyString(rawBlock.body)) {
            issues.push({ path: p, message: "requires non-empty title and body" });
          }
          checkTone(rawBlock.tone, `${p}.tone`, issues);
          break;
        }
        case "copybox": {
          if (!asNonEmptyString(rawBlock.content)) {
            issues.push({ path: `${p}.content`, message: "required non-empty string" });
          }
          break;
        }
        case "decision": {
          if (!asNonEmptyString(rawBlock.question)) {
            issues.push({ path: `${p}.question`, message: "required non-empty string" });
          }
          break;
        }
        case "steps": {
          if (!Array.isArray(rawBlock.items) || rawBlock.items.length === 0) {
            issues.push({ path: `${p}.items`, message: "required non-empty array of steps" });
          }
          break;
        }
        case "wireframe": {
          if (!Array.isArray(rawBlock.zones) || rawBlock.zones.length === 0) {
            issues.push({
              path: `${p}.zones`,
              message: "required non-empty array of layout zones",
            });
          } else {
            rawBlock.zones.forEach((zone, i) => {
              if (!isRecord(zone) || !asNonEmptyString(zone.label)) {
                issues.push({ path: `${p}.zones[${i}]`, message: "requires label" });
              } else {
                checkTone(zone.tone, `${p}.zones[${i}].tone`, issues);
              }
            });
          }
          checkStringArray(rawBlock.actions, `${p}.actions`, issues);
          break;
        }
        case "annotate": {
          if (!asNonEmptyString(rawBlock.src)) {
            issues.push({
              path: `${p}.src`,
              message: "required non-empty image path, URL, or data URI",
              hint: "pass a local file path (inlined by CLI), https:// URL, or data:image/... URI",
            });
          }
          if (
            rawBlock.unit !== undefined &&
            (typeof rawBlock.unit !== "string" ||
              !VALID_ANNOTATE_UNITS.has(rawBlock.unit as AnnotateUnit))
          ) {
            issues.push({
              path: `${p}.unit`,
              message: `invalid unit "${String(rawBlock.unit)}"`,
              hint: "use percent (default, 0–100) or px",
            });
          }
          if (
            rawBlock.imageWidth !== undefined &&
            (typeof rawBlock.imageWidth !== "number" || rawBlock.imageWidth <= 0)
          ) {
            issues.push({
              path: `${p}.imageWidth`,
              message: "imageWidth must be a positive number",
            });
          }
          if (
            rawBlock.imageHeight !== undefined &&
            (typeof rawBlock.imageHeight !== "number" || rawBlock.imageHeight <= 0)
          ) {
            issues.push({
              path: `${p}.imageHeight`,
              message: "imageHeight must be a positive number",
            });
          }
          const isGridOnly = rawBlock.grid === true;
          const marksVal = rawBlock.marks;
          if (!isGridOnly && (!Array.isArray(marksVal) || marksVal.length === 0)) {
            issues.push({
              path: `${p}.marks`,
              message: "required non-empty array of screenshot markers (or set grid: true)",
              hint: "each mark needs type (box|ring|arrow|pin) and coordinates in % or px",
            });
          } else if (marksVal !== undefined && !Array.isArray(marksVal)) {
            issues.push({
              path: `${p}.marks`,
              message: "expected an array of markers",
            });
          } else if (Array.isArray(marksVal)) {
            marksVal.forEach((mark, i) => {
              const mp = `${p}.marks[${i}]`;
              if (!isRecord(mark)) {
                issues.push({ path: mp, message: "mark must be an object" });
                return;
              }
              const mType = mark.type;
              if (
                typeof mType !== "string" ||
                !VALID_ANNOTATE_TYPES.has(mType as AnnotateMark["type"])
              ) {
                issues.push({
                  path: `${mp}.type`,
                  message: `invalid mark type "${String(mType)}"`,
                  hint: "use one of: box, ring, arrow, pin",
                });
                return;
              }
              if (
                mark.tone !== undefined &&
                (typeof mark.tone !== "string" ||
                  !VALID_ANNOTATE_TONES.has(mark.tone as AnnotateTone))
              ) {
                issues.push({
                  path: `${mp}.tone`,
                  message: `invalid annotate tone "${String(mark.tone)}"`,
                  hint: "use one of: danger, accent, good, warn",
                });
              }
              if (mType === "arrow") {
                const validPair = (v: unknown) =>
                  Array.isArray(v) &&
                  v.length === 2 &&
                  typeof v[0] === "number" &&
                  typeof v[1] === "number";
                if (!validPair(mark.from) || !validPair(mark.to)) {
                  issues.push({
                    path: mp,
                    message: "arrow mark requires numeric [x, y] pairs for 'from' and 'to'",
                    hint: "coordinates are percentages 0–100 (or pixels when unit: px)",
                  });
                }
              } else if (mType === "pin") {
                if (typeof mark.x !== "number" || typeof mark.y !== "number") {
                  issues.push({
                    path: mp,
                    message: "pin mark requires numeric 'x' and 'y'",
                  });
                }
              } else {
                if (
                  typeof mark.x !== "number" ||
                  typeof mark.y !== "number" ||
                  typeof mark.w !== "number" ||
                  typeof mark.h !== "number"
                ) {
                  issues.push({
                    path: mp,
                    message: `${mType} mark requires numeric 'x', 'y', 'w', and 'h'`,
                  });
                }
              }
            });
          }
          break;
        }
      }
    });
  }

  if (issues.length > 0) {
    throw new SpecValidationError(issues);
  }

  return input as unknown as ArtifactSpec;
}

export function parseAndValidateSpec(raw: string): ArtifactSpec {
  return validateSpec(parseSpecString(raw));
}

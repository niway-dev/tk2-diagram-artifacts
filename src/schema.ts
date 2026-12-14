export type Tone = "neutral" | "accent" | "good" | "warn" | "muted";
export type ThemeMode = "auto" | "light" | "dark";

export interface KpiItem {
  label: string;
  value: string;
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
  /** Standard Markdown table string (supports inline badges like [ok:En prod], [warn:Riesgo], [accent:Nuevo], [muted:Fase 2]) */
  markdown?: string;
  columns?: (string | TableColumn)[];
  rows?: TableRow[];
  /** 1-based column index or column header label to highlight */
  highlightCol?: number | string;
  /** 1-based row indices to highlight */
  highlightRows?: number[];
  /** Map of 1-based row index -> semantic tone */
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
  style?: "solid" | "ruler";
  items: MetricItem[];
}

export interface MetricsBlock {
  kind: "metrics";
  title?: string;
  hint?: string;
  max?: number;
  style?: "solid" | "ruler";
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
  span?: 1 | 2 | 3;
  undecided?: boolean;
  items?: string[];
}

export interface WireframeBlock {
  kind: "wireframe";
  title?: string;
  columns?: 2 | 3;
  zones: WireframeZone[];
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
  | WireframeBlock;

export interface ArtifactSpec {
  eyebrow?: string;
  title: string;
  subtitle?: string;
  lang?: string;
  theme?: ThemeMode;
  blocks: Block[];
  caveat?: string;
}

export class SpecValidationError extends Error {
  readonly issues: string[];
  constructor(issues: string[]) {
    super(`Invalid tk2 spec:\n- ${issues.join("\n- ")}`);
    this.name = "SpecValidationError";
    this.issues = issues;
  }
}

const VALID_TONES = new Set<Tone>(["neutral", "accent", "good", "warn", "muted"]);
const VALID_THEMES = new Set<ThemeMode>(["auto", "light", "dark"]);
const VALID_KINDS = new Set<Block["kind"]>([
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
]);

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

function asNonEmptyString(v: unknown): string | null {
  return typeof v === "string" && v.trim().length > 0 ? v : null;
}

function checkTone(v: unknown, path: string, issues: string[]): void {
  if (v !== undefined && (typeof v !== "string" || !VALID_TONES.has(v as Tone))) {
    issues.push(`${path}: tone must be one of neutral | accent | good | warn | muted`);
  }
}

function checkStringArray(v: unknown, path: string, issues: string[]): void {
  if (v === undefined) return;
  if (!Array.isArray(v) || v.some((x) => typeof x !== "string")) {
    issues.push(`${path}: expected an array of strings`);
  }
}

export function parseSpecString(raw: string): unknown {
  const trimmed = raw.trim();
  if (!trimmed) {
    throw new SpecValidationError(["Input is empty"]);
  }
  try {
    if (trimmed.startsWith("{")) {
      return JSON.parse(trimmed);
    }
    return Bun.YAML.parse(raw);
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    throw new SpecValidationError([`Failed to parse YAML/JSON: ${msg}`]);
  }
}

export function validateSpec(input: unknown): ArtifactSpec {
  const issues: string[] = [];

  if (!isRecord(input)) {
    throw new SpecValidationError(["Root document must be a YAML/JSON object"]);
  }

  if (!asNonEmptyString(input.title)) {
    issues.push("title: required non-empty string (state the question the artifact answers)");
  }

  if (input.theme !== undefined && (typeof input.theme !== "string" || !VALID_THEMES.has(input.theme as ThemeMode))) {
    issues.push("theme: must be auto | light | dark");
  }

  if (!Array.isArray(input.blocks) || input.blocks.length === 0) {
    issues.push("blocks: required non-empty array of visual blocks");
  } else {
    input.blocks.forEach((rawBlock, idx) => {
      const p = `blocks[${idx}]`;
      if (!isRecord(rawBlock)) {
        issues.push(`${p}: must be an object with a 'kind' field`);
        return;
      }
      const kind = rawBlock.kind;
      if (typeof kind !== "string" || !VALID_KINDS.has(kind as Block["kind"])) {
        issues.push(
          `${p}.kind: unknown kind "${String(kind)}". Valid kinds: ${[...VALID_KINDS].join(", ")}`
        );
        return;
      }

      switch (kind as Block["kind"]) {
        case "kpis": {
          if (!Array.isArray(rawBlock.items) || rawBlock.items.length === 0) {
            issues.push(`${p}.items: required non-empty array of { label, value }`);
          } else {
            rawBlock.items.forEach((item, i) => {
              if (!isRecord(item) || !asNonEmptyString(item.label) || item.value === undefined) {
                issues.push(`${p}.items[${i}]: requires label and value`);
              } else {
                checkTone(item.tone, `${p}.items[${i}].tone`, issues);
              }
            });
          }
          break;
        }
        case "diagram": {
          if (!asNonEmptyString(rawBlock.source)) {
            issues.push(`${p}.source: required non-empty Mermaid/Pele diagram string`);
          }
          checkStringArray(rawBlock.highlight, `${p}.highlight`, issues);
          checkStringArray(rawBlock.good, `${p}.good`, issues);
          checkStringArray(rawBlock.warn, `${p}.warn`, issues);
          checkStringArray(rawBlock.dashed, `${p}.dashed`, issues);
          break;
        }
        case "grid": {
          if (!Array.isArray(rawBlock.items) || rawBlock.items.length === 0) {
            issues.push(`${p}.items: required non-empty array of cards`);
          } else {
            rawBlock.items.forEach((item, i) => {
              if (!isRecord(item) || !asNonEmptyString(item.title)) {
                issues.push(`${p}.items[${i}]: requires title`);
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
            issues.push(`${p}.layers: required non-empty array of { name, items? }`);
          } else {
            rawBlock.layers.forEach((layer, i) => {
              if (!isRecord(layer) || !asNonEmptyString(layer.name)) {
                issues.push(`${p}.layers[${i}]: requires name`);
              } else {
                checkTone(layer.tone, `${p}.layers[${i}].tone`, issues);
              }
            });
          }
          break;
        }
        case "compare": {
          if (!Array.isArray(rawBlock.columns) || rawBlock.columns.length < 2) {
            issues.push(`${p}.columns: requires at least 2 columns`);
          } else {
            rawBlock.columns.forEach((col, i) => {
              if (!isRecord(col) || !asNonEmptyString(col.title) || !Array.isArray(col.items)) {
                issues.push(`${p}.columns[${i}]: requires title and items array`);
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
            issues.push(`${p}: requires either 'markdown' table string or both 'columns' and 'rows'`);
          }
          break;
        }
        case "metrics": {
          const hasItems = Array.isArray(rawBlock.items) && rawBlock.items.length > 0;
          const hasGroups = Array.isArray(rawBlock.groups) && rawBlock.groups.length > 0;
          if (!hasItems && !hasGroups) {
            issues.push(`${p}: requires non-empty 'items' or 'groups'`);
          }
          break;
        }
        case "callout": {
          if (!asNonEmptyString(rawBlock.title) || !asNonEmptyString(rawBlock.body)) {
            issues.push(`${p}: requires non-empty title and body`);
          }
          checkTone(rawBlock.tone, `${p}.tone`, issues);
          break;
        }
        case "copybox": {
          if (!asNonEmptyString(rawBlock.content)) {
            issues.push(`${p}.content: required non-empty string`);
          }
          break;
        }
        case "decision": {
          if (!asNonEmptyString(rawBlock.question)) {
            issues.push(`${p}.question: required non-empty string`);
          }
          break;
        }
        case "steps": {
          if (!Array.isArray(rawBlock.items) || rawBlock.items.length === 0) {
            issues.push(`${p}.items: required non-empty array of steps`);
          }
          break;
        }
        case "wireframe": {
          if (!Array.isArray(rawBlock.zones) || rawBlock.zones.length === 0) {
            issues.push(`${p}.zones: required non-empty array of layout zones`);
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

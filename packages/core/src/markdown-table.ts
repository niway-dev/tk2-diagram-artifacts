import type { TableBlock, TableCell, TableColumn, TableRow, Tone } from "./schema.ts";

export interface ParsedCell {
  text: string;
  badge?: string;
  tone?: Tone;
  strong?: boolean;
  mono?: boolean;
}

export interface ParsedRow {
  cells: ParsedCell[];
  highlight: boolean;
  tone?: Tone;
}

export interface ParsedTable {
  columns: { label: string; align: "left" | "center" | "right"; highlight: boolean }[];
  rows: ParsedRow[];
}

const BADGE_RE = /\[(ok|good|warn|accent|muted|neutral):([^\]]+)\]/gi;

function normalizeTone(raw: string): Tone {
  const t = raw.toLowerCase();
  if (t === "ok" || t === "good") return "good";
  if (t === "warn") return "warn";
  if (t === "accent") return "accent";
  if (t === "muted") return "muted";
  return "neutral";
}

function splitMarkdownRow(line: string): string[] {
  let trimmed = line.trim();
  if (trimmed.startsWith("|")) trimmed = trimmed.slice(1);
  if (trimmed.endsWith("|")) trimmed = trimmed.slice(0, -1);
  const cells: string[] = [];
  let cur = "";
  let escaped = false;
  for (let i = 0; i < trimmed.length; i++) {
    const ch = trimmed[i]!;
    if (escaped) {
      cur += ch;
      escaped = false;
      continue;
    }
    if (ch === "\\") {
      escaped = true;
      continue;
    }
    if (ch === "|") {
      cells.push(cur.trim());
      cur = "";
      continue;
    }
    cur += ch;
  }
  cells.push(cur.trim());
  return cells;
}

function parseAlignment(cell: string): "left" | "center" | "right" {
  const c = cell.trim();
  const left = c.startsWith(":");
  const right = c.endsWith(":");
  if (left && right) return "center";
  if (right) return "right";
  return "left";
}

function isSeparatorLine(line: string): boolean {
  const cells = splitMarkdownRow(line);
  return cells.length > 0 && cells.every((c) => /^:?-{2,}:?$/.test(c.trim()));
}

export function parseInlineCellText(raw: string): ParsedCell {
  let text = raw.trim();
  let badge: string | undefined;
  let tone: Tone | undefined;
  let strong = false;
  let mono = false;

  const badgeMatch = BADGE_RE.exec(text);
  BADGE_RE.lastIndex = 0;
  if (badgeMatch) {
    tone = normalizeTone(badgeMatch[1]!);
    badge = badgeMatch[2]!.trim();
    text = text.replace(BADGE_RE, "").trim();
  }

  if (
    text.startsWith("**") &&
    text.endsWith("**") &&
    text.length > 4 &&
    !text.slice(2, -2).includes("**")
  ) {
    strong = true;
    text = text.slice(2, -2).trim();
  } else if (
    text.startsWith("`") &&
    text.endsWith("`") &&
    text.length > 2 &&
    !text.slice(1, -1).includes("`")
  ) {
    mono = true;
    text = text.slice(1, -1);
  }

  return { text, badge, tone, strong, mono };
}

/**
 * Safely renders inline `code` and **bold** spans inside already-plain text (HTML-escaped).
 */
export function renderSafeInlineMarkdown(raw: string, escapeHtml: (s: string) => string): string {
  const pattern = /(`[^`]+`|\*\*[^*]+\*\*)/g;
  let result = "";
  let last = 0;
  for (const match of raw.matchAll(pattern)) {
    const idx = match.index ?? 0;
    if (idx > last) {
      result += escapeHtml(raw.slice(last, idx));
    }
    const token = match[0]!;
    if (token.startsWith("`") && token.endsWith("`")) {
      result += `<code class="tk-code">${escapeHtml(token.slice(1, -1))}</code>`;
    } else if (token.startsWith("**") && token.endsWith("**")) {
      result += `<strong>${escapeHtml(token.slice(2, -2))}</strong>`;
    }
    last = idx + token.length;
  }
  if (last < raw.length) {
    result += escapeHtml(raw.slice(last));
  }
  return result;
}

function normalizeCell(cell: TableCell): ParsedCell {
  if (typeof cell === "number") {
    return { text: String(cell), mono: true };
  }
  if (typeof cell === "string") {
    return parseInlineCellText(cell);
  }
  return {
    text: cell.text,
    badge: cell.badge,
    tone: cell.tone,
    strong: cell.strong,
    mono: cell.mono,
  };
}

export function resolveTable(block: TableBlock): ParsedTable {
  let columns: { label: string; align: "left" | "center" | "right"; highlight: boolean }[] = [];
  let rows: ParsedRow[] = [];

  if (block.markdown) {
    const lines = block.markdown
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter((l) => l.length > 0);

    if (lines.length < 2) {
      throw new Error("Markdown table requires at least a header row and separator row");
    }

    const headerCells = splitMarkdownRow(lines[0]!);
    const hasSep = isSeparatorLine(lines[1]!);
    const alignments = hasSep
      ? splitMarkdownRow(lines[1]!).map(parseAlignment)
      : headerCells.map(() => "left" as const);

    columns = headerCells.map((label, idx) => ({
      label: label.replace(/^\*\*(.*)\*\*$/, "$1").trim(),
      align: alignments[idx] ?? "left",
      highlight: false,
    }));

    const dataLines = lines.slice(hasSep ? 2 : 1);
    rows = dataLines.map((line, rIdx) => {
      const rawCells = splitMarkdownRow(line);
      const padded = columns.map((_, cIdx) => parseInlineCellText(rawCells[cIdx] ?? ""));
      const rowNum = rIdx + 1;
      const tone = block.rowTones?.[String(rowNum)];
      const highlight = block.highlightRows?.includes(rowNum) ?? false;
      return { cells: padded, highlight, tone };
    });
  } else {
    columns = (block.columns ?? []).map((col: string | TableColumn) =>
      typeof col === "string"
        ? { label: col, align: "left" as const, highlight: false }
        : { label: col.label, align: col.align ?? "left", highlight: col.highlight ?? false },
    );

    rows = (block.rows ?? []).map((row: TableRow, rIdx) => {
      const rowNum = rIdx + 1;
      if (Array.isArray(row)) {
        return {
          cells: row.map(normalizeCell),
          highlight: block.highlightRows?.includes(rowNum) ?? false,
          tone: block.rowTones?.[String(rowNum)],
        };
      }
      return {
        cells: row.cells.map(normalizeCell),
        highlight: row.highlight ?? block.highlightRows?.includes(rowNum) ?? false,
        tone: row.tone ?? block.rowTones?.[String(rowNum)],
      };
    });
  }

  const highlightCol = block.highlightCol;
  if (highlightCol !== undefined) {
    columns = columns.map((col, idx) => {
      const match =
        typeof highlightCol === "number"
          ? idx + 1 === highlightCol
          : col.label.toLowerCase() === highlightCol.toLowerCase();
      return match ? { ...col, highlight: true } : col;
    });
  }

  return { columns, rows };
}

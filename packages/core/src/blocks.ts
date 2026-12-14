import type { UiStrings } from "./i18n.ts";
import { renderSafeInlineMarkdown, resolveTable } from "./markdown-table.ts";
import { renderPeleDiagram } from "./pele.ts";
import type {
  AnnotateBlock,
  AnnotateTone,
  Block,
  CalloutBlock,
  CompareBlock,
  CopyboxBlock,
  DecisionBlock,
  DiagramBlock,
  GridBlock,
  KpisBlock,
  LayersBlock,
  MetricGroup,
  MetricItem,
  MetricsBlock,
  StepsBlock,
  TableBlock,
  Tone,
  WireframeBlock,
} from "./schema.ts";

export function esc(str: string): string {
  return str
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function badgeHtml(text: string | undefined, tone: Tone = "neutral"): string {
  if (!text) return "";
  return `<span class="tk-badge" data-tone="${tone}">${esc(text)}</span>`;
}

function sectionHead(title?: string, hint?: string): string {
  if (!title && !hint) return "";
  return `<div class="tk-sec-head">${title ? `<h3 class="tk-sec-title">${esc(title)}</h3>` : "<span></span>"}${hint ? `<span class="tk-sec-hint">${esc(hint)}</span>` : ""}</div>`;
}

function renderKpis(block: KpisBlock): string {
  const cards = block.items
    .map((item) => {
      const toneAttr = item.tone ? ` data-tone="${item.tone}"` : "";
      return `<div class="tk-kpi"${toneAttr}>
  <div class="tk-kpi-top">
    <span class="tk-kpi-label">${esc(item.label)}</span>
    ${badgeHtml(item.badge, item.tone ?? "neutral")}
  </div>
  <div class="tk-kpi-value">${esc(String(item.value))}</div>
  ${item.note ? `<div class="tk-kpi-note">${esc(item.note)}</div>` : ""}
</div>`;
    })
    .join("\n");

  return `<section class="tk-block tk-block-kpis">
${sectionHead(block.title)}
<div class="tk-kpis">${cards}</div>
</section>`;
}

function renderDiagram(
  block: DiagramBlock,
  diagramIndex: number,
  scopePrefix = "",
): { html: string; css: string } {
  const rendered = renderPeleDiagram(block, diagramIndex, scopePrefix);
  const html = `<section class="tk-block tk-card">
${sectionHead(block.title, rendered.type)}
<div class="tk-diagram-frame">
  <div class="tk-diagram-svg" data-diagram="${rendered.id}">${rendered.svg}</div>
  ${block.caption ? `<p class="tk-diagram-caption">${esc(block.caption)}</p>` : ""}
</div>
</section>`;
  return { html, css: rendered.css };
}

function renderGrid(block: GridBlock, ui: UiStrings): string {
  const cols = block.columns ?? (block.items.length === 2 ? 2 : block.items.length === 4 ? 2 : 3);
  const cards = block.items
    .map((item) => {
      const tone = item.tone ?? "neutral";
      const toneAttr = tone !== "neutral" ? ` data-tone="${tone}"` : "";
      const tags = item.tags?.length
        ? `<div class="tk-pills">${item.tags.map((t) => `<span class="tk-pill">${esc(t)}</span>`).join("")}</div>`
        : "";
      return `<div class="tk-grid-card"${toneAttr}>
  <div class="tk-grid-head">
    <div class="tk-grid-title">${esc(item.title)}</div>
    ${badgeHtml(item.badge, tone)}
  </div>
  ${item.body ? `<p class="tk-grid-body">${esc(item.body)}</p>` : ""}
  ${tags}
  ${item.meta ? `<div class="tk-grid-meta">${esc(item.meta)}</div>` : ""}
</div>`;
    })
    .join("\n");

  const unchanged = block.unchanged?.length
    ? `<div class="tk-unchanged"><span class="tk-unchanged-label">${esc(block.unchangedLabel ?? ui.unchanged)}</span>${block.unchanged.map((u) => `<span class="tk-pill">${esc(u)}</span>`).join("")}</div>`
    : "";

  return `<section class="tk-block">
${sectionHead(block.title)}
<div class="tk-grid cols-${cols}">${cards}</div>
${unchanged}
</section>`;
}

function renderLayers(block: LayersBlock): string {
  const bands = block.layers
    .map((layer) => {
      const tone = layer.tone ?? "neutral";
      const toneAttr = tone !== "neutral" ? ` data-tone="${tone}"` : "";
      const chips = layer.items?.length
        ? `<div class="tk-layer-items">${layer.items.map((it) => `<span class="tk-layer-chip">${esc(it)}</span>`).join("")}</div>`
        : "";
      return `<div class="tk-layer"${toneAttr}>
  <div class="tk-layer-meta">
    <div class="tk-layer-name">${esc(layer.name)} ${badgeHtml(layer.badge, tone)}</div>
    ${layer.description ? `<div class="tk-layer-desc">${esc(layer.description)}</div>` : ""}
  </div>
  ${chips}
</div>`;
    })
    .join("\n");

  return `<section class="tk-block">
${sectionHead(block.title)}
<div class="tk-layers">${bands}</div>
</section>`;
}

function renderCompare(block: CompareBlock): string {
  const cols = block.columns.length >= 3 ? 3 : 2;
  const htmlCols = block.columns
    .map((col) => {
      const isRec = col.recommended === true || col.tone === "accent";
      const badgeTone: Tone = col.tone ?? (isRec ? "accent" : "neutral");
      const items = col.items
        .map((raw) => {
          const trimmed = raw.trim();
          let markClass = "dot";
          let markChar = "·";
          let text = trimmed;
          if (trimmed.startsWith("+ ")) {
            markClass = "plus";
            markChar = "+";
            text = trimmed.slice(2);
          } else if (trimmed.startsWith("- ")) {
            markClass = "minus";
            markChar = "−";
            text = trimmed.slice(2);
          }
          return `<li><span class="tk-cmp-mark ${markClass}">${markChar}</span><span>${renderSafeInlineMarkdown(text, esc)}</span></li>`;
        })
        .join("\n");

      return `<div class="tk-cmp-col${isRec ? " is-rec" : ""}">
  <div class="tk-cmp-head">
    <div>
      <div class="tk-cmp-title">${esc(col.title)}</div>
      ${col.subtitle ? `<div class="tk-cmp-sub">${esc(col.subtitle)}</div>` : ""}
    </div>
    ${badgeHtml(col.badge, badgeTone)}
  </div>
  <ul class="tk-cmp-list">${items}</ul>
</div>`;
    })
    .join("\n");

  return `<section class="tk-block">
${sectionHead(block.title)}
<div class="tk-compare cols-${cols}">${htmlCols}</div>
</section>`;
}

function renderTable(block: TableBlock): string {
  const parsed = resolveTable(block);
  const thead = parsed.columns
    .map((col) => {
      const classes = [
        col.align !== "left" ? `align-${col.align}` : "",
        col.highlight ? "col-hi" : "",
      ]
        .filter(Boolean)
        .join(" ");
      return `<th${classes ? ` class="${classes}"` : ""}>${esc(col.label)}</th>`;
    })
    .join("");

  const tbody = parsed.rows
    .map((row) => {
      const trClasses = row.highlight ? ' class="row-hi"' : "";
      const trTone = row.tone ? ` data-tone="${row.tone}"` : "";
      const tds = row.cells
        .map((cell, idx) => {
          const col = parsed.columns[idx];
          const classes = [
            col && col.align !== "left" ? `align-${col.align}` : "",
            col?.highlight ? "col-hi" : "",
            cell.strong ? "is-strong" : "",
            cell.mono ? "is-mono" : "",
          ]
            .filter(Boolean)
            .join(" ");

          const formatted = cell.mono ? esc(cell.text) : renderSafeInlineMarkdown(cell.text, esc);
          const content = cell.badge
            ? `<span class="tk-cell-inline">${badgeHtml(cell.badge, cell.tone ?? "neutral")}${formatted ? `<span>${formatted}</span>` : ""}</span>`
            : formatted;

          return `<td${classes ? ` class="${classes}"` : ""}>${content}</td>`;
        })
        .join("");
      return `<tr${trClasses}${trTone}>${tds}</tr>`;
    })
    .join("\n");

  return `<section class="tk-block tk-card">
${sectionHead(block.title)}
<div class="tk-table-wrap">
  <table class="tk-table${block.compact ? " is-compact" : ""}">
    <thead><tr>${thead}</tr></thead>
    <tbody>${tbody}</tbody>
  </table>
</div>
${block.caption ? `<p class="tk-table-caption">${esc(block.caption)}</p>` : ""}
</section>`;
}

function itemTotalValue(item: MetricItem): number {
  if (item.segments && item.segments.length > 0) {
    return item.segments.reduce((acc, s) => acc + Math.max(0, s.value), 0);
  }
  return Math.max(0, item.value ?? 0);
}

function renderMetricGroup(group: MetricGroup): string {
  const computedMax =
    group.max ?? Math.max(...group.items.map((it) => it.max ?? itemTotalValue(it)), 1);
  const legendMap = new Map<string, Tone>();

  const rows = group.items
    .map((item) => {
      const rowMax = item.max ?? computedMax;
      const isHi = item.highlight === true;
      let trackHtml: string;

      if (item.segments && item.segments.length > 0) {
        const fills = item.segments
          .map((seg) => {
            const pct = Math.min(100, Math.max(0, (seg.value / rowMax) * 100));
            const tone = seg.tone ?? (isHi ? "accent" : "neutral");
            if (seg.label) legendMap.set(seg.label, tone);
            const toneAttr = tone !== "neutral" ? ` data-tone="${tone}"` : "";
            return `<span class="tk-bar-fill"${toneAttr} style="width:${pct.toFixed(1)}%"></span>`;
          })
          .join("");
        trackHtml = `<div class="tk-bar-track is-stacked">${fills}</div>`;
      } else {
        const val = item.value ?? 0;
        const pct = Math.min(100, Math.max(0, (val / rowMax) * 100));
        const tone = item.tone ?? (isHi ? "accent" : "neutral");
        const toneAttr = tone !== "neutral" ? ` data-tone="${tone}"` : "";
        trackHtml = `<div class="tk-bar-track"><span class="tk-bar-fill"${toneAttr} style="width:${pct.toFixed(1)}%"></span></div>`;
      }

      const display = item.display ?? String(itemTotalValue(item));
      return `<div class="tk-metric-row${isHi ? " is-hi" : ""}">
  <span class="tk-metric-label" title="${esc(item.label)}">${esc(item.label)}</span>
  ${trackHtml}
  <span class="tk-metric-val">${esc(display)}</span>
</div>`;
    })
    .join("\n");

  const legend =
    legendMap.size > 0
      ? `<div class="tk-metric-legend">${[...legendMap.entries()]
          .map(
            ([label, tone]) =>
              `<span class="tk-legend-item"><span class="tk-legend-swatch" data-tone="${tone}"></span>${esc(label)}</span>`,
          )
          .join("")}</div>`
      : "";

  return `<div class="tk-metric-group">
  ${sectionHead(group.title, group.hint)}
  <div class="tk-metric-rows">${rows}</div>
  ${legend}
</div>`;
}

function renderMetrics(block: MetricsBlock): string {
  const groups: MetricGroup[] = block.groups?.length
    ? block.groups.map((g) => ({
        ...g,
        max: g.max ?? block.max,
      }))
    : [
        {
          title: block.title ?? "",
          hint: block.hint,
          max: block.max,
          items: block.items ?? [],
        },
      ];

  const outerHeading =
    block.groups?.length && block.title ? sectionHead(block.title, block.hint) : "";

  return `<section class="tk-block tk-card">
${outerHeading}
<div class="tk-metrics-grid">
  ${groups.map(renderMetricGroup).join("\n")}
</div>
</section>`;
}

function renderCallout(block: CalloutBlock): string {
  const tone = block.tone ?? "accent";
  return `<section class="tk-block tk-callout" data-tone="${tone}">
  <div class="tk-callout-head">
    <div class="tk-callout-title">${esc(block.title)}</div>
    ${badgeHtml(block.badge, tone)}
  </div>
  <p class="tk-callout-body">${renderSafeInlineMarkdown(block.body, esc)}</p>
</section>`;
}

function renderCopybox(block: CopyboxBlock, index: number, ui: UiStrings): string {
  const id = `tk-copy-${index}`;
  const title = block.title ?? block.label ?? block.language ?? ui.draft;
  return `<section class="tk-block tk-copybox">
  <div class="tk-copybox-head">
    <span class="tk-copybox-title">${esc(title)}</span>
    <button type="button" class="tk-copy-btn" data-copy-target="${id}" data-copied-label="${esc(ui.copied)}">${esc(ui.copy)}</button>
  </div>
  <pre id="${id}" class="tk-copybox-body${block.prose ? " is-prose" : ""}">${esc(block.content)}</pre>
</section>`;
}

function renderDecision(block: DecisionBlock, ui: UiStrings): string {
  const optionsHtml = block.options?.length
    ? `<div class="tk-decision-options">${block.options
        .map((opt) => {
          if (typeof opt === "string") {
            return `<div class="tk-decision-opt"><div class="tk-decision-opt-label">${esc(opt)}</div></div>`;
          }
          return `<div class="tk-decision-opt${opt.recommended ? " is-rec" : ""}">
  <div class="tk-decision-opt-label">
    <span>${esc(opt.label)}</span>
    ${opt.recommended ? badgeHtml(ui.recommended, "accent") : ""}
  </div>
  ${opt.detail ? `<div class="tk-decision-opt-detail">${esc(opt.detail)}</div>` : ""}
</div>`;
        })
        .join("")}</div>`
    : "";

  const deliverablesHtml = block.deliverables?.length
    ? `<div class="tk-deliverables"><span>${esc(ui.deliverables)}</span>${block.deliverables
        .map((d) => `<span class="tk-pill">${esc(d)}</span>`)
        .join("")}</div>`
    : "";

  return `<section class="tk-block tk-decision">
  <div class="tk-decision-head">
    <span class="tk-sec-title">${esc(block.title ?? ui.decisionTitle)}</span>
    ${badgeHtml(block.badge ?? ui.action, "accent")}
  </div>
  <p class="tk-decision-q">${esc(block.question)}</p>
  ${optionsHtml}
  ${deliverablesHtml}
</section>`;
}

function renderSteps(block: StepsBlock): string {
  const layout = block.layout ?? (block.items.length <= 4 ? "horizontal" : "vertical");
  const items = block.items
    .map((step, idx) => {
      const tone = step.tone ?? "neutral";
      const toneAttr = tone !== "neutral" ? ` data-tone="${tone}"` : "";
      const num = String(idx + 1).padStart(2, "0");
      return `<div class="tk-step"${toneAttr}>
  <div class="tk-step-num"><span>${num}</span>${badgeHtml(step.badge, tone)}</div>
  <div class="tk-step-title">${esc(step.title)}</div>
  ${step.detail ? `<div class="tk-step-detail">${esc(step.detail)}</div>` : ""}
</div>`;
    })
    .join("\n");

  return `<section class="tk-block">
${sectionHead(block.title)}
<div class="tk-steps is-${layout}">${items}</div>
</section>`;
}

function renderWireframe(block: WireframeBlock, ui: UiStrings): string {
  const cols = block.columns ?? 2;
  const layoutClass = block.layout && block.layout !== "equal" ? ` layout-${block.layout}` : "";
  const zones = block.zones
    .map((z) => {
      const classes = [
        "tk-wf-zone",
        z.span && z.span > 1 ? `span-${z.span}` : "",
        z.rowSpan && z.rowSpan > 1 ? `row-${z.rowSpan}` : "",
        z.height ? `h-${z.height}` : "",
        z.undecided ? "is-undecided" : "",
      ]
        .filter(Boolean)
        .join(" ");
      const tone = z.tone && z.tone !== "neutral" ? z.tone : undefined;
      const toneAttr = tone ? ` data-tone="${tone}"` : "";
      const items = z.items?.length
        ? `<div class="tk-pills">${z.items.map((it) => `<span class="tk-pill">${esc(it)}</span>`).join("")}</div>`
        : "";
      const badge = z.undecided
        ? badgeHtml(z.badge ?? ui.notDecided, "muted")
        : badgeHtml(z.badge, tone ?? "accent");
      return `<div class="${classes}"${toneAttr}>
  <div class="tk-wf-label">
    <span>${esc(z.label)}</span>
    ${badge}
  </div>
  ${z.note ? `<div class="tk-wf-note">${esc(z.note)}</div>` : ""}
  ${items}
</div>`;
    })
    .join("\n");

  const gridHtml = `<div class="tk-wireframe cols-${cols}${layoutClass}">${zones}</div>`;
  const hasFrame = Boolean(block.frame) || Boolean(block.actions?.length);

  if (!hasFrame) {
    return `<section class="tk-block">
${sectionHead(block.title)}
${gridHtml}
</section>`;
  }

  const frameTitle = typeof block.frame === "string" ? block.frame : "";
  const actionsHtml = block.actions?.length
    ? `<div class="tk-wf-chrome-actions">${block.actions
        .map((a) => `<span class="tk-wf-action">${esc(a)}</span>`)
        .join("")}</div>`
    : "";

  return `<section class="tk-block">
${sectionHead(block.title)}
<div class="tk-wf-shell">
  <div class="tk-wf-chrome">
    <div class="tk-wf-chrome-left">
      <span class="tk-wf-dots" aria-hidden="true"><i></i><i></i><i></i></span>
      ${frameTitle ? `<span class="tk-wf-chrome-title">${esc(frameTitle)}</span>` : ""}
    </div>
    ${actionsHtml}
  </div>
  ${gridHtml}
</div>
</section>`;
}

function clampPct(n: number): number {
  if (!Number.isFinite(n)) return 0;
  return Math.min(100, Math.max(0, n));
}

function safeImageSrc(src: string): string {
  const trimmed = src.trim();
  if (/^(?:javascript|vbscript):/i.test(trimmed)) return "";
  return trimmed;
}

function toPct(value: number, usePx: boolean, dim: number | undefined): number {
  if (!Number.isFinite(value)) return 0;
  const pct = usePx && dim && dim > 0 ? (value / dim) * 100 : value;
  return Number(clampPct(pct).toFixed(2));
}

function renderAnnotateGrid(): string {
  const lines: string[] = [];
  const ticks: string[] = [];

  for (let p = 5; p < 100; p += 5) {
    const cls = p % 10 === 0 ? "tk-ann-grid-line" : "tk-ann-grid-sub";
    lines.push(
      `<line x1="${p}" y1="0" x2="${p}" y2="100" class="${cls}" vector-effect="non-scaling-stroke" />`,
      `<line x1="0" y1="${p}" x2="100" y2="${p}" class="${cls}" vector-effect="non-scaling-stroke" />`,
    );
  }

  for (let p = 10; p <= 90; p += 10) {
    ticks.push(
      `<span class="tk-ann-tick tk-ann-tick-x" style="left:${p}%">${p}</span>`,
      `<span class="tk-ann-tick tk-ann-tick-y" style="top:${p}%">${p}</span>`,
    );
  }

  return `<svg class="tk-ann-grid-svg" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">${lines.join("")}</svg><div class="tk-ann-grid-ticks" aria-hidden="true">${ticks.join("")}</div>`;
}

function renderAnnotate(block: AnnotateBlock): string {
  const safeSrc = safeImageSrc(block.src);
  const marks = block.marks ?? [];
  const usePx = block.unit === "px" && Boolean(block.imageWidth && block.imageHeight);
  const arrowLines: string[] = [];
  const overlayParts: string[] = [];
  const legendItems: string[] = [];

  marks.forEach((mark, idx) => {
    const num = idx + 1;
    const tone: AnnotateTone = mark.tone ?? "danger";
    const dashedClass = mark.dashed ? " is-dashed" : "";
    const tagHtml = mark.tag ? `<span class="tk-ann-tag">${esc(mark.tag)}</span>` : "";

    if (mark.type === "arrow" && mark.from && mark.to) {
      const x1 = toPct(mark.from[0], usePx, block.imageWidth);
      const y1 = toPct(mark.from[1], usePx, block.imageHeight);
      const x2 = toPct(mark.to[0], usePx, block.imageWidth);
      const y2 = toPct(mark.to[1], usePx, block.imageHeight);
      arrowLines.push(
        `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" class="tk-ann-line${dashedClass}" data-tone="${tone}" vector-effect="non-scaling-stroke" />`,
      );
      overlayParts.push(
        `<div class="tk-ann-tip" data-tone="${tone}" style="left:${x2}%;top:${y2}%"></div>`,
        `<div class="tk-ann-pin" data-tone="${tone}" style="left:${x1}%;top:${y1}%"><span class="tk-ann-badge">${num}</span>${tagHtml}</div>`,
      );
    } else if (mark.type === "pin") {
      const x = toPct(mark.x ?? 0, usePx, block.imageWidth);
      const y = toPct(mark.y ?? 0, usePx, block.imageHeight);
      overlayParts.push(
        `<div class="tk-ann-pin" data-tone="${tone}" style="left:${x}%;top:${y}%"><span class="tk-ann-badge">${num}</span>${tagHtml}</div>`,
      );
    } else {
      const x = toPct(mark.x ?? 0, usePx, block.imageWidth);
      const y = toPct(mark.y ?? 0, usePx, block.imageHeight);
      const w = toPct(mark.w ?? 10, usePx, block.imageWidth);
      const h = toPct(mark.h ?? 8, usePx, block.imageHeight);
      const shapeClass = mark.type === "ring" ? "tk-ann-ring" : "tk-ann-box";
      overlayParts.push(
        `<div class="${shapeClass}${dashedClass}" data-tone="${tone}" style="left:${x}%;top:${y}%;width:${w}%;height:${h}%"><span class="tk-ann-badge">${num}</span>${tagHtml}</div>`,
      );
    }

    if (mark.label || mark.note || mark.tag) {
      const heading = mark.label ?? mark.tag ?? `Marker ${num}`;
      legendItems.push(`<div class="tk-ann-item" data-tone="${tone}">
  <span class="tk-ann-num">${num}</span>
  <div class="tk-ann-copy">
    <strong class="tk-ann-label">${renderSafeInlineMarkdown(heading, esc)}</strong>
    ${mark.note ? `<span class="tk-ann-note">${renderSafeInlineMarkdown(mark.note, esc)}</span>` : ""}
  </div>
</div>`);
    }
  });

  const gridHtml = block.grid ? renderAnnotateGrid() : "";
  const arrowsSvg = arrowLines.length
    ? `<svg class="tk-ann-arrows" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">${arrowLines.join("")}</svg>`
    : "";

  const legendHtml = legendItems.length
    ? `<div class="tk-ann-legend">${legendItems.join("\n")}</div>`
    : "";

  const hintParts: string[] = [];
  if (block.imageWidth && block.imageHeight) {
    hintParts.push(`${block.imageWidth}×${block.imageHeight} px`);
  }
  if (block.grid) {
    hintParts.push("grid 0–100%");
  }
  if (marks.length > 0) {
    hintParts.push(`${marks.length} ${marks.length === 1 ? "marker" : "markers"}`);
  }

  return `<section class="tk-block tk-card tk-annotate">
${sectionHead(block.title, hintParts.join(" · "))}
<div class="tk-ann-stage">
  <img class="tk-ann-img" src="${esc(safeSrc)}" alt="${esc(block.alt ?? block.title ?? "Annotated screenshot")}" />
  ${gridHtml}
  ${arrowsSvg}
  <div class="tk-ann-overlay" aria-hidden="true">${overlayParts.join("")}</div>
</div>
${legendHtml}
${block.caption ? `<p class="tk-diagram-caption">${esc(block.caption)}</p>` : ""}
</section>`;
}

export interface RenderedBlocksResult {
  html: string;
  extraCss: string;
  hasCopybox: boolean;
  diagramCount: number;
}

export function renderBlocks(
  blocks: Block[],
  ui: UiStrings,
  scopePrefix = "",
): RenderedBlocksResult {
  const parts: string[] = [];
  const cssParts: string[] = [];
  let diagramCount = 0;
  let copyboxCount = 0;

  for (const block of blocks) {
    switch (block.kind) {
      case "kpis":
        parts.push(renderKpis(block));
        break;
      case "diagram": {
        const res = renderDiagram(block, diagramCount++, scopePrefix);
        parts.push(res.html);
        if (res.css) cssParts.push(res.css);
        break;
      }
      case "grid":
        parts.push(renderGrid(block, ui));
        break;
      case "layers":
        parts.push(renderLayers(block));
        break;
      case "compare":
        parts.push(renderCompare(block));
        break;
      case "table":
        parts.push(renderTable(block));
        break;
      case "metrics":
        parts.push(renderMetrics(block));
        break;
      case "callout":
        parts.push(renderCallout(block));
        break;
      case "copybox":
        parts.push(renderCopybox(block, copyboxCount++, ui));
        break;
      case "decision":
        parts.push(renderDecision(block, ui));
        break;
      case "steps":
        parts.push(renderSteps(block));
        break;
      case "wireframe":
        parts.push(renderWireframe(block, ui));
        break;
      case "annotate":
        parts.push(renderAnnotate(block));
        break;
    }
  }

  return {
    html: parts.join("\n"),
    extraCss: cssParts.join("\n"),
    hasCopybox: copyboxCount > 0,
    diagramCount,
  };
}

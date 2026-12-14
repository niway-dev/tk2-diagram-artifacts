import { render as peleRender, type RenderResult } from "pele";
import { CALMA } from "./calma.ts";
import type { DiagramBlock } from "./schema.ts";

export interface RenderedDiagram {
  id: string;
  svg: string;
  css: string;
  width: number;
  height: number;
  type: string;
}

function escapeCssAttr(value: string): string {
  return value.replace(/\\/g, "\\\\").replace(/"/g, '\\"');
}

function buildNodeHighlightCss(diagramId: string, block: DiagramBlock): string {
  const scope = `.tk-diagram-svg[data-diagram="${diagramId}"]`;
  const rules: string[] = [];

  const addGroup = (
    ids: string[] | undefined,
    fill: string,
    stroke: string,
    strokeWidth: string,
    extraShape = "",
    bold = false,
  ) => {
    if (!ids || ids.length === 0) return;
    const shapeSelectors = ids
      .map(
        (id) =>
          `${scope} .pele-node[data-id="${escapeCssAttr(id)}"] > :is(rect, polygon, circle, ellipse, path)`,
      )
      .join(",\n");
    rules.push(
      `${shapeSelectors} {\n  fill: ${fill} !important;\n  stroke: ${stroke} !important;\n  stroke-width: ${strokeWidth} !important;\n  ${extraShape}\n}`,
    );
    if (bold) {
      const labelSelectors = ids
        .map((id) => `${scope} .pele-node[data-id="${escapeCssAttr(id)}"] .pele-label`)
        .join(",\n");
      rules.push(
        `${labelSelectors} {\n  font-weight: 600;\n  font-size: 0.92em;\n  letter-spacing: -0.01em;\n  fill: var(--tk-fg);\n}`,
      );
    }
  };

  addGroup(block.highlight, "var(--tk-accent-soft)", "var(--tk-accent)", "1.75px", "", true);
  addGroup(block.good, "var(--tk-good-soft)", "var(--tk-good)", "1.5px", "", true);
  addGroup(block.warn, "var(--tk-warn-soft)", "var(--tk-warn)", "1.5px", "", true);
  addGroup(
    block.dashed,
    "var(--tk-surface-alt)",
    "var(--tk-line)",
    "1.25px",
    "stroke-dasharray: 4 4;",
    false,
  );

  return rules.join("\n");
}

const PELE_FONT_UI = 'Inter, system-ui, -apple-system, "Segoe UI", "Noto Sans", Roboto, sans-serif';
const PELE_FONT_MONO = 'ui-monospace, "SF Mono", "JetBrains Mono", Menlo, Consolas, monospace';

export function renderPeleDiagram(
  block: DiagramBlock,
  index: number,
  scopePrefix = "",
): RenderedDiagram {
  const id = `${scopePrefix}d${index + 1}`;
  const result: RenderResult = peleRender(block.source.trim(), {
    idPrefix: `tk2-${id}-`,
    fontSize: block.fontSize ?? 14,
    maxWidth: block.maxWidth ?? 660,
    autoDirection: block.autoDirection ?? true,
    directionBreakpoint: 540,
    padding: 12,
    fontFamily: PELE_FONT_UI,
    fontFamilyMono: PELE_FONT_MONO,
    monospace: ["members", "attributes", "files"],
  });

  return {
    id,
    svg: result.svg,
    css: buildNodeHighlightCss(id, block),
    width: result.width,
    height: result.height,
    type: result.type,
  };
}

export function renderStandaloneSvg(source: string, theme: "light" | "dark" = "light"): string {
  const p = theme === "dark" ? CALMA.dark : CALMA.light;
  const result = peleRender(source.trim(), {
    fontSize: 14,
    padding: 16,
    fontFamily: PELE_FONT_UI,
    fontFamilyMono: PELE_FONT_MONO,
  });

  const styleBlock = `<style>
svg.pele {
  --pele-bg: ${p.surface};
  --pele-fg: ${p.fg};
  --pele-muted: ${p.muted};
  --pele-line: ${p.line};
  --pele-surface: ${p.surface};
  --pele-surface-alt: ${p.surfaceAlt};
  --pele-border: ${p.border};
  --pele-accent: ${p.accent};
  --pele-radius: ${CALMA.radii.node};
  --pele-series-1: ${p.series[0]};
  --pele-series-2: ${p.series[1]};
  --pele-series-3: ${p.series[2]};
  --pele-series-4: ${p.series[3]};
  --pele-series-5: ${p.series[4]};
  --pele-series-6: ${p.series[5]};
  background: ${p.bg};
  border-radius: 10px;
}
</style>`;

  return result.svg.replace(/(<svg[^>]*>)/, `$1${styleBlock}`);
}

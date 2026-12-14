import type { ThemeMode } from "./schema.ts";

export interface Palette {
  bg: string;
  surface: string;
  surfaceAlt: string;
  border: string;
  line: string;
  fg: string;
  muted: string;
  accent: string;
  accentSoft: string;
  good: string;
  goodSoft: string;
  warn: string;
  warnSoft: string;
  danger: string;
  dangerSoft: string;
  shadow: string;
  series: [string, string, string, string, string, string];
}

export const CALMA = {
  id: "calma",
  name: "Calma",
  fonts: {
    display:
      'var(--font-sans, "Inter Display", "Inter", system-ui, -apple-system, "Segoe UI", "Noto Sans", Roboto, sans-serif)',
    ui: 'var(--font-sans, "Inter", system-ui, -apple-system, "Segoe UI", "Noto Sans", Roboto, sans-serif)',
    mono: 'var(--font-mono, ui-monospace, "SF Mono", "JetBrains Mono", "Cascadia Mono", "DejaVu Sans Mono", Menlo, Consolas, monospace)',
  },
  radii: {
    block: "10px",
    node: "8px",
    badge: "999px",
    bar: "4px",
  },
  light: {
    bg: "#F3F4F6",
    surface: "#FFFFFF",
    surfaceAlt: "#ECEEF2",
    border: "#E1E4EA",
    line: "#80889A",
    fg: "#14161B",
    muted: "#555D6B",
    accent: "#4B42DE",
    accentSoft: "#EDECFD",
    good: "#047857",
    goodSoft: "#E6F6F0",
    warn: "#A44E07",
    warnSoft: "#FDF2E4",
    danger: "#DC2626",
    dangerSoft: "rgba(220, 38, 38, 0.13)",
    shadow: "0 1px 2px rgba(15, 18, 25, 0.06), 0 4px 12px rgba(15, 18, 25, 0.03)",
    series: ["#4B42DE", "#047857", "#A44E07", "#0284C7", "#7C3AED", "#64748B"],
  } satisfies Palette,
  dark: {
    bg: "#0F1115",
    surface: "#181B21",
    surfaceAlt: "#21252D",
    border: "#2A2F38",
    line: "#727A89",
    fg: "#E8EAEE",
    muted: "#9CA4B2",
    accent: "#A29DFF",
    accentSoft: "#27254A",
    good: "#4FD6A2",
    goodSoft: "#142D26",
    warn: "#F4B35A",
    warnSoft: "#322515",
    danger: "#EF4444",
    dangerSoft: "rgba(239, 68, 68, 0.17)",
    shadow: "0 1px 2px rgba(0, 0, 0, 0.32), 0 6px 16px rgba(0, 0, 0, 0.18)",
    series: ["#A29DFF", "#4FD6A2", "#F4B35A", "#60A5FA", "#C084FC", "#94A3B8"],
  } satisfies Palette,
};

function paletteVars(p: Palette): string {
  return [
    `--tk-bg: ${p.bg};`,
    `--tk-surface: ${p.surface};`,
    `--tk-surface-alt: ${p.surfaceAlt};`,
    `--tk-border: ${p.border};`,
    `--tk-line: ${p.line};`,
    `--tk-fg: ${p.fg};`,
    `--tk-muted: ${p.muted};`,
    `--tk-accent: ${p.accent};`,
    `--tk-accent-soft: ${p.accentSoft};`,
    `--tk-good: ${p.good};`,
    `--tk-good-soft: ${p.goodSoft};`,
    `--tk-warn: ${p.warn};`,
    `--tk-warn-soft: ${p.warnSoft};`,
    `--tk-danger: ${p.danger};`,
    `--tk-danger-soft: ${p.dangerSoft};`,
    `--tk-shadow: ${p.shadow};`,
    `--tk-series-1: ${p.series[0]};`,
    `--tk-series-2: ${p.series[1]};`,
    `--tk-series-3: ${p.series[2]};`,
    `--tk-series-4: ${p.series[3]};`,
    `--tk-series-5: ${p.series[4]};`,
    `--tk-series-6: ${p.series[5]};`,
    `--pele-bg: ${p.surface};`,
    `--pele-fg: ${p.fg};`,
    `--pele-muted: ${p.muted};`,
    `--pele-line: ${p.line};`,
    `--pele-surface: ${p.surface};`,
    `--pele-surface-alt: ${p.surfaceAlt};`,
    `--pele-border: ${p.border};`,
    `--pele-accent: ${p.accent};`,
    `--pele-series-1: ${p.series[0]};`,
    `--pele-series-2: ${p.series[1]};`,
    `--pele-series-3: ${p.series[2]};`,
    `--pele-series-4: ${p.series[3]};`,
    `--pele-series-5: ${p.series[4]};`,
    `--pele-series-6: ${p.series[5]};`,
  ].join("\n  ");
}

export function buildStylesheet(options: {
  theme: ThemeMode;
  standalone: boolean;
  extraCss?: string;
}): string {
  const { theme, standalone, extraCss = "" } = options;

  const themeRules =
    theme === "dark"
      ? `:root {\n  color-scheme: dark;\n  ${paletteVars(CALMA.dark)}\n}`
      : theme === "light"
        ? `:root {\n  color-scheme: light;\n  ${paletteVars(CALMA.light)}\n}`
        : `:root {
  color-scheme: light dark;
  ${paletteVars(CALMA.light)}
}
@media (prefers-color-scheme: dark) {
  :root:not([data-theme="light"]) {
    ${paletteVars(CALMA.dark)}
  }
}
:root[data-theme="dark"] {
  color-scheme: dark;
  ${paletteVars(CALMA.dark)}
}
:root[data-theme="light"] {
  color-scheme: light;
  ${paletteVars(CALMA.light)}
}`;

  const standaloneCss = standalone
    ? `
body {
  background: var(--tk-bg);
  padding: 28px 20px 44px;
}
.tk-root {
  max-width: 760px;
  margin: 0 auto;
}
.tk-topbar {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 14px;
}
.tk-theme-btn {
  font-family: var(--tk-font-ui);
  font-size: 12px;
  font-weight: 500;
  color: var(--tk-muted);
  background: var(--tk-surface);
  border: 1px solid var(--tk-border);
  border-radius: 999px;
  padding: 4px 11px;
  cursor: pointer;
}
.tk-theme-btn:hover { color: var(--tk-fg); }
`
    : "";

  return `
${themeRules}
:root {
  --tk-font-display: ${CALMA.fonts.display};
  --tk-font-ui: ${CALMA.fonts.ui};
  --tk-font-mono: ${CALMA.fonts.mono};
  --tk-r-block: ${CALMA.radii.block};
  --tk-r-node: ${CALMA.radii.node};
  --tk-r-badge: ${CALMA.radii.badge};
  --tk-r-bar: ${CALMA.radii.bar};
  --pele-font: ${CALMA.fonts.ui};
  --pele-font-mono: ${CALMA.fonts.mono};
  --pele-radius: ${CALMA.radii.node};
}

*, *::before, *::after { box-sizing: border-box; margin: 0; padding: 0; }

body {
  font-family: var(--tk-font-ui);
  font-size: 14px;
  line-height: 1.5;
  color: var(--tk-fg);
  -webkit-font-smoothing: antialiased;
}

.tk-root {
  display: flex;
  flex-direction: column;
  gap: 16px;
  width: 100%;
}

/* Header */
.tk-header {
  display: flex;
  flex-direction: column;
  gap: 5px;
}
.tk-eyebrow {
  font-family: var(--tk-font-mono);
  font-size: 11px;
  font-weight: 500;
  letter-spacing: 0.03em;
  color: var(--tk-muted);
}
.tk-title {
  font-family: var(--tk-font-display);
  font-size: 21px;
  font-weight: 650;
  line-height: 1.25;
  letter-spacing: -0.02em;
  color: var(--tk-fg);
}
.tk-subtitle {
  font-size: 14px;
  line-height: 1.48;
  color: var(--tk-muted);
}

/* Shared section heading */
.tk-sec-head {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 10px;
  margin-bottom: 10px;
}
.tk-sec-title {
  font-size: 13px;
  font-weight: 600;
  letter-spacing: -0.005em;
  color: var(--tk-fg);
}
.tk-sec-hint {
  font-family: var(--tk-font-mono);
  font-size: 11px;
  color: var(--tk-muted);
}

/* Card surface */
.tk-card {
  background: var(--tk-surface);
  border: 1px solid var(--tk-border);
  border-radius: var(--tk-r-block);
  box-shadow: var(--tk-shadow);
  padding: 16px;
}

/* Inline code */
.tk-code {
  font-family: var(--tk-font-mono);
  font-size: 12px;
  padding: 1px 5px;
  border-radius: 5px;
  background: var(--tk-surface-alt);
  color: var(--tk-fg);
}

/* Badges */
.tk-badge {
  display: inline-flex;
  align-items: center;
  font-size: 11px;
  font-weight: 600;
  line-height: 1;
  padding: 4px 8px;
  border-radius: var(--tk-r-badge);
  white-space: nowrap;
  background: var(--tk-surface-alt);
  color: var(--tk-muted);
}
.tk-badge[data-tone="accent"] { background: var(--tk-accent-soft); color: var(--tk-accent); }
.tk-badge[data-tone="good"]   { background: var(--tk-good-soft); color: var(--tk-good); }
.tk-badge[data-tone="warn"]   { background: var(--tk-warn-soft); color: var(--tk-warn); }
.tk-badge[data-tone="muted"]  { background: var(--tk-surface-alt); color: var(--tk-muted); }

/* KPIs */
.tk-kpis {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(150px, 1fr));
  gap: 10px;
}
.tk-kpi {
  background: var(--tk-surface);
  border: 1px solid var(--tk-border);
  border-radius: var(--tk-r-block);
  box-shadow: var(--tk-shadow);
  padding: 13px 14px;
  display: flex;
  flex-direction: column;
  gap: 4px;
}
.tk-kpi[data-tone="accent"] { border-color: color-mix(in srgb, var(--tk-accent) 45%, var(--tk-border)); }
.tk-kpi[data-tone="good"]   { border-color: color-mix(in srgb, var(--tk-good) 45%, var(--tk-border)); }
.tk-kpi[data-tone="warn"]   { border-color: color-mix(in srgb, var(--tk-warn) 45%, var(--tk-border)); }
.tk-kpi-top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}
.tk-kpi-label {
  font-size: 12px;
  font-weight: 500;
  color: var(--tk-muted);
}
.tk-kpi-value {
  font-family: var(--tk-font-mono);
  font-variant-numeric: tabular-nums;
  font-size: 19px;
  font-weight: 650;
  line-height: 1.2;
  color: var(--tk-fg);
}
.tk-kpi[data-tone="accent"] .tk-kpi-value { color: var(--tk-accent); }
.tk-kpi[data-tone="good"] .tk-kpi-value   { color: var(--tk-good); }
.tk-kpi[data-tone="warn"] .tk-kpi-value   { color: var(--tk-warn); }
.tk-kpi-note {
  font-size: 12px;
  color: var(--tk-muted);
}

/* Diagram (Pele) */
.tk-diagram-frame {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 10px;
  overflow-x: auto;
}
.tk-diagram-svg {
  width: 100%;
  display: flex;
  justify-content: center;
}
.tk-diagram-svg svg {
  max-width: 100%;
  height: auto;
  display: block;
}
.tk-diagram-caption {
  font-size: 12px;
  color: var(--tk-muted);
  text-align: center;
}

/* Grid (inventory / topology cards) */
.tk-grid {
  display: grid;
  gap: 10px;
}
.tk-grid.cols-2 { grid-template-columns: repeat(2, minmax(0, 1fr)); }
.tk-grid.cols-3 { grid-template-columns: repeat(3, minmax(0, 1fr)); }
.tk-grid.cols-4 { grid-template-columns: repeat(4, minmax(0, 1fr)); }
.tk-grid-card {
  background: var(--tk-surface);
  border: 1px solid var(--tk-border);
  border-radius: var(--tk-r-block);
  box-shadow: var(--tk-shadow);
  padding: 13px 14px;
  display: flex;
  flex-direction: column;
  gap: 6px;
}
.tk-grid-card[data-tone="accent"] { border-color: color-mix(in srgb, var(--tk-accent) 45%, var(--tk-border)); }
.tk-grid-card[data-tone="good"]   { border-color: color-mix(in srgb, var(--tk-good) 45%, var(--tk-border)); }
.tk-grid-card[data-tone="warn"]   { border-color: color-mix(in srgb, var(--tk-warn) 45%, var(--tk-border)); }
.tk-grid-head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 8px;
}
.tk-grid-title {
  font-size: 13.5px;
  font-weight: 600;
  color: var(--tk-fg);
}
.tk-grid-body {
  font-size: 12.5px;
  color: var(--tk-muted);
  line-height: 1.45;
}
.tk-grid-meta {
  font-family: var(--tk-font-mono);
  font-size: 11px;
  color: var(--tk-muted);
  margin-top: auto;
  padding-top: 2px;
}
.tk-pills {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  align-items: center;
}
.tk-pill {
  font-size: 11.5px;
  color: var(--tk-muted);
  background: var(--tk-surface-alt);
  border-radius: 6px;
  padding: 3px 8px;
}
.tk-unchanged {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 7px;
  margin-top: 10px;
  padding: 9px 12px;
  border-radius: var(--tk-r-node);
  background: var(--tk-surface-alt);
  font-size: 12px;
  color: var(--tk-muted);
}
.tk-unchanged-label {
  font-weight: 600;
  color: var(--tk-muted);
  margin-right: 2px;
}
.tk-unchanged .tk-pill {
  background: var(--tk-surface);
  border: 1px solid var(--tk-border);
}

/* Layers */
.tk-layers {
  display: flex;
  flex-direction: column;
  gap: 8px;
}
.tk-layer {
  background: var(--tk-surface);
  border: 1px solid var(--tk-border);
  border-radius: var(--tk-r-block);
  box-shadow: var(--tk-shadow);
  padding: 12px 14px;
  display: grid;
  grid-template-columns: minmax(130px, 185px) 1fr;
  gap: 12px;
  align-items: center;
}
.tk-layer[data-tone="accent"] { border-left: 3px solid var(--tk-accent); }
.tk-layer[data-tone="good"]   { border-left: 3px solid var(--tk-good); }
.tk-layer[data-tone="warn"]   { border-left: 3px solid var(--tk-warn); }
.tk-layer-meta {
  display: flex;
  flex-direction: column;
  gap: 3px;
}
.tk-layer-name {
  font-size: 13px;
  font-weight: 600;
  color: var(--tk-fg);
  display: flex;
  align-items: center;
  gap: 6px;
  flex-wrap: wrap;
}
.tk-layer-desc {
  font-size: 12px;
  color: var(--tk-muted);
}
.tk-layer-items {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}
.tk-layer-chip {
  font-size: 12px;
  font-weight: 500;
  color: var(--tk-fg);
  background: var(--tk-surface-alt);
  border: 1px solid var(--tk-border);
  border-radius: 7px;
  padding: 4px 9px;
}

/* Compare */
.tk-compare {
  display: grid;
  gap: 12px;
}
.tk-compare.cols-2 { grid-template-columns: repeat(2, minmax(0, 1fr)); }
.tk-compare.cols-3 { grid-template-columns: repeat(3, minmax(0, 1fr)); }
.tk-cmp-col {
  background: var(--tk-surface);
  border: 1px solid var(--tk-border);
  border-radius: var(--tk-r-block);
  box-shadow: var(--tk-shadow);
  padding: 15px 16px;
  display: flex;
  flex-direction: column;
  gap: 10px;
}
.tk-cmp-col.is-rec {
  border-color: var(--tk-accent);
  box-shadow: 0 0 0 1px color-mix(in srgb, var(--tk-accent) 22%, transparent), var(--tk-shadow);
}
.tk-cmp-head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 8px;
}
.tk-cmp-title {
  font-size: 14.5px;
  font-weight: 600;
  color: var(--tk-fg);
}
.tk-cmp-sub {
  font-size: 12.5px;
  color: var(--tk-muted);
  margin-top: 2px;
}
.tk-cmp-list {
  list-style: none;
  display: flex;
  flex-direction: column;
  gap: 7px;
}
.tk-cmp-list li {
  display: grid;
  grid-template-columns: 14px 1fr;
  gap: 6px;
  font-size: 13px;
  line-height: 1.45;
  color: var(--tk-fg);
}
.tk-cmp-mark {
  font-family: var(--tk-font-mono);
  font-weight: 700;
  font-size: 13px;
  line-height: 1.4;
}
.tk-cmp-mark.plus  { color: var(--tk-good); }
.tk-cmp-mark.minus { color: var(--tk-warn); }
.tk-cmp-mark.dot   { color: var(--tk-muted); }

/* Enhanced Markdown / Comparison Table */
.tk-table-wrap {
  width: 100%;
  overflow-x: auto;
}
.tk-table {
  width: 100%;
  border-collapse: separate;
  border-spacing: 0;
  font-size: 13px;
  line-height: 1.45;
}
.tk-table th,
.tk-table td {
  padding: 10px 12px;
  text-align: left;
  border-bottom: 1px solid var(--tk-border);
  vertical-align: middle;
}
.tk-table.is-compact th,
.tk-table.is-compact td {
  padding: 7px 10px;
}
.tk-table th {
  font-size: 11.5px;
  font-weight: 600;
  color: var(--tk-muted);
  background: var(--tk-surface-alt);
  white-space: nowrap;
}
.tk-table th:first-child { border-top-left-radius: 7px; }
.tk-table th:last-child  { border-top-right-radius: 7px; }
.tk-table tbody tr:last-child td { border-bottom: none; }
.tk-table .align-right  { text-align: right; font-variant-numeric: tabular-nums; }
.tk-table .align-center { text-align: center; }
.tk-table .is-mono { font-family: var(--tk-font-mono); font-size: 12.5px; }
.tk-table .is-strong { font-weight: 600; color: var(--tk-fg); }

.tk-table th.col-hi {
  background: var(--tk-accent-soft);
  color: var(--tk-accent);
}
.tk-table td.col-hi {
  background: color-mix(in srgb, var(--tk-accent-soft) 45%, transparent);
  font-weight: 500;
}
.tk-table tbody tr.row-hi td {
  background: color-mix(in srgb, var(--tk-accent-soft) 55%, transparent);
}
.tk-table tbody tr.row-hi td:first-child {
  box-shadow: inset 3px 0 0 var(--tk-accent);
  font-weight: 600;
}
.tk-table tbody tr[data-tone="good"] td {
  background: color-mix(in srgb, var(--tk-good-soft) 55%, transparent);
}
.tk-table tbody tr[data-tone="good"] td:first-child {
  box-shadow: inset 3px 0 0 var(--tk-good);
}
.tk-table tbody tr[data-tone="warn"] td {
  background: color-mix(in srgb, var(--tk-warn-soft) 55%, transparent);
}
.tk-table tbody tr[data-tone="warn"] td:first-child {
  box-shadow: inset 3px 0 0 var(--tk-warn);
}
.tk-table tbody tr[data-tone="muted"] td {
  color: var(--tk-muted);
}
.tk-cell-inline {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  flex-wrap: wrap;
}
.tk-table-caption {
  margin-top: 8px;
  font-size: 12px;
  color: var(--tk-muted);
}

/* Metrics (pure Calma solid & stacked delta bars) */
.tk-metrics-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(260px, 1fr));
  gap: 16px;
}
.tk-metric-group {
  display: flex;
  flex-direction: column;
  gap: 10px;
}
.tk-metric-rows {
  display: flex;
  flex-direction: column;
  gap: 9px;
}
.tk-metric-row {
  display: grid;
  grid-template-columns: minmax(90px, 132px) 1fr minmax(58px, auto);
  align-items: center;
  gap: 10px;
}
.tk-metric-label {
  font-size: 13px;
  color: var(--tk-muted);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.tk-metric-row.is-hi .tk-metric-label {
  color: var(--tk-fg);
  font-weight: 600;
}
.tk-bar-track {
  position: relative;
  height: 8px;
  background: var(--tk-surface-alt);
  border-radius: var(--tk-r-bar);
  overflow: hidden;
  display: flex;
}
.tk-bar-fill {
  height: 100%;
  background: var(--tk-line);
  border-radius: var(--tk-r-bar);
}
.tk-bar-fill[data-tone="accent"] { background: var(--tk-accent); }
.tk-bar-fill[data-tone="good"]   { background: var(--tk-good); }
.tk-bar-fill[data-tone="warn"]   { background: var(--tk-warn); }
.tk-bar-fill[data-tone="muted"]  { background: var(--tk-line); opacity: 0.7; }
.tk-bar-track.is-stacked .tk-bar-fill {
  border-radius: 0;
  border-right: 1.5px solid var(--tk-surface);
}
.tk-bar-track.is-stacked .tk-bar-fill:first-child { border-top-left-radius: var(--tk-r-bar); border-bottom-left-radius: var(--tk-r-bar); }
.tk-bar-track.is-stacked .tk-bar-fill:last-child  { border-top-right-radius: var(--tk-r-bar); border-bottom-right-radius: var(--tk-r-bar); border-right: none; }
.tk-metric-val {
  font-family: var(--tk-font-mono);
  font-variant-numeric: tabular-nums;
  font-size: 12.5px;
  color: var(--tk-muted);
  text-align: right;
  white-space: nowrap;
}
.tk-metric-row.is-hi .tk-metric-val {
  color: var(--tk-fg);
  font-weight: 650;
}
.tk-metric-legend {
  display: flex;
  flex-wrap: wrap;
  gap: 10px;
  font-size: 11.5px;
  color: var(--tk-muted);
  padding-top: 2px;
}
.tk-legend-item {
  display: inline-flex;
  align-items: center;
  gap: 5px;
}
.tk-legend-swatch {
  width: 8px;
  height: 8px;
  border-radius: 2px;
  background: var(--tk-line);
}
.tk-legend-swatch[data-tone="accent"] { background: var(--tk-accent); }
.tk-legend-swatch[data-tone="good"]   { background: var(--tk-good); }
.tk-legend-swatch[data-tone="warn"]   { background: var(--tk-warn); }

/* Callout */
.tk-callout {
  background: var(--tk-surface);
  border: 1px solid var(--tk-border);
  border-left: 3.5px solid var(--tk-accent);
  border-radius: var(--tk-r-block);
  box-shadow: var(--tk-shadow);
  padding: 13px 15px;
  display: flex;
  flex-direction: column;
  gap: 4px;
}
.tk-callout[data-tone="warn"] { border-left-color: var(--tk-warn); background: color-mix(in srgb, var(--tk-warn-soft) 35%, var(--tk-surface)); }
.tk-callout[data-tone="good"] { border-left-color: var(--tk-good); background: color-mix(in srgb, var(--tk-good-soft) 35%, var(--tk-surface)); }
.tk-callout[data-tone="muted"] { border-left-color: var(--tk-line); }
.tk-callout-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}
.tk-callout-title {
  font-size: 13.5px;
  font-weight: 600;
  color: var(--tk-fg);
}
.tk-callout-body {
  font-size: 13px;
  color: var(--tk-muted);
  line-height: 1.5;
}

/* Copybox */
.tk-copybox {
  background: var(--tk-surface);
  border: 1px solid var(--tk-border);
  border-radius: var(--tk-r-block);
  box-shadow: var(--tk-shadow);
  overflow: hidden;
}
.tk-copybox-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding: 9px 13px;
  background: var(--tk-surface-alt);
  border-bottom: 1px solid var(--tk-border);
}
.tk-copybox-title {
  font-size: 12px;
  font-weight: 600;
  color: var(--tk-fg);
}
.tk-copy-btn {
  font-family: var(--tk-font-ui);
  font-size: 11.5px;
  font-weight: 500;
  color: var(--tk-fg);
  background: var(--tk-surface);
  border: 1px solid var(--tk-border);
  border-radius: 6px;
  padding: 3px 9px;
  cursor: pointer;
}
.tk-copy-btn:hover { border-color: var(--tk-accent); color: var(--tk-accent); }
.tk-copybox-body {
  padding: 13px 14px;
  font-family: var(--tk-font-mono);
  font-size: 12.5px;
  line-height: 1.55;
  color: var(--tk-fg);
  white-space: pre-wrap;
  word-break: break-word;
}
.tk-copybox-body.is-prose {
  font-family: var(--tk-font-ui);
  font-size: 13.5px;
}

/* Decision / CTA Box */
.tk-decision {
  background: color-mix(in srgb, var(--tk-accent-soft) 45%, var(--tk-surface));
  border: 1.5px solid color-mix(in srgb, var(--tk-accent) 55%, var(--tk-border));
  border-radius: var(--tk-r-block);
  box-shadow: var(--tk-shadow);
  padding: 15px 16px;
  display: flex;
  flex-direction: column;
  gap: 10px;
}
.tk-decision-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}
.tk-decision-q {
  font-size: 14.5px;
  font-weight: 600;
  color: var(--tk-fg);
  line-height: 1.4;
}
.tk-decision-options {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(180px, 1fr));
  gap: 8px;
}
.tk-decision-opt {
  background: var(--tk-surface);
  border: 1px solid var(--tk-border);
  border-radius: var(--tk-r-node);
  padding: 10px 12px;
  display: flex;
  flex-direction: column;
  gap: 3px;
}
.tk-decision-opt.is-rec {
  border-color: var(--tk-accent);
}
.tk-decision-opt-label {
  font-size: 13px;
  font-weight: 600;
  color: var(--tk-fg);
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
}
.tk-decision-opt-detail {
  font-size: 12px;
  color: var(--tk-muted);
}
.tk-deliverables {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  align-items: center;
  font-size: 12px;
  color: var(--tk-muted);
}

/* Steps */
.tk-steps {
  display: grid;
  gap: 10px;
}
.tk-steps.is-horizontal {
  grid-template-columns: repeat(auto-fit, minmax(145px, 1fr));
}
.tk-steps.is-vertical {
  grid-template-columns: 1fr;
}
.tk-step {
  background: var(--tk-surface);
  border: 1px solid var(--tk-border);
  border-radius: var(--tk-r-block);
  box-shadow: var(--tk-shadow);
  padding: 12px 13px;
  display: flex;
  flex-direction: column;
  gap: 4px;
}
.tk-step[data-tone="accent"] { border-color: var(--tk-accent); }
.tk-step-num {
  font-family: var(--tk-font-mono);
  font-size: 11px;
  font-weight: 600;
  color: var(--tk-muted);
  display: flex;
  align-items: center;
  justify-content: space-between;
}
.tk-step[data-tone="accent"] .tk-step-num { color: var(--tk-accent); }
.tk-step-title {
  font-size: 13.5px;
  font-weight: 600;
  color: var(--tk-fg);
}
.tk-step-detail {
  font-size: 12.5px;
  color: var(--tk-muted);
}

/* Lo-fi Wireframe */
.tk-wf-shell {
  background: var(--tk-surface);
  border: 1.5px solid var(--tk-border);
  border-radius: 14px;
  box-shadow: var(--tk-shadow);
  overflow: hidden;
}
.tk-wf-chrome {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  flex-wrap: wrap;
  padding: 10px 14px;
  background: var(--tk-surface-alt);
  border-bottom: 1px solid var(--tk-border);
}
.tk-wf-chrome-left {
  display: inline-flex;
  align-items: center;
  gap: 10px;
}
.tk-wf-dots {
  display: inline-flex;
  align-items: center;
  gap: 5px;
}
.tk-wf-dots i {
  display: block;
  width: 8px;
  height: 8px;
  border-radius: 999px;
  border: 1.5px solid var(--tk-line);
}
.tk-wf-chrome-title {
  font-family: var(--tk-font-mono);
  font-size: 12.5px;
  font-weight: 600;
  color: var(--tk-fg);
}
.tk-wf-chrome-actions {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  flex-wrap: wrap;
}
.tk-wf-action {
  font-family: var(--tk-font-mono);
  font-size: 11px;
  font-weight: 500;
  color: var(--tk-muted);
  background: var(--tk-surface);
  border: 1.5px solid var(--tk-border);
  border-radius: 7px;
  padding: 3px 9px;
}
.tk-wf-shell .tk-wireframe {
  border: none;
  border-radius: 0;
  background: color-mix(in srgb, var(--tk-surface-alt) 55%, var(--tk-surface));
}
.tk-wireframe {
  display: grid;
  gap: 10px;
  background: var(--tk-surface-alt);
  border: 1px solid var(--tk-border);
  border-radius: var(--tk-r-block);
  padding: 12px;
}
.tk-wireframe.cols-2 { grid-template-columns: repeat(2, minmax(0, 1fr)); }
.tk-wireframe.cols-3 { grid-template-columns: repeat(3, minmax(0, 1fr)); }
.tk-wireframe.cols-4 { grid-template-columns: repeat(4, minmax(0, 1fr)); }
.tk-wireframe.cols-2.layout-sidebar { grid-template-columns: minmax(0, 0.65fr) minmax(0, 1.35fr); }
.tk-wireframe.cols-3.layout-sidebar { grid-template-columns: minmax(0, 0.62fr) minmax(0, 1.28fr) minmax(0, 1.1fr); }
.tk-wireframe.cols-2.layout-sidebar-wide { grid-template-columns: minmax(0, 0.55fr) minmax(0, 1.45fr); }
.tk-wireframe.cols-3.layout-sidebar-wide { grid-template-columns: minmax(0, 0.55fr) minmax(0, 1.45fr) minmax(0, 1fr); }
.tk-wf-zone {
  background: var(--tk-surface);
  border: 1.5px solid color-mix(in srgb, var(--tk-line) 72%, var(--tk-border));
  border-radius: 10px;
  padding: 11px 13px;
  display: flex;
  flex-direction: column;
  gap: 6px;
}
.tk-wf-zone[data-tone="accent"] {
  border-color: var(--tk-accent);
  background: color-mix(in srgb, var(--tk-accent-soft) 40%, var(--tk-surface));
}
.tk-wf-zone[data-tone="good"] {
  border-color: var(--tk-good);
  background: color-mix(in srgb, var(--tk-good-soft) 40%, var(--tk-surface));
}
.tk-wf-zone[data-tone="warn"] {
  border-color: var(--tk-warn);
  background: color-mix(in srgb, var(--tk-warn-soft) 40%, var(--tk-surface));
}
.tk-wf-zone.is-undecided {
  border-style: dashed;
  background: transparent;
}
.tk-wf-zone.span-2 { grid-column: span 2; }
.tk-wf-zone.span-3 { grid-column: span 3; }
.tk-wf-zone.span-4 { grid-column: span 4; }
.tk-wf-zone.row-2 { grid-row: span 2; }
.tk-wf-zone.row-3 { grid-row: span 3; }
.tk-wf-zone.h-sm { min-height: 54px; }
.tk-wf-zone.h-md { min-height: 98px; }
.tk-wf-zone.h-lg { min-height: 158px; }
.tk-wf-label {
  font-family: var(--tk-font-mono);
  font-size: 12px;
  font-weight: 600;
  color: var(--tk-fg);
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
}
.tk-wf-note {
  font-size: 12px;
  color: var(--tk-muted);
}

/* Annotated Screenshot (kind: annotate) */
.tk-annotate {
  display: flex;
  flex-direction: column;
  gap: 12px;
}
.tk-ann-stage {
  position: relative;
  width: 100%;
  border-radius: 9px;
  overflow: hidden;
  border: 1px solid var(--tk-border);
  background: var(--tk-surface-alt);
  line-height: 0;
}
.tk-ann-img {
  width: 100%;
  height: auto;
  display: block;
}
.tk-ann-grid-svg {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  pointer-events: none;
}
.tk-ann-grid-line {
  stroke: rgba(220, 38, 38, 0.42);
  stroke-width: 1;
}
.tk-ann-grid-sub {
  stroke: rgba(220, 38, 38, 0.18);
  stroke-width: 1;
  stroke-dasharray: 3 3;
}
.tk-ann-grid-ticks {
  position: absolute;
  inset: 0;
  pointer-events: none;
}
.tk-ann-tick {
  position: absolute;
  font-family: var(--tk-font-mono);
  font-size: 9.5px;
  font-weight: 700;
  line-height: 1;
  padding: 2px 4px;
  border-radius: 4px;
  background: rgba(15, 17, 21, 0.82);
  color: #ffffff;
  box-shadow: 0 1px 2px rgba(0, 0, 0, 0.25);
}
.tk-ann-tick-x {
  top: 4px;
  transform: translateX(-50%);
}
.tk-ann-tick-y {
  left: 4px;
  transform: translateY(-50%);
}
.tk-ann-arrows {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  pointer-events: none;
}
.tk-ann-line {
  stroke: var(--tk-danger);
  stroke-width: 2.5;
  stroke-linecap: round;
}
.tk-ann-line.is-dashed { stroke-dasharray: 6 4; }
.tk-ann-line[data-tone="accent"] { stroke: var(--tk-accent); }
.tk-ann-line[data-tone="good"] { stroke: var(--tk-good); }
.tk-ann-line[data-tone="warn"] { stroke: var(--tk-warn); }
.tk-ann-overlay {
  position: absolute;
  inset: 0;
  pointer-events: none;
}
.tk-ann-box,
.tk-ann-ring {
  position: absolute;
  border: 2.5px solid var(--tk-danger);
  background: var(--tk-danger-soft);
  border-radius: 8px;
  box-shadow: 0 0 0 1px rgba(255, 255, 255, 0.55);
}
.tk-ann-ring { border-radius: 999px; }
.tk-ann-box.is-dashed,
.tk-ann-ring.is-dashed { border-style: dashed; }
.tk-ann-box[data-tone="accent"],
.tk-ann-ring[data-tone="accent"] { border-color: var(--tk-accent); background: color-mix(in srgb, var(--tk-accent) 16%, transparent); }
.tk-ann-box[data-tone="good"],
.tk-ann-ring[data-tone="good"] { border-color: var(--tk-good); background: color-mix(in srgb, var(--tk-good) 16%, transparent); }
.tk-ann-box[data-tone="warn"],
.tk-ann-ring[data-tone="warn"] { border-color: var(--tk-warn); background: color-mix(in srgb, var(--tk-warn) 16%, transparent); }
.tk-ann-badge {
  position: absolute;
  top: -11px;
  right: -11px;
  width: 22px;
  height: 22px;
  border-radius: 999px;
  background: var(--tk-danger);
  color: #fff;
  border: 2px solid #fff;
  font-family: var(--tk-font-mono);
  font-size: 11px;
  font-weight: 700;
  line-height: 1;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  box-shadow: 0 2px 6px rgba(0, 0, 0, 0.28);
}
[data-tone="accent"] > .tk-ann-badge,
.tk-ann-item[data-tone="accent"] .tk-ann-num { background: var(--tk-accent); }
[data-tone="good"] > .tk-ann-badge,
.tk-ann-item[data-tone="good"] .tk-ann-num { background: var(--tk-good); }
[data-tone="warn"] > .tk-ann-badge,
.tk-ann-item[data-tone="warn"] .tk-ann-num { background: var(--tk-warn); }
.tk-ann-tag {
  position: absolute;
  top: calc(100% + 5px);
  left: 0;
  padding: 2px 7px;
  border-radius: 6px;
  background: var(--tk-danger);
  color: #fff;
  font-family: var(--tk-font-mono);
  font-size: 11px;
  font-weight: 600;
  line-height: 1.35;
  white-space: nowrap;
  box-shadow: 0 2px 6px rgba(0, 0, 0, 0.22);
}
[data-tone="accent"] > .tk-ann-tag { background: var(--tk-accent); }
[data-tone="good"] > .tk-ann-tag { background: var(--tk-good); }
[data-tone="warn"] > .tk-ann-tag { background: var(--tk-warn); }
.tk-ann-pin {
  position: absolute;
  transform: translate(-50%, -50%);
}
.tk-ann-pin > .tk-ann-badge {
  position: relative;
  top: auto;
  right: auto;
}
.tk-ann-pin > .tk-ann-tag {
  top: 50%;
  left: calc(100% + 6px);
  transform: translateY(-50%);
}
.tk-ann-tip {
  position: absolute;
  width: 10px;
  height: 10px;
  border-radius: 999px;
  background: var(--tk-danger);
  border: 2px solid #fff;
  transform: translate(-50%, -50%);
  box-shadow: 0 1px 4px rgba(0, 0, 0, 0.3);
}
.tk-ann-tip[data-tone="accent"] { background: var(--tk-accent); }
.tk-ann-tip[data-tone="good"] { background: var(--tk-good); }
.tk-ann-tip[data-tone="warn"] { background: var(--tk-warn); }
.tk-ann-legend {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(210px, 1fr));
  gap: 8px;
}
.tk-ann-item {
  display: flex;
  align-items: flex-start;
  gap: 9px;
  padding: 9px 11px;
  border-radius: var(--tk-r-node);
  background: var(--tk-surface-alt);
  border: 1px solid var(--tk-border);
}
.tk-ann-num {
  flex: none;
  width: 20px;
  height: 20px;
  border-radius: 999px;
  background: var(--tk-danger);
  color: #fff;
  font-family: var(--tk-font-mono);
  font-size: 11px;
  font-weight: 700;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  margin-top: 1px;
}
.tk-ann-copy {
  display: flex;
  flex-direction: column;
  gap: 2px;
  min-width: 0;
}
.tk-ann-label {
  font-size: 12.5px;
  font-weight: 600;
  color: var(--tk-fg);
  line-height: 1.38;
}
.tk-ann-note {
  font-size: 12px;
  color: var(--tk-muted);
  line-height: 1.42;
}

/* Caveat footer */
.tk-caveat {
  font-size: 12px;
  color: var(--tk-muted);
  padding-top: 4px;
  border-top: 1px solid var(--tk-border);
}

/* Responsive */
@media (max-width: 560px) {
  .tk-grid.cols-2,
  .tk-grid.cols-3,
  .tk-grid.cols-4,
  .tk-compare.cols-2,
  .tk-compare.cols-3,
  .tk-wireframe.cols-2,
  .tk-wireframe.cols-3,
  .tk-wireframe.cols-4,
  .tk-wireframe.cols-2.layout-sidebar,
  .tk-wireframe.cols-3.layout-sidebar,
  .tk-wireframe.cols-2.layout-sidebar-wide,
  .tk-wireframe.cols-3.layout-sidebar-wide {
    grid-template-columns: 1fr;
  }
  .tk-wf-zone.span-2,
  .tk-wf-zone.span-3,
  .tk-wf-zone.span-4 {
    grid-column: span 1;
  }
  .tk-wf-zone.row-2,
  .tk-wf-zone.row-3 {
    grid-row: span 1;
  }
  .tk-layer {
    grid-template-columns: 1fr;
    gap: 8px;
  }
  .tk-metric-row {
    grid-template-columns: 96px 1fr auto;
  }
}
${standaloneCss}
${extraCss}
`.trim();
}

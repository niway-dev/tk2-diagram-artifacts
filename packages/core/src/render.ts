import { esc, renderBlocks } from "./blocks.ts";
import { buildStylesheet } from "./calma.ts";
import { resolveUiStrings, type UiStrings } from "./i18n.ts";
import { renderStandaloneSvg } from "./pele.ts";
import type { ArtifactSpec, ThemeMode } from "./schema.ts";

export interface RenderHtmlOptions {
  theme?: ThemeMode;
  standalone?: boolean;
  lang?: string;
}

export interface RenderHtmlResult {
  html: string;
  blocks: number;
  diagrams: number;
  lang: string;
}

export interface RenderFragmentOptions {
  lang?: string;
  includeHeader?: boolean;
  includeCaveat?: boolean;
  scopePrefix?: string;
}

export interface RenderFragmentResult {
  html: string;
  extraCss: string;
  blocks: number;
  diagrams: number;
  lang: string;
}

export function renderArtifactFragment(
  spec: ArtifactSpec,
  options: RenderFragmentOptions = {},
): RenderFragmentResult {
  const lang = options.lang ?? spec.lang ?? "en";
  const ui = resolveUiStrings(lang);
  const includeHeader = options.includeHeader ?? false;
  const includeCaveat = options.includeCaveat ?? false;

  const {
    html: blocksHtml,
    extraCss,
    diagramCount,
  } = renderBlocks(spec.blocks, ui, options.scopePrefix ?? "");

  const header = includeHeader
    ? `<header class="tk-header">
  ${spec.eyebrow ? `<div class="tk-eyebrow">${esc(spec.eyebrow)}</div>` : ""}
  <h1 class="tk-title">${esc(spec.title)}</h1>
  ${spec.subtitle ? `<p class="tk-subtitle">${esc(spec.subtitle)}</p>` : ""}
</header>`
    : "";

  const footer =
    includeCaveat && spec.caveat ? `<footer class="tk-caveat">${esc(spec.caveat)}</footer>` : "";

  const styleTag = extraCss ? `<style>${extraCss}</style>` : "";
  const html = `${styleTag}<div class="tk-root">${header}${blocksHtml}${footer}</div>`;

  return {
    html,
    extraCss,
    blocks: spec.blocks.length,
    diagrams: diagramCount,
    lang,
  };
}

function buildInteractiveScript(needsCopy: boolean, standalone: boolean, ui: UiStrings): string {
  if (!needsCopy && !standalone) return "";
  const lines: string[] = [];
  if (needsCopy) {
    lines.push(`document.addEventListener("click", function (e) {
  var btn = e.target && e.target.closest ? e.target.closest("[data-copy-target]") : null;
  if (!btn) return;
  var el = document.getElementById(btn.getAttribute("data-copy-target"));
  if (!el) return;
  var text = el.textContent || "";
  if (navigator.clipboard && navigator.clipboard.writeText) {
    navigator.clipboard.writeText(text).then(function () {
      var prev = btn.textContent;
      btn.textContent = btn.getAttribute("data-copied-label") || ${JSON.stringify(ui.copied)};
      setTimeout(function () { btn.textContent = prev; }, 1400);
    });
  }
});`);
  }
  if (standalone) {
    lines.push(`var toggle = document.getElementById("tk-theme-toggle");
if (toggle) {
  toggle.addEventListener("click", function () {
    var root = document.documentElement;
    var isDark = root.getAttribute("data-theme") === "dark" ||
      (!root.getAttribute("data-theme") && window.matchMedia("(prefers-color-scheme: dark)").matches);
    var next = isDark ? "light" : "dark";
    root.setAttribute("data-theme", next);
    toggle.textContent = next === "dark" ? ${JSON.stringify(ui.lightMode)} : ${JSON.stringify(ui.darkMode)};
  });
}`);
  }
  return `<script>(function(){\n${lines.join("\n")}\n})();</script>`;
}

export function renderArtifactHtml(
  spec: ArtifactSpec,
  options: RenderHtmlOptions = {},
): RenderHtmlResult {
  const theme: ThemeMode = options.theme ?? spec.theme ?? "auto";
  const standalone = options.standalone ?? false;
  const lang = options.lang ?? spec.lang ?? "en";
  const ui = resolveUiStrings(lang);

  const { html: blocksHtml, extraCss, hasCopybox, diagramCount } = renderBlocks(spec.blocks, ui);
  const css = buildStylesheet({ theme, standalone, extraCss });
  const script = buildInteractiveScript(hasCopybox, standalone, ui);

  const topbar = standalone
    ? `<div class="tk-topbar"><span class="tk-eyebrow">tk2 · calma</span><button type="button" id="tk-theme-toggle" class="tk-theme-btn">${esc(ui.switchTheme)}</button></div>`
    : "";

  const header = `<header class="tk-header">
  ${spec.eyebrow ? `<div class="tk-eyebrow">${esc(spec.eyebrow)}</div>` : ""}
  <h1 class="tk-title">${esc(spec.title)}</h1>
  ${spec.subtitle ? `<p class="tk-subtitle">${esc(spec.subtitle)}</p>` : ""}
</header>`;

  const footer = spec.caveat ? `<footer class="tk-caveat">${esc(spec.caveat)}</footer>` : "";

  const html = `<!doctype html>
<html lang="${esc(lang)}"${theme !== "auto" ? ` data-theme="${theme}"` : ""}>
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<title>${esc(spec.title)}</title>
<style>
${css}
</style>
</head>
<body>
<main class="tk-root">
${topbar}
${header}
${blocksHtml}
${footer}
</main>
${script}
</body>
</html>
`;

  return {
    html,
    blocks: spec.blocks.length,
    diagrams: diagramCount,
    lang,
  };
}

export function renderArtifactSvg(spec: ArtifactSpec, theme: "light" | "dark" = "light"): string {
  const diagramBlock = spec.blocks.find((b) => b.kind === "diagram");
  if (!diagramBlock || diagramBlock.kind !== "diagram") {
    throw new Error(
      "SVG export requires at least one 'diagram' block in the spec (or pass a .mmd file directly)",
    );
  }
  return renderStandaloneSvg(diagramBlock.source, theme);
}

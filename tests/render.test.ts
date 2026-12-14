import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { parseAndValidateSpec, renderArtifactHtml, renderArtifactSvg } from "../src/index.ts";

const EXAMPLES = resolve(import.meta.dir, "../examples");

describe("artifact renderer", () => {
  test("renders full architecture-brief example with Pele SVG and all blocks", () => {
    const yaml = readFileSync(resolve(EXAMPLES, "architecture-brief.yaml"), "utf8");
    const spec = parseAndValidateSpec(yaml);
    const { html, blocks, diagrams } = renderArtifactHtml(spec);

    expect(blocks).toBe(8);
    expect(diagrams).toBe(1);
    expect(html).toContain("<svg");
    expect(html).toContain('class="pele pele-flowchart"');
    expect(html).toContain('data-id="Coord"');
    expect(html).toContain('data-diagram="d1"');
    expect(html).toContain("tk-kpis");
    expect(html).toContain("tk-grid");
    expect(html).toContain("tk-unchanged");
    expect(html).toContain("tk-table");
    expect(html).toContain("tk-bar-track is-stacked");
    expect(html).toContain("tk-bar-track is-ruler");
    expect(html).toContain("tk-callout");
    expect(html).toContain("tk-copybox");
    expect(html).toContain("tk-decision");
    // Embed mode must not set a body background
    expect(html).not.toContain("background: var(--tk-bg)");
  });

  test("standalone mode adds page background and Light/Dark toggle", () => {
    const yaml = readFileSync(resolve(EXAMPLES, "offline-sync.yaml"), "utf8");
    const spec = parseAndValidateSpec(yaml);
    const { html } = renderArtifactHtml(spec, { standalone: true });

    expect(html).toContain("background: var(--tk-bg)");
    expect(html).toContain('id="tk-theme-toggle"');
  });

  test("escapes untrusted HTML in text fields", () => {
    const spec = parseAndValidateSpec(`
title: "<script>alert(1)</script>"
blocks:
  - kind: callout
    title: "<b>XSS</b>"
    body: "<img src=x onerror=alert(1)>"
`);
    const { html } = renderArtifactHtml(spec);
    expect(html).not.toContain("<script>alert(1)</script>");
    expect(html).not.toContain("<img src=x");
    expect(html).toContain("&lt;script&gt;alert(1)&lt;/script&gt;");
  });

  test("exports standalone SVG with Calma variables", () => {
    const yaml = readFileSync(resolve(EXAMPLES, "offline-sync.yaml"), "utf8");
    const spec = parseAndValidateSpec(yaml);
    const svg = renderArtifactSvg(spec, "dark");

    expect(svg.startsWith("<svg")).toBe(true);
    expect(svg).toContain("--pele-accent: #A29DFF");
  });
});

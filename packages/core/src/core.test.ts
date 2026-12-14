import { describe, expect, test } from "bun:test";
import {
  parseAndValidateSpec,
  parseInlineCellText,
  renderArtifactHtml,
  renderArtifactSvg,
  renderSafeInlineMarkdown,
  resolveTable,
  resolveUiStrings,
  SpecValidationError,
} from "./index.ts";

describe("@tk2/core schema & i18n", () => {
  test("returns structured issues with paths and hints", () => {
    try {
      parseAndValidateSpec("blocks:\n  - kind: pie3d\n");
      expect.unreachable("should throw");
    } catch (err) {
      expect(err).toBeInstanceOf(SpecValidationError);
      const issues = (err as SpecValidationError).issues;
      expect(issues.some((i) => i.path === "title")).toBe(true);
      expect(issues.some((i) => i.path === "blocks[0].kind" && i.hint)).toBe(true);
    }
  });

  test("localizes UI chrome cleanly by lang", () => {
    expect(resolveUiStrings("en").copy).toBe("Copy");
    expect(resolveUiStrings("es-PE").copy).toBe("Copiar");
    expect(resolveUiStrings("pt").recommended).toBe("Recomendado");
    expect(resolveUiStrings("unknown").copy).toBe("Copy");
  });
});

describe("@tk2/core markdown tables & inline spans", () => {
  test("formats inline code and bold safely inside prose cells", () => {
    const html = renderSafeInlineMarkdown("Run `bun run verify` and **confirm** <script>", (s) =>
      s.replace(/</g, "&lt;").replace(/>/g, "&gt;"),
    );
    expect(html).toBe(
      'Run <code class="tk-code">bun run verify</code> and <strong>confirm</strong> &lt;script&gt;',
    );
  });

  test("parses inline badges, alignment, highlightCol and highlightRows", () => {
    expect(parseInlineCellText("[ok:Active] Ready")).toEqual({
      text: "Ready",
      badge: "Active",
      tone: "good",
      strong: false,
      mono: false,
    });

    const table = resolveTable({
      kind: "table",
      highlightCol: "Delta",
      highlightRows: [2],
      markdown: `
| Option | Delta | Status |
| --- | ---: | :---: |
| 2A | +1,136 KB | [warn:Risk] |
| **2B** | **+246 KB** | [ok:Recommended] |
`,
    });
    expect(table.columns[1]?.highlight).toBe(true);
    expect(table.columns[1]?.align).toBe("right");
    expect(table.rows[1]?.highlight).toBe(true);
    expect(table.rows[1]?.cells[2]?.tone).toBe("good");
  });
});

describe("@tk2/core pure Calma rendering", () => {
  test("renders localized English chrome, inline code in tables, and Pele SVG without Trazo ruler", () => {
    const spec = parseAndValidateSpec(`
lang: en
title: "Which sync strategy fits offline edits?"
subtitle: "Item-level merge preserves parallel edits."
blocks:
  - kind: diagram
    highlight: [Merge]
    source: |
      flowchart LR
        Client[Local client] --> Merge[CRDT Merge]
  - kind: table
    highlightRows: [2]
    markdown: |
      | Option | Command | Status |
      | --- | --- | --- |
      | LWW | Run \`sync --lww\` | [warn:Lossy] |
      | **CRDT** | Run \`sync --crdt\` | [ok:Recommended] |
  - kind: copybox
    content: "tk2 render -"
  - kind: decision
    question: "Ship CRDT merge?"
    options:
      - label: "Yes"
        recommended: true
`);
    const { html, blocks, diagrams, lang } = renderArtifactHtml(spec);
    expect(blocks).toBe(4);
    expect(diagrams).toBe(1);
    expect(lang).toBe("en");
    expect(html).toContain("<svg");
    expect(html).toContain('<code class="tk-code">sync --crdt</code>');
    expect(html).toContain(">Copy</button>");
    expect(html).toContain(">Recommended</span>");
    expect(html).not.toContain("is-ruler");
    expect(html).not.toContain("background: var(--tk-bg)");
  });

  test("exports themed SVG", () => {
    const spec = parseAndValidateSpec(`
title: "Flow"
blocks:
  - kind: diagram
    source: "flowchart LR\\n  A[Start] --> B[End]"
`);
    const svg = renderArtifactSvg(spec, "dark");
    expect(svg.startsWith("<svg")).toBe(true);
    expect(svg).toContain("--pele-accent: #A29DFF");
  });

  test("renders upgraded wireframe with frame, actions, sidebar layout, and rowSpan", () => {
    const spec = parseAndValidateSpec(`
title: "Playground sketch"
blocks:
  - kind: wireframe
    frame: "playground"
    actions: ["Share", "Guide", "Download"]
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
      - label: "Preview"
        height: lg
        badge: "New"
`);
    const { html } = renderArtifactHtml(spec);
    expect(html).toContain("tk-wf-shell");
    expect(html).toContain("tk-wf-chrome-title");
    expect(html).toContain("playground");
    expect(html).toContain("layout-sidebar");
    expect(html).toContain("row-2");
    expect(html).toContain("h-lg");
    expect(html).toContain(">Share</span>");
  });

  test("renders annotate block with box, arrow, ring, pin, legend, and blocks javascript: src", () => {
    const spec = parseAndValidateSpec(`
title: "UI markup"
blocks:
  - kind: annotate
    title: "Header tweak"
    src: "https://example.com/screen.png"
    marks:
      - type: box
        x: 61
        y: 12
        w: 12
        h: 7
        dashed: true
        tag: "+ Share"
        label: "Add Share button"
        note: "Placed next to Block guide."
      - type: arrow
        from: [50, 80]
        to: [45, 92]
        label: "Update footer copy"
      - type: pin
        x: 20
        y: 30
        tone: accent
        label: "Sidebar toggle"
`);
    const { html } = renderArtifactHtml(spec);
    expect(html).toContain("tk-annotate");
    expect(html).toContain("tk-ann-box is-dashed");
    expect(html).toContain("+ Share");
    expect(html).toContain("tk-ann-line");
    expect(html).toContain("tk-ann-tip");
    expect(html).toContain("tk-ann-legend");
    expect(html).toContain("Add Share button");

    const xssSpec = parseAndValidateSpec(`
title: "Safe src"
blocks:
  - kind: annotate
    src: "javascript:alert(1)"
    marks:
      - { type: pin, x: 50, y: 50 }
`);
    const xssHtml = renderArtifactHtml(xssSpec).html;
    expect(xssHtml).not.toContain("javascript:");
  });

  test("supports annotate grid: true calibration mode and unit: px coordinate conversion", () => {
    const gridSpec = parseAndValidateSpec(`
title: "Calibration grid"
blocks:
  - kind: annotate
    src: "https://example.com/ui.png"
    imageWidth: 1000
    imageHeight: 500
    grid: true
`);
    const gridHtml = renderArtifactHtml(gridSpec).html;
    expect(gridHtml).toContain("tk-ann-grid-svg");
    expect(gridHtml).toContain("tk-ann-tick-x");
    expect(gridHtml).toContain("1000×500 px · grid 0–100%");

    const pxSpec = parseAndValidateSpec(`
title: "Pixel coordinates"
blocks:
  - kind: annotate
    src: "https://example.com/ui.png"
    unit: px
    imageWidth: 1000
    imageHeight: 500
    marks:
      - type: box
        x: 250
        y: 100
        w: 500
        h: 50
        label: "Exact box"
`);
    const pxHtml = renderArtifactHtml(pxSpec).html;
    expect(pxHtml).toContain("left:25%;top:20%;width:50%;height:10%");
  });

  test("rejects invalid annotate mark coordinates with structured issues", () => {
    try {
      parseAndValidateSpec(`
title: "Bad annotate"
blocks:
  - kind: annotate
    src: "./ui.png"
    marks:
      - { type: box, x: 10, y: 20 }
      - { type: arrow, from: [10, 20] }
`);
      expect.unreachable("should throw");
    } catch (err) {
      expect(err).toBeInstanceOf(SpecValidationError);
      const paths = (err as SpecValidationError).issues.map((i) => i.path);
      expect(paths).toContain("blocks[0].marks[0]");
      expect(paths).toContain("blocks[0].marks[1]");
    }
  });
});

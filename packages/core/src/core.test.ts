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
});

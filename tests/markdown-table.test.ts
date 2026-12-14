import { describe, expect, test } from "bun:test";
import { parseInlineCellText, resolveTable } from "../src/markdown-table.ts";

describe("markdown-table", () => {
  test("parses inline badges, bold and mono", () => {
    expect(parseInlineCellText("[ok:En prod] Activo")).toEqual({
      text: "Activo",
      badge: "En prod",
      tone: "good",
      strong: false,
      mono: false,
    });
    expect(parseInlineCellText("[warn:Riesgo]")).toEqual({
      text: "",
      badge: "Riesgo",
      tone: "warn",
      strong: false,
      mono: false,
    });
    expect(parseInlineCellText("**Opción 2B**")).toEqual({
      text: "Opción 2B",
      badge: undefined,
      tone: undefined,
      strong: true,
      mono: false,
    });
    expect(parseInlineCellText("`938 KB`")).toEqual({
      text: "938 KB",
      badge: undefined,
      tone: undefined,
      strong: false,
      mono: true,
    });
  });

  test("parses markdown table with alignment, highlightCol and highlightRows", () => {
    const parsed = resolveTable({
      kind: "table",
      highlightCol: "Delta",
      highlightRows: [2],
      rowTones: { "1": "warn" },
      markdown: `
| Opción | Delta | Estado |
| --- | ---: | :---: |
| 2A | +1,136 KB | [warn:Alto] |
| **2B** | **+246 KB** | [ok:Recomendada] |
`,
    });

    expect(parsed.columns).toEqual([
      { label: "Opción", align: "left", highlight: false },
      { label: "Delta", align: "right", highlight: true },
      { label: "Estado", align: "center", highlight: false },
    ]);
    expect(parsed.rows).toHaveLength(2);
    expect(parsed.rows[0]?.tone).toBe("warn");
    expect(parsed.rows[0]?.highlight).toBe(false);
    expect(parsed.rows[1]?.highlight).toBe(true);
    expect(parsed.rows[1]?.cells[2]?.badge).toBe("Recomendada");
    expect(parsed.rows[1]?.cells[2]?.tone).toBe("good");
  });
});

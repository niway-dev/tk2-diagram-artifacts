import { describe, expect, test } from "bun:test";
import { parseAndValidateSpec, SpecValidationError } from "../src/schema.ts";

describe("schema parser & validator", () => {
  test("parses valid YAML spec", () => {
    const spec = parseAndValidateSpec(`
title: "¿Qué base elegir?"
subtitle: "SQLite directo reduce latencia."
blocks:
  - kind: callout
    title: "Nota"
    body: "Sin dependencias externas."
    tone: good
`);
    expect(spec.title).toBe("¿Qué base elegir?");
    expect(spec.blocks).toHaveLength(1);
    expect(spec.blocks[0]?.kind).toBe("callout");
  });

  test("rejects missing title and unknown block kinds with clear messages", () => {
    expect(() =>
      parseAndValidateSpec(`
blocks:
  - kind: pie3d
`)
    ).toThrow(SpecValidationError);

    try {
      parseAndValidateSpec(`
blocks:
  - kind: pie3d
`);
    } catch (err) {
      expect(err).toBeInstanceOf(SpecValidationError);
      const issues = (err as SpecValidationError).issues.join("\n");
      expect(issues).toContain("title");
      expect(issues).toContain('unknown kind "pie3d"');
    }
  });

  test("validates tone values on blocks", () => {
    expect(() =>
      parseAndValidateSpec(`
title: "Test"
blocks:
  - kind: callout
    title: "T"
    body: "B"
    tone: neon-pink
`)
    ).toThrow(/tone must be one of/);
  });
});

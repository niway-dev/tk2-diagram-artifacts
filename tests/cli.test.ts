import { describe, expect, test } from "bun:test";
import { existsSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { resolve } from "node:path";

const CLI = resolve(import.meta.dir, "../src/cli.ts");
const EXAMPLE = resolve(import.meta.dir, "../examples/architecture-brief.yaml");

describe("tk2 CLI", () => {
  test("validates an example spec", async () => {
    const proc = Bun.spawn(["bun", "run", CLI, "validate", EXAMPLE], {
      stdout: "pipe",
      stderr: "pipe",
    });
    const out = await new Response(proc.stdout).text();
    const code = await proc.exited;
    expect(code).toBe(0);
    const json = JSON.parse(out.trim());
    expect(json.ok).toBe(true);
    expect(json.blocks).toBe(8);
  });

  test("renders from stdin to output file and returns concise JSON", async () => {
    const outPath = resolve(tmpdir(), `tk2-test-${Date.now()}.html`);
    const yaml = `
title: "Quick flow"
blocks:
  - kind: diagram
    source: |
      flowchart LR
        A[Start] --> B[End]
`;
    const proc = Bun.spawn(["bun", "run", CLI, "render", "-", "-o", outPath], {
      stdin: new Blob([yaml]),
      stdout: "pipe",
      stderr: "pipe",
    });
    const out = await new Response(proc.stdout).text();
    const code = await proc.exited;
    expect(code).toBe(0);

    const meta = JSON.parse(out.trim());
    expect(meta.path).toBe(outPath);
    expect(meta.format).toBe("html");
    expect(meta.diagrams).toBe(1);
    expect(existsSync(outPath)).toBe(true);

    const html = readFileSync(outPath, "utf8");
    expect(html).toContain("<svg");
    rmSync(outPath, { force: true });
  });

  test("returns exit code 2 on invalid spec", async () => {
    const proc = Bun.spawn(["bun", "run", CLI, "validate", "-"], {
      stdin: new Blob(["blocks: []\n"]),
      stdout: "pipe",
      stderr: "pipe",
    });
    const err = await new Response(proc.stderr).text();
    const code = await proc.exited;
    expect(code).toBe(2);
    expect(err).toContain("title");
  });
});

import { afterEach, describe, expect, test } from "bun:test";
import {
  chmodSync,
  existsSync,
  lstatSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";

const REPO_ROOT = resolve(import.meta.dir, "..");
const CLI_ENTRY = join(REPO_ROOT, "packages", "cli", "src", "cli.ts");

const SAMPLE_SPEC = `
title: "Which sync strategy fits offline edits?"
subtitle: "Item-level merge preserves parallel edits."
blocks:
  - kind: diagram
    highlight: [Merge]
    source: |
      flowchart LR
        Client[Local client] --> Merge[CRDT Merge] --> Store[Store]
  - kind: table
    highlightRows: [2]
    markdown: |
      | Option | Status |
      | --- | --- |
      | LWW | [warn:Lossy] |
      | **CRDT** | [ok:Recommended] |
  - kind: copybox
    content: "tk2 render -"
  - kind: decision
    question: "Ship CRDT merge?"
    options:
      - label: "Yes"
        recommended: true
`;

interface RunOutput {
  exitCode: number;
  stdout: string;
  stderr: string;
}

function runTk2(
  args: string[],
  options?: { stdin?: string; cwd?: string; env?: Record<string, string> },
): RunOutput {
  const proc = Bun.spawnSync([process.execPath, "run", CLI_ENTRY, ...args], {
    cwd: options?.cwd ?? REPO_ROOT,
    env: options?.env ? { ...process.env, ...options.env } : process.env,
    stdin: options?.stdin !== undefined ? new TextEncoder().encode(options.stdin) : undefined,
    stdout: "pipe",
    stderr: "pipe",
  });
  return {
    exitCode: proc.exitCode,
    stdout: new TextDecoder().decode(proc.stdout),
    stderr: new TextDecoder().decode(proc.stderr),
  };
}

const tempDirs: string[] = [];

function makeTempDir(prefix: string): string {
  const dir = mkdtempSync(join(tmpdir(), prefix));
  tempDirs.push(dir);
  return dir;
}

afterEach(() => {
  while (tempDirs.length > 0) {
    const dir = tempDirs.pop()!;
    rmSync(dir, { recursive: true, force: true });
  }
});

describe("tk2 CLI contract", () => {
  test("render from stdin '-' returns tk2.render-result/1 and writes HTML artifact", () => {
    const res = runTk2(["render", "-"], { stdin: SAMPLE_SPEC });
    expect(res.exitCode).toBe(0);
    expect(res.stderr).toBe("");

    const payload = JSON.parse(res.stdout);
    expect(payload.schema).toBe("tk2.render-result/1");
    expect(payload.ok).toBe(true);
    expect(payload.format).toBe("html");
    expect(payload.theme).toBe("auto");
    expect(payload.lang).toBe("en");
    expect(payload.blocks).toBe(4);
    expect(payload.diagrams).toBe(1);
    expect(typeof payload.path).toBe("string");
    expect(existsSync(payload.path)).toBe(true);

    const html = readFileSync(payload.path, "utf8");
    expect(payload.bytes).toBe(Buffer.byteLength(html, "utf8"));
    expect(html).toContain("<svg");
    expect(html).toContain("Which sync strategy fits offline edits?");
    rmSync(payload.path, { force: true });
  });

  test("render respects --lang en, --lang es, --standalone, and -o - raw streaming", () => {
    const enRes = runTk2(["render", "-", "-o", "-", "--lang", "en", "--standalone"], {
      stdin: SAMPLE_SPEC,
    });
    expect(enRes.exitCode).toBe(0);
    expect(enRes.stderr).toBe("");
    expect(enRes.stdout).toContain('lang="en"');
    expect(enRes.stdout).toContain(">Copy</button>");
    expect(enRes.stdout).toContain(">Recommended</span>");
    expect(enRes.stdout).toContain('id="tk-theme-toggle"');

    const esRes = runTk2(["render", "-", "-o", "-", "--lang", "es"], { stdin: SAMPLE_SPEC });
    expect(esRes.exitCode).toBe(0);
    expect(esRes.stderr).toBe("");
    expect(esRes.stdout).toContain('lang="es"');
    expect(esRes.stdout).toContain(">Copiar</button>");
    expect(esRes.stdout).toContain(">Recomendado</span>");
  });

  test("render supports --format svg from YAML spec and .mmd file", () => {
    const dir = makeTempDir("tk2-svg-");
    const svgOut = join(dir, "sync.svg");

    const yamlSvgRes = runTk2(["render", "-", "--format", "svg", "--theme", "dark", "-o", svgOut], {
      stdin: SAMPLE_SPEC,
    });
    expect(yamlSvgRes.exitCode).toBe(0);
    const yamlPayload = JSON.parse(yamlSvgRes.stdout);
    expect(yamlPayload.schema).toBe("tk2.render-result/1");
    expect(yamlPayload.format).toBe("svg");
    expect(yamlPayload.theme).toBe("dark");
    expect(yamlPayload.path).toBe(svgOut);

    const svgContent = readFileSync(svgOut, "utf8");
    expect(svgContent.startsWith("<svg")).toBe(true);
    expect(svgContent).toContain("--pele-accent: #A29DFF");

    const mmdPath = join(dir, "flow.mmd");
    writeFileSync(mmdPath, "flowchart LR\n  A[Start] --> B[End]\n", "utf8");
    const mmdRes = runTk2(["render", mmdPath, "--format", "svg", "-o", "-"]);
    expect(mmdRes.exitCode).toBe(0);
    expect(mmdRes.stdout.startsWith("<svg")).toBe(true);
    expect(mmdRes.stdout).toContain("</svg>");
  });

  test("validate returns tk2.validate-result/1 on valid spec", () => {
    const res = runTk2(["validate", "-"], { stdin: SAMPLE_SPEC });
    expect(res.exitCode).toBe(0);
    expect(res.stderr).toBe("");

    const payload = JSON.parse(res.stdout);
    expect(payload).toEqual({
      schema: "tk2.validate-result/1",
      ok: true,
      title: "Which sync strategy fits offline edits?",
      lang: "en",
      blocks: 4,
      kinds: ["diagram", "table", "copybox", "decision"],
    });
  });

  test("validate returns tk2.error/1 on stderr with structured issues and exit code 2 on invalid spec", () => {
    const res = runTk2(["validate", "-"], {
      stdin: "blocks:\n  - kind: pie3d\n",
    });
    expect(res.exitCode).toBe(2);
    expect(res.stdout).toBe("");

    const err = JSON.parse(res.stderr);
    expect(err.schema).toBe("tk2.error/1");
    expect(err.ok).toBe(false);
    expect(err.code).toBe("SPEC_VALIDATION_ERROR");
    expect(Array.isArray(err.issues)).toBe(true);
    expect(err.issues.some((i: { path: string }) => i.path === "title")).toBe(true);
    expect(
      err.issues.some(
        (i: { path: string; hint?: string }) => i.path === "blocks[0].kind" && i.hint,
      ),
    ).toBe(true);
  });

  test("schema returns full tk2.schema/1 and filters by single blockKind", () => {
    const fullRes = runTk2(["schema"]);
    expect(fullRes.exitCode).toBe(0);
    const full = JSON.parse(fullRes.stdout);
    expect(full.schema).toBe("tk2.schema/1");
    expect(full.locales).toContain("en");
    expect(full.locales).toContain("es");
    expect(full.tones).toEqual(["neutral", "accent", "good", "warn", "muted"]);
    expect(full.themes).toEqual(["auto", "light", "dark"]);
    expect(Object.keys(full.blocks).length).toBe(13);
    expect(full.blocks.annotate).toBeDefined();

    const tableRes = runTk2(["schema", "table"]);
    expect(tableRes.exitCode).toBe(0);
    const table = JSON.parse(tableRes.stdout);
    expect(table.schema).toBe("tk2.schema/1");
    expect(Object.keys(table.blocks)).toEqual(["table"]);
    expect(typeof table.blocks.table.summary).toBe("string");
    expect(Array.isArray(table.blocks.table.required)).toBe(true);
    expect(Array.isArray(table.blocks.table.optional)).toBe(true);
    expect(typeof table.blocks.table.example).toBe("string");

    const badRes = runTk2(["schema", "pie3d"]);
    expect(badRes.exitCode).toBe(2);
    expect(badRes.stdout).toBe("");
    const badErr = JSON.parse(badRes.stderr);
    expect(badErr.schema).toBe("tk2.error/1");
    expect(badErr.code).toBe("UNKNOWN_BLOCK_KIND");
  });

  test("render inlines local annotate image as base64 data URI and reports missing files cleanly", () => {
    const dir = makeTempDir("tk2-annotate-");
    const imgPath = join(dir, "sample.png");
    // 1x1 transparent PNG bytes
    const pngBytes = Buffer.from(
      "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==",
      "base64",
    );
    writeFileSync(imgPath, pngBytes);

    const specPath = join(dir, "markup.yaml");
    writeFileSync(
      specPath,
      `title: "Button placement"
blocks:
  - kind: annotate
    src: ./sample.png
    marks:
      - type: box
        x: 60
        y: 12
        w: 14
        h: 8
        tag: "+ Share"
        label: "Place new button here"
`,
      "utf8",
    );

    const res = runTk2(["render", specPath, "-o", "-"]);
    expect(res.exitCode).toBe(0);
    expect(res.stderr).toBe("");
    expect(res.stdout).toContain("data:image/png;base64,iVBORw0KGgo");
    expect(res.stdout).toContain("Place new button here");

    const missingRes = runTk2(["render", "-", "-o", "-"], {
      cwd: dir,
      stdin: `title: "Missing image"
blocks:
  - kind: annotate
    src: ./does-not-exist.png
    marks:
      - { type: pin, x: 50, y: 50 }
`,
    });
    expect(missingRes.exitCode).toBe(1);
    const err = JSON.parse(missingRes.stderr);
    expect(err.schema).toBe("tk2.error/1");
    expect(err.code).toBe("IO_READ_ERROR");
  });

  test("grid overlays a 0-100% ruler and reports PNG dimensions; render auto-converts unit: px", () => {
    const dir = makeTempDir("tk2-grid-");
    const svgPath = join(dir, "mock.svg");
    writeFileSync(
      svgPath,
      '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1000 500"><rect width="1000" height="500" fill="#fff"/></svg>',
      "utf8",
    );

    const gridRes = runTk2(["grid", svgPath]);
    expect(gridRes.exitCode).toBe(0);
    expect(gridRes.stderr).toBe("");
    const gridPayload = JSON.parse(gridRes.stdout);
    expect(gridPayload.schema).toBe("tk2.grid-result/1");
    expect(gridPayload.ok).toBe(true);
    expect(gridPayload.width).toBe(1000);
    expect(gridPayload.height).toBe(500);
    expect(existsSync(gridPayload.path)).toBe(true);
    const gridHtml = readFileSync(gridPayload.path, "utf8");
    expect(gridHtml).toContain("tk-ann-grid-svg");
    expect(gridHtml).toContain("data:image/svg+xml;base64,");
    rmSync(gridPayload.path, { force: true });

    // render with unit: px and NO manual imageWidth/imageHeight — CLI reads dimensions from file header!
    const pxSpecPath = join(dir, "px-spec.yaml");
    writeFileSync(
      pxSpecPath,
      `title: "Auto px conversion"
blocks:
  - kind: annotate
    src: ./mock.svg
    unit: px
    marks:
      - type: box
        x: 200
        y: 100
        w: 400
        h: 50
        label: "Pixel box"
`,
      "utf8",
    );
    const pxRes = runTk2(["render", pxSpecPath, "-o", "-"]);
    expect(pxRes.exitCode).toBe(0);
    expect(pxRes.stdout).toContain("left:20%;top:20%;width:40%;height:10%");
    expect(pxRes.stdout).toContain("1000×500 px");
  });

  test("init is idempotent in a temp directory (created -> unchanged -> updated -> unchanged)", () => {
    const dir = makeTempDir("tk2-init-");
    const agentsFile = join(dir, "AGENTS.md");

    const first = runTk2(["init", "--file", agentsFile]);
    expect(first.exitCode).toBe(0);
    expect(JSON.parse(first.stdout)).toEqual({
      schema: "tk2.init-result/1",
      ok: true,
      file: agentsFile,
      action: "created",
    });

    const content1 = readFileSync(agentsFile, "utf8");
    expect(content1).toContain("<!-- tk2:begin -->");
    expect(content1).toContain("<!-- tk2:end -->");

    const second = runTk2(["init", "--file", agentsFile]);
    expect(second.exitCode).toBe(0);
    expect(JSON.parse(second.stdout).action).toBe("unchanged");

    // Mutate inside the marker block and ensure init updates it cleanly without duplicating
    writeFileSync(
      agentsFile,
      "# Project\n\n<!-- tk2:begin -->\nstale\n<!-- tk2:end -->\n\nFooter\n",
      "utf8",
    );
    const third = runTk2(["init", "--file", agentsFile]);
    expect(third.exitCode).toBe(0);
    expect(JSON.parse(third.stdout).action).toBe("updated");
    const content3 = readFileSync(agentsFile, "utf8");
    expect(content3).toContain("# Project");
    expect(content3).toContain("Footer");
    expect(content3).not.toContain("stale");

    const fourth = runTk2(["init", "--file", agentsFile]);
    expect(fourth.exitCode).toBe(0);
    expect(JSON.parse(fourth.stdout).action).toBe("unchanged");
  });

  test("skills install --project supports --copy and --symlink in a temp dir", () => {
    const projectCopy = makeTempDir("tk2-skill-copy-");
    const copyRes = runTk2(["skills", "install", "--project", projectCopy, "--copy"]);
    expect(copyRes.exitCode).toBe(0);
    const copyPayload = JSON.parse(copyRes.stdout);
    expect(copyPayload.schema).toBe("tk2.skills-install-result/1");
    expect(copyPayload.ok).toBe(true);
    expect(copyPayload.mode).toBe("copy");
    expect(copyPayload.targets).toEqual([join(projectCopy, ".claude", "skills", "tk2")]);
    expect(existsSync(join(projectCopy, ".claude", "skills", "tk2", "SKILL.md"))).toBe(true);
    expect(lstatSync(join(projectCopy, ".claude", "skills", "tk2")).isSymbolicLink()).toBe(false);

    const projectLink = makeTempDir("tk2-skill-link-");
    const linkRes = runTk2(["skills", "install", "--project", projectLink, "--symlink"]);
    expect(linkRes.exitCode).toBe(0);
    const linkPayload = JSON.parse(linkRes.stdout);
    expect(linkPayload.schema).toBe("tk2.skills-install-result/1");
    expect(linkPayload.ok).toBe(true);
    expect(linkPayload.mode).toBe("symlink");
    const targetDir = join(projectLink, ".claude", "skills", "tk2");
    expect(linkPayload.targets).toEqual([targetDir]);
    expect(lstatSync(targetDir).isSymbolicLink()).toBe(true);
    expect(existsSync(join(targetDir, "SKILL.md"))).toBe(true);
  });

  test("doctor returns structured tk2.doctor-result/1 with runtime and Pele smoke checks", () => {
    const res = runTk2(["doctor"]);
    expect(res.exitCode).toBe(0);
    expect(res.stderr).toBe("");

    const payload = JSON.parse(res.stdout);
    expect(payload.schema).toBe("tk2.doctor-result/1");
    expect(typeof payload.ok).toBe("boolean");
    expect(Array.isArray(payload.checks)).toBe(true);

    const byName = new Map(
      payload.checks.map((c: { name: string; ok: boolean; detail: string }) => [c.name, c]),
    );
    expect(byName.get("runtime")?.ok).toBe(true);
    expect(byName.get("pele-render")?.ok).toBe(true);
    expect(byName.has("skill-installed")).toBe(true);
    expect(byName.has("tk2-in-path")).toBe(true);
  });

  test("help, version, and unknown command follow CLI contract", () => {
    const helpRes = runTk2(["--help"]);
    expect(helpRes.exitCode).toBe(0);
    expect(helpRes.stdout).toContain("tk2 <command>");

    const subHelpRes = runTk2(["render", "--help"]);
    expect(subHelpRes.exitCode).toBe(0);
    expect(subHelpRes.stdout).toContain("--standalone");

    const verRes = runTk2(["--version"]);
    expect(verRes.exitCode).toBe(0);
    const pkg = JSON.parse(
      readFileSync(join(REPO_ROOT, "packages", "cli", "package.json"), "utf8"),
    ) as { version: string };
    expect(verRes.stdout.trim()).toBe(`tk2 ${pkg.version}`);

    const unknownRes = runTk2(["nonexistent"]);
    expect(unknownRes.exitCode).toBe(2);
    expect(unknownRes.stdout).toBe("");
    const err = JSON.parse(unknownRes.stderr);
    expect(err.schema).toBe("tk2.error/1");
    expect(err.code).toBe("UNKNOWN_COMMAND");
  });
  describe("--open", () => {
    const posix = process.platform !== "win32";
    const openerName = process.platform === "darwin" ? "open" : "xdg-open";

    // A fake OS opener on a private PATH: records its argument instead of launching anything.
    function fakeOpenerEnv(): { env: Record<string, string>; marker: string } {
      const dir = makeTempDir("tk2-opener-");
      const marker = join(dir, "opened.txt");
      const script = join(dir, openerName);
      writeFileSync(script, `#!/bin/sh\nprintf '%s' "$1" > "${marker}"\n`, "utf8");
      chmodSync(script, 0o755);
      return { env: { PATH: dir }, marker };
    }

    function emptyPathEnv(): Record<string, string> {
      return { PATH: makeTempDir("tk2-nopath-") };
    }

    test.skipIf(!posix)(
      "render adds an absolute, percent-encoded file:// url without --open and spawns nothing",
      () => {
        const dir = makeTempDir("tk2-url-");
        const spaced = join(dir, "my docs");
        mkdirSync(spaced);
        const out = join(spaced, "café #1.html");
        const { env, marker } = fakeOpenerEnv();

        const res = runTk2(["render", "-", "-o", out], { stdin: SAMPLE_SPEC, env });
        expect(res.exitCode).toBe(0);
        expect(res.stderr).toBe("");
        const payload = JSON.parse(res.stdout);
        expect(payload.path).toBe(out);
        expect(payload.url).toBe(`file://${dir}/my%20docs/caf%C3%A9%20%231.html`);
        expect("opened" in payload).toBe(false);
        expect("openError" in payload).toBe(false);
        expect(existsSync(marker)).toBe(false);
      },
    );

    test.skipIf(!posix)("render --open launches the opener on a standalone page", () => {
      const out = join(makeTempDir("tk2-open-"), "brief.html");
      const { env, marker } = fakeOpenerEnv();

      const res = runTk2(["render", "-", "-o", out, "--open"], { stdin: SAMPLE_SPEC, env });
      expect(res.exitCode).toBe(0);
      expect(res.stderr).toBe("");
      expect(res.stdout.trim().split("\n")).toHaveLength(1);
      const payload = JSON.parse(res.stdout);
      expect(payload.opened).toBe(true);
      expect("openError" in payload).toBe(false);
      expect(readFileSync(marker, "utf8")).toBe(out);
      // --open implies --standalone for html.
      expect(readFileSync(out, "utf8")).toContain('id="tk-theme-toggle"');
    });

    test.skipIf(!posix)("render --format svg --open opens the SVG file", () => {
      const out = join(makeTempDir("tk2-open-"), "sequence.svg");
      const { env, marker } = fakeOpenerEnv();

      const res = runTk2(["render", "-", "--format", "svg", "-o", out, "--open"], {
        stdin: SAMPLE_SPEC,
        env,
      });
      expect(res.exitCode).toBe(0);
      const payload = JSON.parse(res.stdout);
      expect(payload.format).toBe("svg");
      expect(payload.opened).toBe(true);
      expect(readFileSync(marker, "utf8")).toBe(out);
    });

    const nodeCli = join(REPO_ROOT, "packages", "cli", "dist", "cli.js");
    test.skipIf(!posix || !existsSync(nodeCli))("the built CLI under Node opens too", () => {
      const out = join(makeTempDir("tk2-open-"), "brief.html");
      const { env, marker } = fakeOpenerEnv();
      const proc = Bun.spawnSync(["node", nodeCli, "render", "-", "-o", out, "--open"], {
        stdin: new TextEncoder().encode(SAMPLE_SPEC),
        env: { ...process.env, ...env, PATH: `${env.PATH}:${dirname(Bun.which("node") ?? "")}` },
        stdout: "pipe",
        stderr: "pipe",
      });
      expect(proc.exitCode).toBe(0);
      expect(JSON.parse(new TextDecoder().decode(proc.stdout)).opened).toBe(true);
      expect(readFileSync(marker, "utf8")).toBe(out);
    });

    test("a missing opener never fails the render", () => {
      const out = join(makeTempDir("tk2-open-"), "brief.html");

      const res = runTk2(["render", "-", "-o", out, "--open"], {
        stdin: SAMPLE_SPEC,
        env: emptyPathEnv(),
      });
      expect(res.exitCode).toBe(0);
      expect(res.stderr).toBe("");
      expect(res.stdout.trim().split("\n")).toHaveLength(1);
      const payload = JSON.parse(res.stdout);
      expect(payload.schema).toBe("tk2.render-result/1");
      expect(payload.ok).toBe(true);
      expect(payload.opened).toBe(false);
      expect(typeof payload.openError).toBe("string");
      expect(payload.openError.length).toBeGreaterThan(0);
      expect(existsSync(out)).toBe(true);
    });

    test("--open cannot be combined with -o - (nothing to open)", () => {
      const res = runTk2(["render", "-", "-o", "-", "--open"], { stdin: SAMPLE_SPEC });
      expect(res.exitCode).toBe(2);
      expect(res.stdout).toBe("");
      const err = JSON.parse(res.stderr);
      expect(err.schema).toBe("tk2.error/1");
      expect(err.code).toBe("INVALID_ARGUMENT");
    });

    test.skipIf(!posix)("grid adds url and --open launches the opener", () => {
      const dir = makeTempDir("tk2-grid-open-");
      const svgPath = join(dir, "mock.svg");
      writeFileSync(
        svgPath,
        '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 50"><rect width="100" height="50"/></svg>',
        "utf8",
      );
      const out = join(dir, "grid.html");

      const plain = runTk2(["grid", svgPath, "-o", out]);
      expect(plain.exitCode).toBe(0);
      const plainPayload = JSON.parse(plain.stdout);
      expect(plainPayload.url).toBe(`file://${out}`);
      expect("opened" in plainPayload).toBe(false);

      const { env, marker } = fakeOpenerEnv();
      const res = runTk2(["grid", svgPath, "-o", out, "--open"], { env });
      expect(res.exitCode).toBe(0);
      const payload = JSON.parse(res.stdout);
      expect(payload.schema).toBe("tk2.grid-result/1");
      expect(payload.opened).toBe(true);
      expect(readFileSync(marker, "utf8")).toBe(out);

      const failed = runTk2(["grid", svgPath, "-o", out, "--open"], { env: emptyPathEnv() });
      expect(failed.exitCode).toBe(0);
      const failedPayload = JSON.parse(failed.stdout);
      expect(failedPayload.opened).toBe(false);
      expect(typeof failedPayload.openError).toBe("string");
    });

    test("tk2 --help, render --help and grid --help list --open", () => {
      for (const args of [["--help"], ["render", "--help"], ["grid", "--help"]]) {
        const res = runTk2(args);
        expect(res.exitCode).toBe(0);
        expect(res.stdout).toContain("--open");
      }
    });
  });
});

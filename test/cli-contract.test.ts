import { afterEach, describe, expect, test } from "bun:test";
import { existsSync, lstatSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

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

function runTk2(args: string[], options?: { stdin?: string; cwd?: string }): RunOutput {
  const proc = Bun.spawnSync(["bun", "run", CLI_ENTRY, ...args], {
    cwd: options?.cwd ?? REPO_ROOT,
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
    expect(Object.keys(full.blocks).length).toBe(12);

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
    expect(byName.get("bun-runtime")?.ok).toBe(true);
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
    expect(verRes.stdout.trim()).toMatch(/^tk2 \d+\.\d+\.\d+/);

    const unknownRes = runTk2(["nonexistent"]);
    expect(unknownRes.exitCode).toBe(2);
    expect(unknownRes.stdout).toBe("");
    const err = JSON.parse(unknownRes.stderr);
    expect(err.schema).toBe("tk2.error/1");
    expect(err.code).toBe("UNKNOWN_COMMAND");
  });
});

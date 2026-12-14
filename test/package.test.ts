import { describe, expect, test } from "bun:test";
import { existsSync, readFileSync, statSync } from "node:fs";
import { join, resolve } from "node:path";

const REPO_ROOT = resolve(import.meta.dir, "..");
const CLI_PKG_DIR = join(REPO_ROOT, "packages", "cli");
const BIN_PATH = join(CLI_PKG_DIR, "bin", "tk2.js");
const DIST_ENTRY = join(CLI_PKG_DIR, "dist", "cli.js");

interface CliPackageJson {
  name: string;
  version: string;
  private?: boolean;
  bin?: Record<string, string>;
  files?: string[];
  engines?: Record<string, string>;
  scripts?: Record<string, string>;
  publishConfig?: { access?: string; provenance?: boolean };
  dependencies?: Record<string, string>;
}

function readPkg(): CliPackageJson {
  return JSON.parse(readFileSync(join(CLI_PKG_DIR, "package.json"), "utf8")) as CliPackageJson;
}

function run(cmd: string[], stdin?: string) {
  const proc = Bun.spawnSync(cmd, {
    cwd: REPO_ROOT,
    stdin: stdin === undefined ? undefined : new TextEncoder().encode(stdin),
    stdout: "pipe",
    stderr: "pipe",
  });
  return {
    exitCode: proc.exitCode,
    stdout: new TextDecoder().decode(proc.stdout),
    stderr: new TextDecoder().decode(proc.stderr),
  };
}

describe("@niway-dev/tk2 npm package manifest", () => {
  test("is a public scoped package with provenance", () => {
    const pkg = readPkg();
    expect(pkg.name).toBe("@niway-dev/tk2");
    expect(pkg.private).toBe(false);
    expect(pkg.bin?.tk2).toBe("bin/tk2.js");
    expect(pkg.publishConfig?.access).toBe("public");
    expect(pkg.publishConfig?.provenance).toBe(true);
    expect(pkg.engines?.node).toBe(">=20");
  });

  test("runtime dependencies are exactly pele and yaml with plain semver ranges", () => {
    const deps = readPkg().dependencies ?? {};
    expect(Object.keys(deps).sort()).toEqual(["pele", "yaml"]);
    for (const range of Object.values(deps)) {
      expect(range).not.toContain("workspace:");
      expect(range).not.toContain("catalog:");
    }
  });

  test("ships only the launcher, bundle, skill, README, and license", () => {
    const files = readPkg().files ?? [];
    for (const entry of [
      "bin/tk2.js",
      "dist/cli.js",
      "skills/tk2/SKILL.md",
      "README.md",
      "LICENSE",
    ]) {
      expect(files).toContain(entry);
    }
  });

  test("has no install-time lifecycle scripts", () => {
    const scripts = readPkg().scripts ?? {};
    for (const hook of ["preinstall", "install", "postinstall", "prepare"]) {
      expect(scripts[hook]).toBeUndefined();
    }
  });
});

describe("bin/tk2.js launcher", () => {
  test("exists, has a node shebang, and is executable", () => {
    expect(existsSync(BIN_PATH)).toBe(true);
    expect((statSync(BIN_PATH).mode & 0o111) !== 0).toBe(true);
    expect(readFileSync(BIN_PATH, "utf8").startsWith("#!/usr/bin/env node")).toBe(true);
  });

  test("executes commands and forwards exit codes", () => {
    const okProc = run([BIN_PATH, "schema", "diagram"]);
    expect(okProc.exitCode).toBe(0);
    const parsed = JSON.parse(okProc.stdout);
    expect(parsed.schema).toBe("tk2.schema/1");
    expect(Object.keys(parsed.blocks)).toEqual(["diagram"]);

    const errProc = run([BIN_PATH, "not-a-command"]);
    expect(errProc.exitCode).toBe(2);
    const errPayload = JSON.parse(errProc.stderr);
    expect(errPayload.schema).toBe("tk2.error/1");
    expect(errPayload.ok).toBe(false);
  });

  // The built bundle must run on plain Node, not only Bun.
  const nodeTest = existsSync(DIST_ENTRY) ? test : test.skip;

  nodeTest("runs the built bundle under Node", () => {
    const pkg = readPkg();

    const version = run(["node", BIN_PATH, "--version"]);
    expect(version.exitCode).toBe(0);
    expect(version.stdout.trim()).toBe(`tk2 ${pkg.version}`);

    const schema = run(["node", BIN_PATH, "schema", "diagram"]);
    expect(schema.exitCode).toBe(0);
    expect(JSON.parse(schema.stdout).schema).toBe("tk2.schema/1");

    const doctor = run(["node", BIN_PATH, "doctor"]);
    const report = JSON.parse(doctor.stdout);
    expect(report.schema).toBe("tk2.doctor-result/1");
    const byName = new Map(
      report.checks.map((c: { name: string; ok: boolean; detail: string }) => [c.name, c]),
    );
    expect(byName.get("runtime")?.ok).toBe(true);
    expect(String(byName.get("runtime")?.detail)).toStartWith("Node ");
    expect(byName.get("pele-render")?.ok).toBe(true);
  });

  nodeTest("reads specs from stdin under Node", () => {
    const res = run(
      ["node", BIN_PATH, "validate", "-"],
      'title: "T"\nblocks:\n  - kind: callout\n    title: "A"\n    body: "B"\n',
    );
    expect(res.exitCode).toBe(0);
    expect(JSON.parse(res.stdout).schema).toBe("tk2.validate-result/1");
  });
});

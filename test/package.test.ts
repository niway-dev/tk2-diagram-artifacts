import { describe, expect, test } from "bun:test";
import { existsSync, readFileSync, statSync } from "node:fs";
import { join, resolve } from "node:path";

const REPO_ROOT = resolve(import.meta.dir, "..");
const CLI_PKG_DIR = join(REPO_ROOT, "packages", "cli");

describe("@tk2/cli packaging & launcher", () => {
  test("package.json declares bin and files entries cleanly", () => {
    const pkgPath = join(CLI_PKG_DIR, "package.json");
    const pkg = JSON.parse(readFileSync(pkgPath, "utf8")) as {
      name: string;
      bin?: Record<string, string>;
      files?: string[];
    };

    expect(pkg.name).toBe("@tk2/cli");
    expect(pkg.bin?.tk2).toBe("./bin/tk2.js");
    expect(pkg.files).toContain("bin/");
    expect(pkg.files).toContain("src/");
    expect(pkg.files).toContain("dist/tk2");
  });

  test("bin/tk2.js exists, has node shebang, and is executable", () => {
    const binPath = join(CLI_PKG_DIR, "bin", "tk2.js");
    expect(existsSync(binPath)).toBe(true);

    const stat = statSync(binPath);
    expect((stat.mode & 0o111) !== 0).toBe(true);

    const source = readFileSync(binPath, "utf8");
    expect(source.startsWith("#!/usr/bin/env node")).toBe(true);
  });

  test("bin/tk2.js executes commands and forwards exit codes cleanly", () => {
    const binPath = join(CLI_PKG_DIR, "bin", "tk2.js");

    const okProc = Bun.spawnSync([binPath, "schema", "diagram"], {
      cwd: REPO_ROOT,
      stdout: "pipe",
      stderr: "pipe",
    });
    expect(okProc.exitCode).toBe(0);
    const parsed = JSON.parse(new TextDecoder().decode(okProc.stdout));
    expect(parsed.schema).toBe("tk2.schema/1");
    expect(Object.keys(parsed.blocks)).toEqual(["diagram"]);

    const errProc = Bun.spawnSync([binPath, "not-a-command"], {
      cwd: REPO_ROOT,
      stdout: "pipe",
      stderr: "pipe",
    });
    expect(errProc.exitCode).toBe(2);
    const errPayload = JSON.parse(new TextDecoder().decode(errProc.stderr));
    expect(errPayload.schema).toBe("tk2.error/1");
    expect(errPayload.ok).toBe(false);
  });
});

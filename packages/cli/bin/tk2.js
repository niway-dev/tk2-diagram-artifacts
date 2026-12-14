#!/usr/bin/env node
import { spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const distBin = resolve(here, "..", "dist", "tk2");
const srcEntry = resolve(here, "..", "src", "cli.ts");
const args = process.argv.slice(2);

const result = existsSync(distBin)
  ? spawnSync(distBin, args, { stdio: "inherit" })
  : spawnSync("bun", ["run", srcEntry, ...args], { stdio: "inherit" });

if (result.error) {
  process.stderr.write(
    `${JSON.stringify({
      schema: "tk2.error/1",
      ok: false,
      code: "LAUNCHER_ERROR",
      message: result.error.message,
    })}\n`,
  );
  process.exit(1);
}

process.exit(result.status ?? 1);

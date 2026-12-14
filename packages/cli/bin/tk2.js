#!/usr/bin/env node
// Dependency-free launcher (Node >= 20 and Bun). Runs the bundled dist/cli.js;
// in an unbuilt contributor checkout it falls back to `bun run src/cli.ts`.
import { spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const distEntry = resolve(here, "..", "dist", "cli.js");
const srcEntry = resolve(here, "..", "src", "cli.ts");
const args = process.argv.slice(2);

function launcherError(message) {
  process.stderr.write(
    `${JSON.stringify({ schema: "tk2.error/1", ok: false, code: "LAUNCHER_ERROR", message })}\n`,
  );
  process.exit(1);
}

if (existsSync(distEntry)) {
  const { runCli } = await import(pathToFileURL(distEntry).href);
  process.exitCode = await runCli(args);
} else {
  const result = spawnSync("bun", ["run", srcEntry, ...args], { stdio: "inherit" });
  if (result.error) {
    launcherError(
      `dist/cli.js not found and Bun fallback failed: ${result.error.message}. Run 'bun run build:cli'.`,
    );
  }
  process.exitCode = result.status ?? 1;
}

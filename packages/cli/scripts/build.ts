import { copyFileSync, mkdirSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const cliDir = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const repoRoot = resolve(cliDir, "..", "..");

// Bundle the CLI and @tk2/core into one Node-compatible ESM file. `pele` and
// `yaml` stay external: they are the package's only runtime dependencies.
const result = await Bun.build({
  entrypoints: [join(cliDir, "src", "cli.ts")],
  outdir: join(cliDir, "dist"),
  target: "node",
  format: "esm",
  external: ["pele", "yaml"],
  naming: "cli.js",
});

if (!result.success) {
  for (const log of result.logs) {
    process.stderr.write(`${log.message}\n`);
  }
  process.stderr.write("tk2 build failed\n");
  process.exit(1);
}

// Publish assets are copied (and git-ignored) so the tarball is self-contained.
const assets: Array<[string, string]> = [
  [join(repoRoot, "skills", "tk2", "SKILL.md"), join(cliDir, "skills", "tk2", "SKILL.md")],
  [join(repoRoot, "LICENSE"), join(cliDir, "LICENSE")],
];

for (const [from, to] of assets) {
  mkdirSync(dirname(to), { recursive: true });
  copyFileSync(from, to);
}

process.stdout.write("tk2 built: dist/cli.js, skills/tk2/SKILL.md, LICENSE\n");

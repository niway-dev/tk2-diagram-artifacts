import {
  cpSync,
  existsSync,
  lstatSync,
  mkdirSync,
  readdirSync,
  realpathSync,
  rmSync,
  symlinkSync,
  unlinkSync,
  writeFileSync,
} from "node:fs";
import { homedir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { HELP_TEXT, parseFlags } from "../args.ts";
import { CliError, SCHEMA_SKILLS_INSTALL_RESULT, type SkillsInstallResult } from "../formats.ts";

// Minimal fallback used only when no skills/tk2/SKILL.md can be found on disk.
// The npm tarball always ships the exact skills/tk2/SKILL.md next to dist/cli.js.
const BUNDLED_SKILL_MD = `---
name: tk2
description: Compile short YAML specs into crisp visual artifacts, UI wireframes, annotated screenshots, and Pele diagrams using the local tk2 CLI. Use whenever synthesizing multiple sources, comparing benchmarks/options, explaining architectures or flows, proposing UI edits on a screenshot, or presenting a decision brief with a CTA.
---

# tk2 — Visual Artifacts for Any Agent

Use \`tk2\` to compile short YAML specs (~20 lines) into self-contained Light/Dark HTML artifacts or standalone Pele SVGs.

## Workflow
1. Pipe YAML into \`tk2 render -\` (returns \`tk2.render-result/1\` JSON with \`path\`).
2. Validate specs with \`tk2 validate -\`.
3. Inspect block definitions anytime with \`tk2 schema [blockKind]\`.
`;

function safeRealpath(targetPath: string): string {
  try {
    return realpathSync(targetPath);
  } catch {
    return resolve(targetPath);
  }
}

function findSkillSourceDir(): string | null {
  const envDir = process.env.TK2_SKILL_DIR;
  if (envDir && existsSync(join(envDir, "SKILL.md"))) {
    return resolve(envDir);
  }

  const seeds = [
    dirname(fileURLToPath(import.meta.url)),
    dirname(safeRealpath(process.execPath)),
    process.cwd(),
  ];

  for (const seed of seeds) {
    let current = resolve(seed);
    for (let depth = 0; depth < 6; depth++) {
      const candidate = join(current, "skills", "tk2");
      if (existsSync(join(candidate, "SKILL.md"))) {
        return candidate;
      }
      const parent = dirname(current);
      if (parent === current) break;
      current = parent;
    }
  }

  return null;
}

function globalSkillTargets(): string[] {
  const home = homedir();
  const targets = [join(home, ".agents", "skills", "tk2"), join(home, ".claude", "skills", "tk2")];

  // Alternate Claude profiles (~/.claude-personal, ~/.claude-work, ...).
  try {
    for (const entry of readdirSync(home, { withFileTypes: true })) {
      if (entry.isDirectory() && entry.name.startsWith(".claude-")) {
        targets.push(join(home, entry.name, "skills", "tk2"));
      }
    }
  } catch {
    // unreadable home directory: keep the defaults
  }

  const configDir = process.env.CLAUDE_CONFIG_DIR;
  if (configDir && existsSync(configDir)) {
    targets.push(join(resolve(configDir), "skills", "tk2"));
  }

  return [...new Set(targets)];
}

function getPathKind(target: string): "none" | "symlink" | "entry" {
  try {
    const stat = lstatSync(target);
    return stat.isSymbolicLink() ? "symlink" : "entry";
  } catch {
    return "none";
  }
}

export function runSkills(argv: string[]): SkillsInstallResult | string {
  if (argv.length === 0 || argv[0] === "-h" || argv[0] === "--help") {
    return HELP_TEXT.skills!;
  }

  const sub = argv[0]!;
  if (sub !== "install") {
    throw new CliError("UNKNOWN_SUBCOMMAND", `Unknown skills subcommand "${sub}"`, 2, [
      {
        path: "subcommand",
        message: `expected "install", got "${sub}"`,
        hint: "use: tk2 skills install",
      },
    ]);
  }

  const parsed = parseFlags(argv.slice(1), {
    global: { type: "boolean" },
    project: { type: "string" },
    copy: { type: "boolean" },
    symlink: { type: "boolean" },
    help: { type: "boolean", short: "h" },
  });

  if (parsed.flags.help) {
    return HELP_TEXT.skills!;
  }

  if (parsed.positionals.length > 0) {
    throw new CliError(
      "EXTRA_ARGUMENTS",
      `Unexpected positional arguments: ${parsed.positionals.join(" ")}`,
      2,
    );
  }

  const useCopy = parsed.flags.copy === true;
  const useSymlink = parsed.flags.symlink === true;
  if (useCopy && useSymlink) {
    throw new CliError("CONFLICTING_FLAGS", "Cannot specify both --copy and --symlink", 2);
  }

  const mode: "copy" | "symlink" = useSymlink ? "symlink" : "copy";
  const projectDir = typeof parsed.flags.project === "string" ? parsed.flags.project : undefined;
  const installGlobal = parsed.flags.global === true || projectDir === undefined;

  const targets: string[] = [];
  if (installGlobal) {
    targets.push(...globalSkillTargets());
  }
  if (projectDir !== undefined) {
    targets.push(join(resolve(projectDir), ".claude", "skills", "tk2"));
  }

  const sourceDir = findSkillSourceDir();
  if (mode === "symlink" && !sourceDir) {
    throw new CliError(
      "SKILL_SOURCE_NOT_FOUND",
      "Could not locate skills/tk2/SKILL.md on disk for symlinking; run with --copy or from the tk2 repository.",
      1,
    );
  }

  for (const target of targets) {
    mkdirSync(dirname(target), { recursive: true });
    const existing = getPathKind(target);

    if (mode === "symlink") {
      if (existing === "symlink") {
        unlinkSync(target);
      } else if (existing === "entry") {
        if (safeRealpath(target) === safeRealpath(sourceDir!)) {
          continue;
        }
        rmSync(target, { recursive: true, force: true });
      }
      symlinkSync(sourceDir!, target, "dir");
    } else {
      if (existing === "symlink") {
        unlinkSync(target);
      }
      if (sourceDir) {
        if (safeRealpath(target) !== safeRealpath(sourceDir)) {
          mkdirSync(target, { recursive: true });
          cpSync(sourceDir, target, { recursive: true, force: true });
        }
      } else {
        mkdirSync(target, { recursive: true });
        writeFileSync(join(target, "SKILL.md"), BUNDLED_SKILL_MD, "utf8");
      }
    }
  }

  return {
    schema: SCHEMA_SKILLS_INSTALL_RESULT,
    ok: true,
    mode,
    targets,
    source: sourceDir ?? "bundled:skills/tk2/SKILL.md",
  };
}

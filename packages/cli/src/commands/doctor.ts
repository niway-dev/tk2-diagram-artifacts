import { existsSync, statSync } from "node:fs";
import { homedir } from "node:os";
import { delimiter, isAbsolute, join } from "node:path";
import { renderStandaloneSvg } from "@tk2/core";
import { HELP_TEXT, parseFlags } from "../args.ts";
import { CliError, SCHEMA_DOCTOR_RESULT, type DoctorCheck, type DoctorResult } from "../formats.ts";

const MIN_NODE_MAJOR = 20;

function findExecutableOnPath(name: string): string | null {
  const names = process.platform === "win32" ? [`${name}.cmd`, `${name}.exe`, name] : [name];
  for (const dir of (process.env.PATH ?? "").split(delimiter)) {
    if (dir === "" || !isAbsolute(dir)) continue;
    for (const candidate of names) {
      const full = join(dir, candidate);
      try {
        if (statSync(full).isFile()) return full;
      } catch {
        // not in this directory
      }
    }
  }
  return null;
}

function checkRuntime(): DoctorCheck {
  if (typeof Bun !== "undefined") {
    return { name: "runtime", ok: true, detail: `Bun ${Bun.version}` };
  }
  const major = Number.parseInt(process.versions.node.split(".")[0] ?? "0", 10);
  return {
    name: "runtime",
    ok: major >= MIN_NODE_MAJOR,
    detail:
      major >= MIN_NODE_MAJOR
        ? `Node ${process.version}`
        : `Node ${process.version} (tk2 needs Node >= ${MIN_NODE_MAJOR})`,
  };
}

export function runDoctor(argv: string[]): DoctorResult | string {
  const parsed = parseFlags(argv, {
    help: { type: "boolean", short: "h" },
  });

  if (parsed.flags.help) {
    return HELP_TEXT.doctor!;
  }

  if (parsed.positionals.length > 0) {
    throw new CliError(
      "EXTRA_ARGUMENTS",
      `Unexpected positional arguments: ${parsed.positionals.join(" ")}`,
      2,
    );
  }

  const checks: DoctorCheck[] = [];

  // 1. Runtime check (Bun or Node >= 20)
  checks.push(checkRuntime());

  // 2. Pele SVG rendering smoke test
  try {
    const svg = renderStandaloneSvg("flowchart LR\n  A[Spec] --> B[Artifact]", "light");
    const valid = svg.startsWith("<svg") && svg.includes("</svg>");
    checks.push({
      name: "pele-render",
      ok: valid,
      detail: valid
        ? `rendered smoke-test SVG (${Buffer.byteLength(svg, "utf8")} bytes)`
        : "Pele returned unexpected output",
    });
  } catch (err) {
    checks.push({
      name: "pele-render",
      ok: false,
      detail: err instanceof Error ? err.message : String(err),
    });
  }

  // 3. Global skill installed (~/.agents/skills/tk2 and ~/.claude/skills/tk2)
  const globalSkillFiles = [
    join(homedir(), ".agents", "skills", "tk2", "SKILL.md"),
    join(homedir(), ".claude", "skills", "tk2", "SKILL.md"),
  ];
  const installedFiles = globalSkillFiles.filter((p) => existsSync(p));
  const skillInstalled = installedFiles.length > 0;
  checks.push({
    name: "skill-installed",
    ok: skillInstalled,
    detail: skillInstalled
      ? installedFiles.join(", ")
      : `missing global skill (run 'tk2 skills install --global')`,
  });

  // 4. tk2 binary in PATH
  const tk2Path = findExecutableOnPath("tk2");
  checks.push({
    name: "tk2-in-path",
    ok: tk2Path !== null,
    detail:
      tk2Path ??
      "tk2 not found in PATH (run 'npm i -g @niway-dev/tk2' or 'scripts/install-local.sh')",
  });

  return {
    schema: SCHEMA_DOCTOR_RESULT,
    ok: checks.every((c) => c.ok),
    checks,
  };
}

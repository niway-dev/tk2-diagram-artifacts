import { existsSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { renderStandaloneSvg } from "@tk2/core";
import { HELP_TEXT, parseFlags } from "../args.ts";
import { CliError, SCHEMA_DOCTOR_RESULT, type DoctorCheck, type DoctorResult } from "../formats.ts";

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

  // 1. Bun runtime check
  const bunVersion = typeof Bun !== "undefined" ? Bun.version : null;
  checks.push({
    name: "bun-runtime",
    ok: bunVersion !== null,
    detail: bunVersion ? `Bun ${bunVersion}` : "Bun runtime not detected",
  });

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
  const tk2Path = typeof Bun !== "undefined" ? Bun.which("tk2") : null;
  checks.push({
    name: "tk2-in-path",
    ok: tk2Path !== null,
    detail: tk2Path ?? "tk2 not found in PATH (run 'scripts/install-local.sh')",
  });

  return {
    schema: SCHEMA_DOCTOR_RESULT,
    ok: checks.every((c) => c.ok),
    checks,
  };
}

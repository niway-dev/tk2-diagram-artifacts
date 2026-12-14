import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { HELP_TEXT, parseFlags } from "../args.ts";
import { CliError, SCHEMA_INIT_RESULT, type InitResult } from "../formats.ts";

const MARKER_BEGIN = "<!-- tk2:begin -->";
const MARKER_END = "<!-- tk2:end -->";

const TRIGGER_BLOCK = `${MARKER_BEGIN}
## Visual Artifacts (\`tk2\`)
When synthesizing >= 2 sources, comparing >= 3 metrics/options, or explaining a flow/architecture of >= 3 pieces, pipe a short YAML spec into \`tk2 render -\` instead of writing HTML or long Markdown tables. Run \`tk2 schema\` for block fields.
${MARKER_END}`;

export function runInit(argv: string[]): InitResult | string {
  const parsed = parseFlags(argv, {
    file: { type: "string" },
    help: { type: "boolean", short: "h" },
  });

  if (parsed.flags.help) {
    return HELP_TEXT.init!;
  }

  if (parsed.positionals.length > 0) {
    throw new CliError(
      "EXTRA_ARGUMENTS",
      `Unexpected positional arguments: ${parsed.positionals.join(" ")}`,
      2,
    );
  }

  const targetFile =
    typeof parsed.flags.file === "string"
      ? resolve(parsed.flags.file)
      : resolve(process.cwd(), "AGENTS.md");

  if (!existsSync(targetFile)) {
    mkdirSync(dirname(targetFile), { recursive: true });
    writeFileSync(targetFile, `${TRIGGER_BLOCK}\n`, "utf8");
    return {
      schema: SCHEMA_INIT_RESULT,
      ok: true,
      file: targetFile,
      action: "created",
    };
  }

  const current = readFileSync(targetFile, "utf8");
  const beginIdx = current.indexOf(MARKER_BEGIN);
  const endIdx = current.indexOf(MARKER_END);

  let next: string;
  if (beginIdx !== -1 && endIdx !== -1 && endIdx >= beginIdx) {
    const before = current.slice(0, beginIdx);
    const after = current.slice(endIdx + MARKER_END.length);
    next = `${before}${TRIGGER_BLOCK}${after}`;
  } else if (current.trim().length === 0) {
    next = `${TRIGGER_BLOCK}\n`;
  } else {
    const separator = current.endsWith("\n\n") ? "" : current.endsWith("\n") ? "\n" : "\n\n";
    next = `${current}${separator}${TRIGGER_BLOCK}\n`;
  }

  if (next === current) {
    return {
      schema: SCHEMA_INIT_RESULT,
      ok: true,
      file: targetFile,
      action: "unchanged",
    };
  }

  writeFileSync(targetFile, next, "utf8");
  return {
    schema: SCHEMA_INIT_RESULT,
    ok: true,
    file: targetFile,
    action: "updated",
  };
}

import { parseAndValidateSpec } from "@tk2/core";
import { HELP_TEXT, parseFlags } from "../args.ts";
import { CliError, SCHEMA_VALIDATE_RESULT, type ValidateResult } from "../formats.ts";
import { readInputText } from "../io.ts";

export async function runValidate(argv: string[]): Promise<ValidateResult | string> {
  const parsed = parseFlags(argv, {
    help: { type: "boolean", short: "h" },
  });

  if (parsed.flags.help) {
    return HELP_TEXT.validate!;
  }

  if (parsed.positionals.length === 0) {
    throw new CliError("MISSING_ARGUMENT", "Missing required input path or '-'", 2, [
      { path: "input", message: "required positional argument", hint: "pass a .yaml path or '-'" },
    ]);
  }
  if (parsed.positionals.length > 1) {
    throw new CliError(
      "EXTRA_ARGUMENTS",
      `Unexpected extra arguments: ${parsed.positionals.slice(1).join(" ")}`,
      2,
    );
  }

  const raw = await readInputText(parsed.positionals[0]!);
  const spec = parseAndValidateSpec(raw);

  return {
    schema: SCHEMA_VALIDATE_RESULT,
    ok: true,
    title: spec.title,
    lang: spec.lang ?? "en",
    blocks: spec.blocks.length,
    kinds: spec.blocks.map((b) => b.kind),
  };
}

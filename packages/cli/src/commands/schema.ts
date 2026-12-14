import { BLOCK_KINDS, SUPPORTED_LOCALES } from "@tk2/core";
import { HELP_TEXT, parseFlags } from "../args.ts";
import {
  BLOCK_SCHEMAS,
  CLI_VERSION,
  CliError,
  isBlockKind,
  SCHEMA_INFO,
  THEMES,
  TONES,
  type SchemaResult,
} from "../formats.ts";

export function runSchema(argv: string[]): SchemaResult | string {
  const parsed = parseFlags(argv, {
    help: { type: "boolean", short: "h" },
  });

  if (parsed.flags.help) {
    return HELP_TEXT.schema!;
  }

  if (parsed.positionals.length > 1) {
    throw new CliError(
      "EXTRA_ARGUMENTS",
      `Unexpected extra arguments: ${parsed.positionals.slice(1).join(" ")}`,
      2,
    );
  }

  const filterKind = parsed.positionals[0];
  if (filterKind !== undefined) {
    if (!isBlockKind(filterKind)) {
      throw new CliError("UNKNOWN_BLOCK_KIND", `Unknown block kind "${filterKind}"`, 2, [
        {
          path: "blockKind",
          message: `unknown block kind "${filterKind}"`,
          hint: `use one of: ${BLOCK_KINDS.join(", ")}`,
        },
      ]);
    }

    return {
      schema: SCHEMA_INFO,
      version: CLI_VERSION,
      locales: [...SUPPORTED_LOCALES],
      tones: [...TONES],
      themes: [...THEMES],
      blocks: {
        [filterKind]: BLOCK_SCHEMAS[filterKind],
      },
    };
  }

  return {
    schema: SCHEMA_INFO,
    version: CLI_VERSION,
    locales: [...SUPPORTED_LOCALES],
    tones: [...TONES],
    themes: [...THEMES],
    blocks: { ...BLOCK_SCHEMAS },
  };
}

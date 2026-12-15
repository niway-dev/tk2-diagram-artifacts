import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { HELP_TEXT } from "./args.ts";
import { runDoctor } from "./commands/doctor.ts";
import { runGrid } from "./commands/grid.ts";
import { runInit } from "./commands/init.ts";
import { runRender } from "./commands/render.ts";
import { runSchema } from "./commands/schema.ts";
import { runSkills } from "./commands/skills.ts";
import { runValidate } from "./commands/validate.ts";
import { CLI_VERSION, CliError, formatError } from "./formats.ts";

export async function runCli(argv: string[]): Promise<number> {
  try {
    if (argv.length === 0) {
      process.stdout.write(`${HELP_TEXT.root}\n`);
      return 0;
    }

    const [cmd, ...rest] = argv;

    if (cmd === "-h" || cmd === "--help") {
      process.stdout.write(`${HELP_TEXT.root}\n`);
      return 0;
    }

    if (cmd === "help") {
      const topic = rest[0] ?? "root";
      const text = HELP_TEXT[topic];
      if (!text) {
        throw new CliError("UNKNOWN_COMMAND", `Unknown command "${topic}"`, 2, [
          {
            path: "command",
            message: `unknown command "${topic}"`,
            hint: "use one of: render, grid, validate, schema, skills, init, doctor",
          },
        ]);
      }
      process.stdout.write(`${text}\n`);
      return 0;
    }

    if (cmd === "-v" || cmd === "--version") {
      process.stdout.write(`tk2 ${CLI_VERSION}\n`);
      return 0;
    }

    let result: unknown;
    switch (cmd) {
      case "render":
        result = await runRender(rest);
        break;
      case "grid":
        result = await runGrid(rest);
        break;
      case "validate":
        result = await runValidate(rest);
        break;
      case "schema":
        result = runSchema(rest);
        break;
      case "skills":
        result = runSkills(rest);
        break;
      case "init":
        result = runInit(rest);
        break;
      case "doctor":
        result = runDoctor(rest);
        break;
      default:
        throw new CliError("UNKNOWN_COMMAND", `Unknown command "${cmd}"`, 2, [
          {
            path: "command",
            message: `unknown command "${cmd}"`,
            hint: "use one of: render, grid, validate, schema, skills, init, doctor",
          },
        ]);
    }

    if (typeof result === "string") {
      process.stdout.write(`${result}\n`);
    } else if (result !== null && result !== undefined) {
      process.stdout.write(`${JSON.stringify(result)}\n`);
    }
    return 0;
  } catch (err) {
    const { payload, exitCode } = formatError(err);
    process.stderr.write(`${JSON.stringify(payload)}\n`);
    return exitCode;
  }
}

// Auto-run only when this file is the entry point. bin/tk2.js imports runCli
// itself, so process.argv[1] is the launcher there and nothing runs twice.
const isMain =
  typeof import.meta.main === "boolean"
    ? import.meta.main
    : process.argv[1] !== undefined && resolve(process.argv[1]) === fileURLToPath(import.meta.url);

if (isMain) {
  const code = await runCli(process.argv.slice(2));
  process.exit(code);
}

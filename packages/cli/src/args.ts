import { CliError } from "./formats.ts";

export interface FlagSpec {
  type: "boolean" | "string";
  short?: string;
}

export interface ParsedArgs {
  flags: Record<string, string | boolean>;
  positionals: string[];
}

export function parseFlags(argv: string[], spec: Record<string, FlagSpec>): ParsedArgs {
  const shortToLong = new Map<string, string>();
  for (const [name, cfg] of Object.entries(spec)) {
    if (cfg.short) {
      shortToLong.set(cfg.short, name);
    }
  }

  const flags: Record<string, string | boolean> = {};
  const positionals: string[] = [];
  let stopFlags = false;

  for (let i = 0; i < argv.length; i++) {
    const token = argv[i]!;

    if (stopFlags) {
      positionals.push(token);
      continue;
    }

    if (token === "--") {
      stopFlags = true;
      continue;
    }

    // Bare "-" is a positional (stdin), never a flag.
    if (token === "-" || !token.startsWith("-")) {
      positionals.push(token);
      continue;
    }

    if (token.startsWith("--")) {
      const eqIdx = token.indexOf("=");
      const name = eqIdx === -1 ? token.slice(2) : token.slice(2, eqIdx);
      const inlineVal = eqIdx === -1 ? undefined : token.slice(eqIdx + 1);

      const cfg = spec[name];
      if (!cfg) {
        throw new CliError("UNKNOWN_FLAG", `Unknown flag "--${name}"`, 2, [
          { path: `flag:--${name}`, message: "unrecognized option", hint: "run with --help" },
        ]);
      }

      if (cfg.type === "boolean") {
        if (inlineVal !== undefined) {
          throw new CliError("INVALID_ARGUMENT", `Flag "--${name}" does not accept a value`, 2);
        }
        flags[name] = true;
      } else {
        if (inlineVal !== undefined) {
          flags[name] = inlineVal;
        } else {
          const next = argv[i + 1];
          if (next === undefined) {
            throw new CliError("MISSING_FLAG_VALUE", `Flag "--${name}" requires a value`, 2, [
              { path: `flag:--${name}`, message: "missing value" },
            ]);
          }
          flags[name] = next;
          i++;
        }
      }
      continue;
    }

    // Short flag: -o, -f, -t, -l, -h, -v
    const shortName = token.slice(1);
    const longName = shortToLong.get(shortName);
    if (!longName) {
      throw new CliError("UNKNOWN_FLAG", `Unknown flag "${token}"`, 2, [
        { path: `flag:${token}`, message: "unrecognized short option", hint: "run with --help" },
      ]);
    }
    const cfg = spec[longName]!;
    if (cfg.type === "boolean") {
      flags[longName] = true;
    } else {
      const next = argv[i + 1];
      if (next === undefined) {
        throw new CliError("MISSING_FLAG_VALUE", `Flag "${token}" requires a value`, 2, [
          { path: `flag:${token}`, message: "missing value" },
        ]);
      }
      flags[longName] = next;
      i++;
    }
  }

  return { flags, positionals };
}

export const HELP_TEXT: Record<string, string> = {
  root: `tk2 — agent-first CLI for compiling YAML specs into fast visual artifacts

Usage:
  tk2 <command> [options]

Commands:
  render <input|->    Compile a YAML/JSON spec or .mmd diagram to HTML or SVG
  grid <image>        Overlay a 0–100% coordinate ruler on an image and report W×H px
  validate <input|->  Validate a spec and return structured JSON diagnostics
  schema [blockKind]  Output the versioned tk2.schema/1 spec reference
  skills install      Install the /tk2 agent skill globally (or into a project)
  init                (Optional) Insert a tk2 pointer block into a repo AGENTS.md
  doctor              Verify runtime, Pele SVG renderer, skill, and PATH

Global options:
  -h, --help          Show help for tk2 or a subcommand
  -v, --version       Print CLI version

Per-command options worth knowing:
  --open              (render, grid) Open the written file in the default browser/app;
                      implies --standalone for html. Spawns the OS opener only when passed.

Contract:
  Stdout emits one versioned JSON object per command (except 'render -o -').
  Errors emit tk2.error/1 JSON to stderr (exit 2: usage/validation, exit 1: IO/engine).`,

  render: `Usage:
  tk2 render <input.yaml|input.mmd|-> [options]

Options:
  -o, --output <path|->     Output file path, or '-' to stream raw HTML/SVG to stdout
  -f, --format <html|svg>   Output format (default: html, or svg when -o ends in .svg)
  -t, --theme <auto|light|dark>  Theme override (default: spec theme or auto)
  -l, --lang <lang>         UI chrome locale (en, es, pt, fr)
  --standalone              Include standalone page header and Light/Dark theme toggle
  --open                    Open the written file in the default app/browser (open, xdg-open,
                            or start). Implies --standalone for html. A failed opener never
                            fails the render: see "opened"/"openError" in the JSON result
  -h, --help                Show this help message`,

  grid: `Usage:
  tk2 grid <image-path> [options]

Overlay a labeled 10x10 (0–100%) coordinate ruler on a screenshot and return its
pixel dimensions in tk2.grid-result/1 JSON for exact annotate placement.

Options:
  -o, --output <path|->         Output HTML file path, or '-' to stream to stdout
  -t, --theme <auto|light|dark> Theme override (default: auto)
  --standalone                  Include standalone page header and Light/Dark toggle
  --open                        Open the written file in the default browser; implies
                                --standalone. A failed opener never fails the command
  -h, --help                    Show this help message`,

  validate: `Usage:
  tk2 validate <input.yaml|->

Options:
  -h, --help                Show this help message`,

  schema: `Usage:
  tk2 schema [blockKind]

Options:
  -h, --help                Show this help message`,

  skills: `Usage:
  tk2 skills install [--global | --project <dir>] [--copy | --symlink]

Options:
  --global                  Install globally into ~/.agents/skills/tk2 and ~/.claude/skills/tk2 (default)
  --project <dir>           Install into <dir>/.claude/skills/tk2
  --copy                    Copy skill files (default)
  --symlink                 Symlink directly to the repository skills/tk2 directory
  -h, --help                Show this help message`,

  init: `Usage:
  tk2 init [--file <path>]

Options:
  --file <path>             Target markdown file (default: ./AGENTS.md)
  -h, --help                Show this help message`,

  doctor: `Usage:
  tk2 doctor

Options:
  -h, --help                Show this help message`,
};

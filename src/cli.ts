#!/usr/bin/env bun
import { randomBytes } from "node:crypto";
import { mkdirSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, extname, resolve } from "node:path";
import { renderStandaloneSvg } from "./pele.ts";
import { renderArtifactHtml, renderArtifactSvg } from "./render.ts";
import { parseAndValidateSpec, SpecValidationError, type ThemeMode } from "./schema.ts";

const VERSION = "0.1.0";

const HELP = `tk2 ${VERSION} — Local-first diagram & visual artifact compiler (Pele + Calma)

Usage:
  tk2 render <input.yaml|input.mmd|-> [options]
  tk2 validate <input.yaml|->
  tk2 schema
  tk2 --help | --version

Render options:
  -o, --out <path|->        Output file path (default: auto temp file; '-' prints to stdout)
  -f, --format <html|svg>   Output format (default: html)
  -t, --theme <auto|light|dark>  Theme mode (default: auto)
  --standalone              Wrap HTML as a full page with background & Light/Dark toggle

Examples:
  tk2 render brief.yaml
  tk2 render - -o /tmp/brief.html << 'EOF'
    title: "Sync offline"
    blocks:
      - kind: diagram
        source: "flowchart LR\\n A[Client] --> B[CRDT]"
  EOF
  tk2 render flow.mmd --format svg -o flow.svg
`;

const SCHEMA_CHEATSHEET = `tk2 YAML blocks:
  Root: title (required), subtitle?, eyebrow?, theme? (auto|light|dark), blocks[], caveat?
  1. kpis:      items: [{ label, value, note?, badge?, tone? }]
  2. diagram:   source (Mermaid/Pele), highlight?: [ids], good?: [ids], warn?: [ids], dashed?: [ids], caption?
  3. grid:      columns? (2|3|4), items: [{ title, body?, badge?, tone?, meta?, tags? }], unchanged?: [str]
  4. layers:    layers: [{ name, description?, badge?, tone?, items?: [str] }]
  5. compare:   columns: [{ title, subtitle?, badge?, tone?, recommended?, items: ["+ pro", "- con"] }]
  6. table:     markdown: "| Col | ... |" (supports [ok:x] [warn:x] [accent:x] [muted:x]), highlightCol?, highlightRows?, rowTones?
                OR columns: [str | { label, align?, highlight? }], rows: [[cell] | { cells, highlight?, tone? }]
  7. metrics:   title?, hint?, max?, style? (solid|ruler), items?: [{ label, value?, display?, highlight?, tone?, segments?: [{ value, label?, tone? }] }], groups?: [...]
  8. callout:   title, body, tone? (accent|good|warn|muted), badge?
  9. copybox:   title?, prose?, content
 10. decision:  title?, question, badge?, options?: [str | { label, detail?, recommended? }], deliverables?: [str]
 11. steps:     layout? (horizontal|vertical), items: [{ title, detail?, badge?, tone? }]
 12. wireframe: columns? (2|3), zones: [{ label, note?, span?, undecided?, items? }]
  Tones: neutral | accent | good | warn | muted
`;

async function readInput(target: string): Promise<string> {
  if (target === "-") {
    return await new Response(Bun.stdin.stream()).text();
  }
  const file = Bun.file(target);
  if (!(await file.exists())) {
    throw new Error(`Input file not found: ${target}`);
  }
  return await file.text();
}

function defaultOutPath(ext: "html" | "svg"): string {
  const stamp = Date.now().toString(36);
  const rand = randomBytes(3).toString("hex");
  return resolve(tmpdir(), `tk2-${stamp}-${rand}.${ext}`);
}

interface RenderFlags {
  input: string;
  out?: string;
  format: "html" | "svg";
  theme: ThemeMode;
  standalone: boolean;
}

function parseRenderArgs(args: string[]): RenderFlags {
  let input: string | undefined;
  let out: string | undefined;
  let format: "html" | "svg" = "html";
  let theme: ThemeMode = "auto";
  let standalone = false;

  for (let i = 0; i < args.length; i++) {
    const arg = args[i]!;
    if (arg === "-o" || arg === "--out") {
      out = args[++i];
      if (!out) throw new Error(`Missing value for ${arg}`);
    } else if (arg === "-f" || arg === "--format") {
      const v = args[++i];
      if (v !== "html" && v !== "svg") throw new Error(`Invalid format "${v}". Use html or svg.`);
      format = v;
    } else if (arg === "-t" || arg === "--theme") {
      const v = args[++i];
      if (v !== "auto" && v !== "light" && v !== "dark") {
        throw new Error(`Invalid theme "${v}". Use auto, light, or dark.`);
      }
      theme = v;
    } else if (arg === "--standalone") {
      standalone = true;
    } else if (arg.startsWith("-") && arg !== "-") {
      throw new Error(`Unknown option: ${arg}`);
    } else if (!input) {
      input = arg;
    } else {
      throw new Error(`Unexpected extra argument: ${arg}`);
    }
  }

  if (!input) {
    throw new Error("Missing input file path (or '-' to read from stdin).");
  }

  return { input, out, format, theme, standalone };
}

export async function runCli(argv: string[]): Promise<number> {
  const [cmd, ...rest] = argv;

  if (!cmd || cmd === "-h" || cmd === "--help" || cmd === "help") {
    process.stdout.write(HELP);
    return 0;
  }

  if (cmd === "-v" || cmd === "--version" || cmd === "version") {
    process.stdout.write(`tk2 ${VERSION}\n`);
    return 0;
  }

  if (cmd === "schema") {
    process.stdout.write(SCHEMA_CHEATSHEET);
    return 0;
  }

  try {
    if (cmd === "validate") {
      const target = rest[0];
      if (!target) throw new Error("Usage: tk2 validate <input.yaml|->");
      const raw = await readInput(target);
      const spec = parseAndValidateSpec(raw);
      process.stdout.write(
        JSON.stringify({ ok: true, title: spec.title, blocks: spec.blocks.length }) + "\n"
      );
      return 0;
    }

    if (cmd === "render") {
      const flags = parseRenderArgs(rest);
      const raw = await readInput(flags.input);
      const ext = flags.input !== "-" ? extname(flags.input).toLowerCase() : "";
      const isRawMermaid = ext === ".mmd" || ext === ".mermaid";

      let content: string;
      let blocks = 1;
      let diagrams = 1;

      if (flags.format === "svg") {
        const svgTheme = flags.theme === "dark" ? "dark" : "light";
        if (isRawMermaid) {
          content = renderStandaloneSvg(raw, svgTheme);
        } else {
          const spec = parseAndValidateSpec(raw);
          blocks = spec.blocks.length;
          content = renderArtifactSvg(spec, svgTheme);
        }
      } else {
        const spec = isRawMermaid
          ? { title: "Diagram", blocks: [{ kind: "diagram" as const, source: raw }] }
          : parseAndValidateSpec(raw);
        const result = renderArtifactHtml(spec, {
          theme: flags.theme,
          standalone: flags.standalone,
        });
        content = result.html;
        blocks = result.blocks;
        diagrams = result.diagrams;
      }

      if (flags.out === "-") {
        process.stdout.write(content);
        return 0;
      }

      const outPath = flags.out ? resolve(flags.out) : defaultOutPath(flags.format);
      mkdirSync(dirname(outPath), { recursive: true });
      writeFileSync(outPath, content, "utf8");

      process.stdout.write(
        JSON.stringify({
          path: outPath,
          format: flags.format,
          blocks,
          diagrams,
          bytes: Buffer.byteLength(content, "utf8"),
        }) + "\n"
      );
      return 0;
    }

    throw new Error(`Unknown command "${cmd}". Run 'tk2 --help'.`);
  } catch (err) {
    if (err instanceof SpecValidationError) {
      process.stderr.write(`${err.message}\n`);
      return 2;
    }
    const msg = err instanceof Error ? err.message : String(err);
    process.stderr.write(`tk2 error: ${msg}\n`);
    return 1;
  }
}

if (import.meta.main) {
  const code = await runCli(process.argv.slice(2));
  process.exit(code);
}

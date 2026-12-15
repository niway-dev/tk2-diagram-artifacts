import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { basename, dirname, extname, join, resolve } from "node:path";
import { renderArtifactHtml, type ArtifactSpec, type ThemeMode } from "@tk2/core";
import { HELP_TEXT, parseFlags } from "../args.ts";
import { CliError, SCHEMA_GRID_RESULT, THEMES, type GridResult } from "../formats.ts";
import { MIME_BY_EXT, readImageDimensions } from "../image-size.ts";
import { fileUrl, openFile } from "../open.ts";

function slugify(input: string): string {
  const cleaned = input
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 48);
  return cleaned || "grid";
}

export async function runGrid(argv: string[]): Promise<GridResult | null | string> {
  const parsed = parseFlags(argv, {
    output: { type: "string", short: "o" },
    theme: { type: "string", short: "t" },
    standalone: { type: "boolean" },
    open: { type: "boolean" },
    help: { type: "boolean", short: "h" },
  });

  if (parsed.flags.help) {
    return HELP_TEXT.grid!;
  }

  if (parsed.positionals.length === 0) {
    throw new CliError("MISSING_ARGUMENT", "Missing required image file path", 2, [
      {
        path: "image",
        message: "required positional argument",
        hint: "pass a local image path, e.g. tk2 grid ./screenshot.png",
      },
    ]);
  }
  if (parsed.positionals.length > 1) {
    throw new CliError(
      "EXTRA_ARGUMENTS",
      `Unexpected extra arguments: ${parsed.positionals.slice(1).join(" ")}`,
      2,
    );
  }

  const imagePath = resolve(parsed.positionals[0]!);
  const outputFlag = typeof parsed.flags.output === "string" ? parsed.flags.output : undefined;
  const themeFlag = typeof parsed.flags.theme === "string" ? parsed.flags.theme : undefined;
  const open = parsed.flags.open === true;
  // --open implies --standalone: a bare embed fragment is a poor page to open.
  const standalone = parsed.flags.standalone === true || open;

  if (open && outputFlag === "-") {
    throw new CliError("INVALID_ARGUMENT", "--open cannot be combined with -o - (stdout)", 2, [
      {
        path: "flag:--open",
        message: "nothing is written to disk, so there is no file to open",
        hint: "drop --open, or pass a file path (or no -o) so tk2 can open the written file",
      },
    ]);
  }

  let theme: ThemeMode = "auto";
  if (themeFlag !== undefined) {
    if (!(THEMES as readonly string[]).includes(themeFlag)) {
      throw new CliError("INVALID_ARGUMENT", `Invalid theme "${themeFlag}"`, 2, [
        {
          path: "flag:--theme",
          message: `invalid theme "${themeFlag}"`,
          hint: "use auto, light, or dark",
        },
      ]);
    }
    theme = themeFlag as ThemeMode;
  }

  let bytes: Buffer;
  try {
    bytes = readFileSync(imagePath);
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    throw new CliError("IO_READ_ERROR", `Failed to read image "${imagePath}": ${msg}`, 1);
  }

  const ext = extname(imagePath).toLowerCase();
  const mime = MIME_BY_EXT[ext] ?? "image/png";
  const dims = readImageDimensions(bytes, ext);
  const dataUri = `data:${mime};base64,${bytes.toString("base64")}`;
  const name = basename(imagePath);

  const spec: ArtifactSpec = {
    eyebrow: "tk2 · coordinate grid",
    title: name,
    subtitle: dims
      ? `Read x, y, w, h directly in 0–100% (or pass unit: px with ${dims.width}×${dims.height} px).`
      : "Read x, y, w, h directly off the 0–100% coordinate ruler.",
    theme,
    blocks: [
      {
        kind: "annotate",
        title: "Reference grid",
        src: dataUri,
        imageWidth: dims?.width,
        imageHeight: dims?.height,
        grid: true,
        marks: [],
      },
    ],
  };

  const rendered = renderArtifactHtml(spec, { theme, standalone }).html;

  if (outputFlag === "-") {
    process.stdout.write(rendered);
    return null;
  }

  const outPath = outputFlag
    ? resolve(outputFlag)
    : join(
        tmpdir(),
        "tk2",
        `grid-${slugify(basename(imagePath, ext))}-${createHash("sha256").update(rendered).digest("hex").slice(0, 8)}.html`,
      );

  try {
    mkdirSync(dirname(outPath), { recursive: true });
    writeFileSync(outPath, rendered, "utf8");
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    throw new CliError("IO_WRITE_ERROR", `Failed to write output "${outPath}": ${msg}`, 1);
  }

  const openOutcome = open ? await openFile(outPath) : undefined;

  return {
    schema: SCHEMA_GRID_RESULT,
    ok: true,
    path: outPath,
    url: fileUrl(outPath),
    width: dims?.width ?? null,
    height: dims?.height ?? null,
    bytes: Buffer.byteLength(rendered, "utf8"),
    ...openOutcome,
  };
}

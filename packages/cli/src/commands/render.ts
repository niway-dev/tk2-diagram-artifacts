import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { basename, dirname, extname, isAbsolute, join, resolve } from "node:path";
import {
  parseAndValidateSpec,
  renderArtifactHtml,
  renderArtifactSvg,
  renderStandaloneSvg,
  type ArtifactSpec,
  type ThemeMode,
} from "@tk2/core";
import { HELP_TEXT, parseFlags } from "../args.ts";
import { CliError, SCHEMA_RENDER_RESULT, THEMES, type RenderResult } from "../formats.ts";
import { MIME_BY_EXT, readImageDimensions } from "../image-size.ts";
import { readInputText } from "../io.ts";
import { fileUrl, openFile } from "../open.ts";

function slugify(input: string): string {
  const cleaned = input
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 48);
  return cleaned || "artifact";
}

function isMermaidPath(inputPath: string): boolean {
  if (inputPath === "-") return false;
  const ext = extname(inputPath).toLowerCase();
  return ext === ".mmd" || ext === ".mermaid";
}

function isRemoteOrDataUri(src: string): boolean {
  return /^(?:https?:|data:)/i.test(src.trim());
}

function inlineAnnotateImages(spec: ArtifactSpec, inputPath: string): ArtifactSpec {
  const baseDir = inputPath === "-" ? process.cwd() : dirname(resolve(inputPath));
  let mutated = false;
  const blocks = spec.blocks.map((block, idx) => {
    if (block.kind !== "annotate") {
      return block;
    }
    if (isRemoteOrDataUri(block.src)) {
      if (block.unit === "px" && (!block.imageWidth || !block.imageHeight)) {
        throw new CliError(
          "SPEC_VALIDATION_ERROR",
          `blocks[${idx}] uses unit: px with a remote/data URI without imageWidth and imageHeight`,
          2,
          [
            {
              path: `blocks[${idx}].unit`,
              message: "unit: px requires imageWidth and imageHeight when src is not a local file",
              hint: "pass imageWidth & imageHeight, pass a local image path, or use unit: percent",
            },
          ],
        );
      }
      return block;
    }
    const rawPath = block.src.trim();
    const resolved = isAbsolute(rawPath) ? rawPath : resolve(baseDir, rawPath);
    const ext = extname(resolved).toLowerCase();
    const mime = MIME_BY_EXT[ext] ?? "image/png";
    let bytes: Buffer;
    try {
      bytes = readFileSync(resolved);
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      throw new CliError(
        "IO_READ_ERROR",
        `Failed to read annotate image "${rawPath}" (resolved to "${resolved}"): ${msg}`,
        1,
        [
          {
            path: `blocks[${idx}].src`,
            message: `image file not readable: ${resolved}`,
            hint: "pass an existing local image path, https:// URL, or data:image/... URI",
          },
        ],
      );
    }
    const dims = readImageDimensions(bytes, ext);
    const imageWidth = block.imageWidth ?? dims?.width;
    const imageHeight = block.imageHeight ?? dims?.height;
    if (block.unit === "px" && (!imageWidth || !imageHeight)) {
      throw new CliError(
        "SPEC_VALIDATION_ERROR",
        `Could not detect image dimensions for "${rawPath}" while unit: px is set`,
        2,
        [
          {
            path: `blocks[${idx}].unit`,
            message: "imageWidth and imageHeight could not be read from file header",
            hint: "set imageWidth and imageHeight explicitly or use unit: percent",
          },
        ],
      );
    }
    mutated = true;
    return {
      ...block,
      src: `data:${mime};base64,${bytes.toString("base64")}`,
      ...(imageWidth ? { imageWidth } : {}),
      ...(imageHeight ? { imageHeight } : {}),
    };
  });
  return mutated ? { ...spec, blocks } : spec;
}

export async function runRender(argv: string[]): Promise<RenderResult | null | string> {
  const parsed = parseFlags(argv, {
    output: { type: "string", short: "o" },
    format: { type: "string", short: "f" },
    theme: { type: "string", short: "t" },
    lang: { type: "string", short: "l" },
    standalone: { type: "boolean" },
    open: { type: "boolean" },
    help: { type: "boolean", short: "h" },
  });

  if (parsed.flags.help) {
    return HELP_TEXT.render!;
  }

  if (parsed.positionals.length === 0) {
    throw new CliError("MISSING_ARGUMENT", "Missing required input path or '-'", 2, [
      {
        path: "input",
        message: "required positional argument",
        hint: "pass a .yaml/.mmd path or '-'",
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

  const inputPath = parsed.positionals[0]!;
  const outputFlag = typeof parsed.flags.output === "string" ? parsed.flags.output : undefined;
  const formatFlag = typeof parsed.flags.format === "string" ? parsed.flags.format : undefined;
  const themeFlag = typeof parsed.flags.theme === "string" ? parsed.flags.theme : undefined;
  const langFlag = typeof parsed.flags.lang === "string" ? parsed.flags.lang : undefined;
  const open = parsed.flags.open === true;

  if (open && outputFlag === "-") {
    throw new CliError("INVALID_ARGUMENT", "--open cannot be combined with -o - (stdout)", 2, [
      {
        path: "flag:--open",
        message: "nothing is written to disk, so there is no file to open",
        hint: "drop --open, or pass a file path (or no -o) so tk2 can open the written file",
      },
    ]);
  }

  let format: "html" | "svg";
  if (formatFlag !== undefined) {
    if (formatFlag !== "html" && formatFlag !== "svg") {
      throw new CliError("INVALID_ARGUMENT", `Invalid format "${formatFlag}"`, 2, [
        {
          path: "flag:--format",
          message: `invalid format "${formatFlag}"`,
          hint: "use html or svg",
        },
      ]);
    }
    format = formatFlag;
  } else if (outputFlag && outputFlag !== "-" && outputFlag.toLowerCase().endsWith(".svg")) {
    format = "svg";
  } else {
    format = "html";
  }

  // --open implies --standalone for html: a bare embed fragment is a poor page to open.
  const standalone = parsed.flags.standalone === true || (open && format === "html");

  let themeOverride: ThemeMode | undefined;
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
    themeOverride = themeFlag as ThemeMode;
  }

  const raw = await readInputText(inputPath);

  let rendered: string;
  let effectiveTheme: ThemeMode;
  let effectiveLang: string;
  let blockCount: number;
  let diagramCount: number;
  let titleForSlug: string;

  if (isMermaidPath(inputPath)) {
    const trimmed = raw.trim();
    if (!trimmed) {
      throw new CliError("SPEC_VALIDATION_ERROR", "Input Mermaid file is empty", 2, [
        { path: "$", message: "input is empty" },
      ]);
    }
    titleForSlug = basename(inputPath, extname(inputPath)) || "diagram";
    effectiveLang = langFlag ?? "en";

    if (format === "svg") {
      effectiveTheme = themeOverride ?? "light";
      const svgTheme = effectiveTheme === "dark" ? "dark" : "light";
      rendered = renderStandaloneSvg(trimmed, svgTheme);
      blockCount = 1;
      diagramCount = 1;
    } else {
      effectiveTheme = themeOverride ?? "auto";
      const spec: ArtifactSpec = {
        title: titleForSlug,
        lang: effectiveLang,
        theme: effectiveTheme,
        blocks: [{ kind: "diagram", source: trimmed }],
      };
      const res = renderArtifactHtml(spec, {
        theme: effectiveTheme,
        standalone,
        lang: effectiveLang,
      });
      rendered = res.html;
      blockCount = res.blocks;
      diagramCount = res.diagrams;
      effectiveLang = res.lang;
    }
  } else {
    const parsedSpec = parseAndValidateSpec(raw);
    const spec = format === "html" ? inlineAnnotateImages(parsedSpec, inputPath) : parsedSpec;
    titleForSlug = spec.title;
    effectiveTheme = themeOverride ?? spec.theme ?? "auto";
    effectiveLang = langFlag ?? spec.lang ?? "en";

    if (format === "svg") {
      const svgTheme = effectiveTheme === "dark" ? "dark" : "light";
      rendered = renderArtifactSvg(spec, svgTheme);
      blockCount = spec.blocks.length;
      diagramCount = spec.blocks.filter((b) => b.kind === "diagram").length;
    } else {
      const res = renderArtifactHtml(spec, {
        theme: effectiveTheme,
        standalone,
        lang: effectiveLang,
      });
      rendered = res.html;
      blockCount = res.blocks;
      diagramCount = res.diagrams;
      effectiveLang = res.lang;
    }
  }

  if (outputFlag === "-") {
    process.stdout.write(rendered);
    return null;
  }

  let outPath: string;
  if (outputFlag) {
    outPath = resolve(outputFlag);
  } else {
    const hash = createHash("sha256").update(rendered).digest("hex").slice(0, 8);
    const slug = slugify(titleForSlug);
    outPath = join(tmpdir(), "tk2", `${slug}-${hash}.${format}`);
  }

  try {
    mkdirSync(dirname(outPath), { recursive: true });
    writeFileSync(outPath, rendered, "utf8");
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    throw new CliError("IO_WRITE_ERROR", `Failed to write output "${outPath}": ${msg}`, 1);
  }

  const openOutcome = open ? await openFile(outPath) : undefined;

  return {
    schema: SCHEMA_RENDER_RESULT,
    ok: true,
    path: outPath,
    url: fileUrl(outPath),
    format,
    theme: effectiveTheme,
    lang: effectiveLang,
    blocks: blockCount,
    diagrams: diagramCount,
    bytes: Buffer.byteLength(rendered, "utf8"),
    ...openOutcome,
  };
}

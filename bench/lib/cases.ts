import { readdirSync, readFileSync } from "node:fs";
import { basename, join, resolve } from "node:path";
import type { BenchCase } from "./types.ts";

interface RawCaseFrontmatter {
  id?: string;
  title?: string;
  category?: string;
  expect_artifact?: boolean;
  prompt_instruction?: string;
}

export function parseCaseMarkdown(raw: string, filePath: string): BenchCase {
  const match = raw.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n([\s\S]*)$/);
  let meta: RawCaseFrontmatter = {};
  let body = raw.trim();

  if (match) {
    const frontmatterYaml = match[1] ?? "";
    body = (match[2] ?? "").trim();
    const parsed = Bun.YAML.parse(frontmatterYaml);
    if (parsed && typeof parsed === "object") {
      meta = parsed as RawCaseFrontmatter;
    }
  }

  const fallbackId = basename(filePath, ".md");
  const id = typeof meta.id === "string" && meta.id.trim() ? meta.id.trim() : fallbackId;
  const title = typeof meta.title === "string" && meta.title.trim() ? meta.title.trim() : id;
  const category =
    typeof meta.category === "string" && meta.category.trim() ? meta.category.trim() : "general";
  const expectArtifact = typeof meta.expect_artifact === "boolean" ? meta.expect_artifact : true;
  const promptInstruction =
    typeof meta.prompt_instruction === "string" && meta.prompt_instruction.trim()
      ? meta.prompt_instruction.trim()
      : "Synthesize the following input clearly for the reader.";

  const wordCount = body ? body.split(/\s+/).filter(Boolean).length : 0;

  return {
    id,
    title,
    category,
    expectArtifact,
    promptInstruction,
    body,
    filePath: resolve(filePath),
    wordCount,
  };
}

export function loadBenchCases(casesDir: string): BenchCase[] {
  const absDir = resolve(casesDir);
  const files = readdirSync(absDir)
    .filter((f) => f.endsWith(".md"))
    .sort();

  return files.map((file) => {
    const fullPath = join(absDir, file);
    const raw = readFileSync(fullPath, "utf8");
    return parseCaseMarkdown(raw, fullPath);
  });
}

export function selectCases(allCases: BenchCase[], filter: string[]): BenchCase[] {
  if (filter.length === 0) return allCases;
  const lowered = filter.map((f) => f.toLowerCase().trim()).filter(Boolean);
  if (lowered.length === 0 || lowered.includes("all")) return allCases;
  return allCases.filter((c) => {
    const idLower = c.id.toLowerCase();
    return lowered.some((needle) => idLower === needle || idLower.startsWith(needle));
  });
}

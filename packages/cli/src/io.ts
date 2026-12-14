import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { CliError } from "./formats.ts";

async function readStdin(): Promise<string> {
  const chunks: Buffer[] = [];
  for await (const chunk of process.stdin) {
    chunks.push(typeof chunk === "string" ? Buffer.from(chunk) : chunk);
  }
  return Buffer.concat(chunks).toString("utf8");
}

export async function readInputText(inputPath: string): Promise<string> {
  if (inputPath === "-") {
    return await readStdin();
  }

  const absPath = resolve(inputPath);
  if (!existsSync(absPath)) {
    throw new CliError("INPUT_NOT_FOUND", `Input file not found: ${inputPath}`, 1);
  }

  try {
    return readFileSync(absPath, "utf8");
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    throw new CliError("IO_READ_ERROR", `Failed to read input "${inputPath}": ${msg}`, 1);
  }
}

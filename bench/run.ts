#!/usr/bin/env bun
import {
  chmodSync,
  existsSync,
  mkdirSync,
  readFileSync,
  statSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { homedir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { loadBenchCases, selectCases } from "./lib/cases.ts";
import { findChromiumBinary } from "./lib/cdp.ts";
import { parseAgentOutput } from "./lib/parsers.ts";
import { computeCostBreakdown, estimateTokens } from "./lib/pricing.ts";
import type {
  AgentTarget,
  BenchCase,
  BenchMode,
  BenchRunResult,
  BenchSuiteOutput,
} from "./lib/types.ts";
import { verifyArtifactHtml } from "./verify-visual.ts";

const __dirname = dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = resolve(__dirname, "..");
const CASES_DIR = join(__dirname, "cases");
const SKILL_PATH = join(REPO_ROOT, "skills", "tk2", "SKILL.md");

export interface TargetSpec {
  agent: AgentTarget;
  modelOverride?: string;
}

export interface RunnerOptions {
  targets: TargetSpec[];
  caseFilters: string[];
  modes: BenchMode[];
  outDir: string;
  dryRun: boolean;
  timeoutSec: number;
  skipVisual: boolean;
  isolated: boolean;
  compileReport: boolean;
}

function parseTargetSpec(raw: string): TargetSpec {
  const [agentPart, ...rest] = raw.trim().split(":");
  const lower = (agentPart ?? "").toLowerCase();
  const modelOverride = rest.length > 0 ? rest.join(":").trim() || undefined : undefined;

  if (lower === "claude" || lower === "codex" || lower === "neon") {
    return { agent: lower, modelOverride };
  }
  if (lower === "gemini" || lower === "agy") {
    return {
      agent: "neon",
      modelOverride: modelOverride ?? (lower === "gemini" ? "gemini-4-neon" : undefined),
    };
  }
  throw new Error(
    `Unknown model target "${raw}". Use claude, codex, neon (or agent:model such as claude:sonnet, codex:gpt-5.3-codex, neon:gemini-4-neon).`,
  );
}

function printHelp(): void {
  console.log(`tk2 Benchmark & Metrics Harness (Baseline vs tk2)

Usage:
  bun run bench/run.ts [options]

Options:
  --model <list>      Comma-separated or repeatable targets: claude, codex, neon, all
                      Optional model suffix: claude:sonnet, codex:gpt-5.3-codex, neon:gemini-4-neon
                      (default: all)
  --case <list>       Comma-separated or repeatable case IDs or prefixes (e.g. 01,05)
                      (default: all 5 cases in bench/cases/)
  --mode <mode>       baseline | tk2 | both (default: both)
  --out <dir>         Output directory for results & artifacts (default: bench/results/<timestamp>)
  --timeout <sec>     Per-run timeout in seconds (default: 180)
  --dry-run           Print planned matrix, detected CLIs, and prompt sizes without invoking models
  --no-visual         Skip Chromium/static visual verification on generated HTML artifacts
  --full-env          Run CLIs with full user config/hooks/MCPs instead of isolated A/B mode
  --report            Automatically run bench/report.ts after finishing
  -h, --help          Show this help
`);
}

export function parseCliArgs(argv: string[]): RunnerOptions {
  const modelArgs: string[] = [];
  const caseFilters: string[] = [];
  let modeRaw = "both";
  let outDir = "";
  let dryRun = false;
  let timeoutSec = 180;
  let skipVisual = false;
  let isolated = true;
  let compileReport = false;

  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i]!;
    const next = () => {
      const val = argv[++i];
      if (val === undefined) throw new Error(`Missing value for ${arg}`);
      return val;
    };

    if (arg === "-h" || arg === "--help") {
      printHelp();
      process.exit(0);
    } else if (arg === "--model" || arg === "-m") {
      modelArgs.push(...next().split(",").filter(Boolean));
    } else if (arg.startsWith("--model=")) {
      modelArgs.push(...arg.slice("--model=".length).split(",").filter(Boolean));
    } else if (arg === "--case" || arg === "-c") {
      caseFilters.push(...next().split(",").filter(Boolean));
    } else if (arg.startsWith("--case=")) {
      caseFilters.push(...arg.slice("--case=".length).split(",").filter(Boolean));
    } else if (arg === "--mode") {
      modeRaw = next();
    } else if (arg.startsWith("--mode=")) {
      modeRaw = arg.slice("--mode=".length);
    } else if (arg === "--out" || arg === "-o") {
      outDir = next();
    } else if (arg.startsWith("--out=")) {
      outDir = arg.slice("--out=".length);
    } else if (arg === "--timeout") {
      timeoutSec = Number(next());
      if (!Number.isFinite(timeoutSec) || timeoutSec <= 0) {
        throw new Error(`Invalid --timeout value`);
      }
    } else if (arg === "--dry-run") {
      dryRun = true;
    } else if (arg === "--no-visual") {
      skipVisual = true;
    } else if (arg === "--full-env") {
      isolated = false;
    } else if (arg === "--report") {
      compileReport = true;
    } else {
      throw new Error(`Unknown flag "${arg}". Run with --help for usage.`);
    }
  }

  let targets: TargetSpec[];
  if (modelArgs.length === 0 || modelArgs.some((m) => m.toLowerCase() === "all")) {
    targets = [{ agent: "claude" }, { agent: "codex" }, { agent: "neon" }];
  } else {
    targets = modelArgs.map(parseTargetSpec);
  }

  let modes: BenchMode[];
  if (modeRaw === "both") {
    modes = ["baseline", "tk2"];
  } else if (modeRaw === "baseline" || modeRaw === "tk2") {
    modes = [modeRaw];
  } else {
    throw new Error(`Invalid --mode "${modeRaw}". Use baseline, tk2, or both.`);
  }

  const stamp = new Date().toISOString().replace(/[:.]/g, "-").slice(0, 19);
  const resolvedOut = resolve(outDir || join(__dirname, "results", stamp));

  return {
    targets,
    caseFilters,
    modes,
    outDir: resolvedOut,
    dryRun,
    timeoutSec,
    skipVisual,
    isolated,
    compileReport,
  };
}

export function buildSystemPrompt(
  mode: BenchMode,
  artifactPath: string,
  skillText: string,
): string {
  if (mode === "baseline") {
    return [
      "You are an expert technical assistant.",
      "Read the user's request and raw notes carefully.",
      "When a visual artifact (metrics, comparison table, flow diagram, architecture brief, or incident blast-radius layout) genuinely makes the answer clearer than prose:",
      `- Hand-write a single self-contained, zero-CDN HTML file directly to: ${artifactPath} (do not invoke external artifact/diagram CLI generators such as tk2).`,
      "- Support both Light and Dark mode via `@media (prefers-color-scheme: dark)` with readable contrast in both themes.",
      "- Make the layout responsive at 728px desktop and 360px mobile with zero horizontal page overflow and zero clipped SVG text.",
      "- Keep your final text response concise, pointing to the written HTML path without repeating the full content.",
      "When the request is a simple lookup, single metric, yes/no question, or 2-number check where an HTML artifact adds clutter instead of clarity:",
      "- Do NOT create any HTML file. Reply directly in concise plain Markdown.",
    ].join("\n");
  }

  return [
    skillText.trim(),
    "",
    "---",
    "## Benchmark Delivery Target",
    `- If the Visual Decision Matrix above calls for an artifact, compile it with: \`tk2 render - --standalone -o ${artifactPath}\` (piping compact YAML to stdin).`,
    "- Inspect the returned JSON (`tk2.render-result/1`). If validation fails (exit code 2), read `issues[].path` and `hint` and fix in one retry.",
    "- If the Visual Decision Matrix says to stay in plain Markdown (simple lookup, single metric, yes/no, 2-number check), do NOT invoke `tk2` and do NOT write any HTML file—reply directly in concise plain Markdown.",
    "- In your final text reply, mention the output path if created and add only context not covered by the visual.",
  ].join("\n");
}

export function buildUserPrompt(benchCase: BenchCase): string {
  return `${benchCase.promptInstruction}\n\n---\n\n${benchCase.body}`;
}

function ensureTk2Shim(binDir: string): string {
  mkdirSync(binDir, { recursive: true });
  const shimPath = join(binDir, "tk2");
  const compiledBin = join(REPO_ROOT, "packages", "cli", "dist", "tk2");
  const cliEntry = join(REPO_ROOT, "packages", "cli", "src", "cli.ts");
  const bunBin = Bun.which("bun") ?? process.execPath;

  const script = existsSync(compiledBin)
    ? `#!/usr/bin/env bash\nexec "${compiledBin}" "$@"\n`
    : `#!/usr/bin/env bash\nexec "${bunBin}" run "${cliEntry}" "$@"\n`;

  writeFileSync(shimPath, script, "utf8");
  chmodSync(shimPath, 0o755);
  return binDir;
}

function detectCliAvailability(): Record<
  AgentTarget,
  { available: boolean; bin: string | null; note: string }
> {
  const claudeBin = Bun.which("claude");
  const codexBin = Bun.which("codex");
  const agyBin = Bun.which("agy");
  const geminiBin = Bun.which("gemini");

  let neonBin = agyBin ?? geminiBin;
  let neonNote = agyBin
    ? `agy (${agyBin})`
    : geminiBin
      ? `gemini (${geminiBin})`
      : "neither `agy` nor `gemini` found on PATH";

  return {
    claude: {
      available: Boolean(claudeBin),
      bin: claudeBin,
      note: claudeBin ? `claude (${claudeBin})` : "claude CLI not found on PATH",
    },
    codex: {
      available: Boolean(codexBin),
      bin: codexBin,
      note: codexBin ? `codex (${codexBin})` : "codex CLI not found on PATH",
    },
    neon: {
      available: Boolean(neonBin),
      bin: neonBin,
      note: neonNote,
    },
  };
}

function getRepoCommit(): string | null {
  try {
    const proc = Bun.spawnSync(["git", "rev-parse", "--short", "HEAD"], {
      cwd: REPO_ROOT,
      stdout: "pipe",
      stderr: "ignore",
    });
    if (proc.exitCode === 0) {
      return proc.stdout.toString("utf8").trim() || null;
    }
  } catch {
    // ignore
  }
  return null;
}

function extractInlineHtmlBlock(text: string): string | null {
  const fenced = text.match(/```html\s*\n([\s\S]*?)```/i);
  if (fenced?.[1] && /<(?:!doctype\s+html|html|div|svg|style)\b/i.test(fenced[1])) {
    return fenced[1].trim();
  }
  if (/<!doctype\s+html>/i.test(text)) {
    const start = text.search(/<!doctype\s+html>/i);
    const end = text.toLowerCase().lastIndexOf("</html>");
    if (start >= 0 && end > start) {
      return text.slice(start, end + "</html>".length);
    }
  }
  return null;
}

interface SpawnOutcome {
  exitCode: number;
  stdout: string;
  stderr: string;
  wallTimeMs: number;
  timedOut: boolean;
}

async function runSubprocess(params: {
  cmd: string[];
  cwd: string;
  env: Record<string, string | undefined>;
  timeoutMs: number;
  stdinText?: string;
}): Promise<SpawnOutcome> {
  const start = performance.now();
  const proc = Bun.spawn(params.cmd, {
    cwd: params.cwd,
    env: params.env,
    stdin: params.stdinText !== undefined ? new TextEncoder().encode(params.stdinText) : "ignore",
    stdout: "pipe",
    stderr: "pipe",
  });

  let timedOut = false;
  const timer = setTimeout(() => {
    timedOut = true;
    try {
      proc.kill();
    } catch {
      // ignore
    }
  }, params.timeoutMs);

  const [stdout, stderr, exitCode] = await Promise.all([
    new Response(proc.stdout).text(),
    new Response(proc.stderr).text(),
    proc.exited,
  ]);
  clearTimeout(timer);

  return {
    exitCode,
    stdout,
    stderr,
    wallTimeMs: Math.round(performance.now() - start),
    timedOut,
  };
}

function buildAgentInvocation(params: {
  target: TargetSpec;
  cliBin: string;
  mode: BenchMode;
  systemPrompt: string;
  userPrompt: string;
  workDir: string;
  runDir: string;
  isolated: boolean;
}): { cmd: string[]; stdinText?: string } {
  const { target, cliBin, systemPrompt, userPrompt, workDir, runDir, isolated } = params;

  if (target.agent === "claude") {
    const cmd = [
      cliBin,
      "-p",
      "--output-format",
      "stream-json",
      "--verbose",
      "--no-session-persistence",
      "--permission-mode",
      "bypassPermissions",
      "--tools",
      "Bash,Write,Read",
      "--append-system-prompt",
      systemPrompt,
    ];
    if (isolated) {
      cmd.push("--setting-sources", "", "--strict-mcp-config", "--disable-slash-commands");
    }
    if (target.modelOverride) {
      cmd.push("--model", target.modelOverride);
    }
    cmd.push(userPrompt);
    return { cmd };
  }

  if (target.agent === "codex") {
    const combinedPrompt = `<instructions>\n${systemPrompt}\n</instructions>\n\n${userPrompt}`;
    const cmd = [
      cliBin,
      "exec",
      "--json",
      "--ephemeral",
      "--skip-git-repo-check",
      "--sandbox",
      "workspace-write",
      "-c",
      'approval_policy="never"',
      "-C",
      workDir,
      "--add-dir",
      runDir,
    ];
    if (isolated) {
      cmd.push("--ignore-user-config", "--ignore-rules");
    }
    if (target.modelOverride) {
      cmd.push("--model", target.modelOverride);
    }
    cmd.push("-");
    return { cmd, stdinText: combinedPrompt };
  }

  // Neon (agy or gemini)
  const isAgy = cliBin.endsWith("/agy") || cliBin === "agy";
  const combinedPrompt = `<instructions>\n${systemPrompt}\n</instructions>\n\n${userPrompt}`;

  if (isAgy) {
    // agy uses Go flag parsing where `--print` consumes its value as the prompt
    const cmd = [cliBin, "--output-format", "stream-json", "--dangerously-skip-permissions"];
    if (isolated) {
      cmd.push("--disable-slash-commands");
    }
    if (target.modelOverride) {
      cmd.push("--model", target.modelOverride);
    }
    cmd.push("--print", combinedPrompt);
    return { cmd };
  }

  // gemini CLI fallback
  const cmd = [cliBin, "--output-format", "json"];
  if (target.modelOverride) {
    cmd.push("--model", target.modelOverride);
  }
  cmd.push("-p", combinedPrompt);
  return { cmd };
}

function prepareIsolatedCodexHome(runDir: string): string | null {
  const realCodexHome = process.env.CODEX_HOME ?? join(homedir(), ".codex");
  const authPath = join(realCodexHome, "auth.json");
  if (!existsSync(authPath)) return null;

  const isoHome = join(runDir, "codex_home");
  mkdirSync(isoHome, { recursive: true });
  const linkPath = join(isoHome, "auth.json");
  if (!existsSync(linkPath)) {
    symlinkSync(authPath, linkPath);
  }
  return isoHome;
}

async function executeSingleRun(params: {
  benchCase: BenchCase;
  target: TargetSpec;
  mode: BenchMode;
  cliInfo: { available: boolean; bin: string | null; note: string };
  skillText: string;
  skillTokens: number;
  outDir: string;
  tk2ShimDir: string;
  options: RunnerOptions;
}): Promise<BenchRunResult> {
  const { benchCase, target, mode, cliInfo, skillText, skillTokens, outDir, tk2ShimDir, options } =
    params;

  const modelSlug = target.modelOverride
    ? `${target.agent}-${target.modelOverride.replace(/[^a-z0-9._-]+/gi, "_")}`
    : target.agent;
  const runId = `${benchCase.id}__${modelSlug}__${mode}`;
  const runDir = join(outDir, "runs", runId);
  const workDir = join(runDir, "work");
  const expectedArtifactPath = join(runDir, "artifact.html");
  mkdirSync(workDir, { recursive: true });

  const baseResult: BenchRunResult = {
    run_id: runId,
    timestamp: new Date().toISOString(),
    case_id: benchCase.id,
    case_category: benchCase.category,
    expect_artifact: benchCase.expectArtifact,
    agent: target.agent,
    model: target.modelOverride ?? target.agent,
    mode,
    isolated: options.isolated,
    status: "skipped",
    input_tokens: 0,
    cache_read_tokens: 0,
    cache_write_tokens: 0,
    output_tokens: 0,
    reasoning_tokens: 0,
    cost_usd: 0,
    cost_source: "estimated",
    cost_breakdown_usd: { input: 0, cache_read: 0, cache_write: 0, output: 0, total: 0 },
    llm_roundtrips: 0,
    validation_retries: 0,
    wall_time_ms: 0,
    history_footprint_tokens: 0,
    history_footprint_chars: 0,
    skill_overhead_tokens: mode === "tk2" ? skillTokens : 0,
    artifact_produced: false,
    artifact_path: null,
    artifact_bytes: 0,
    abstained_correctly: null,
    artifact_expectation_met: false,
    visual: null,
    final_text_preview: "",
  };

  if (!cliInfo.available || !cliInfo.bin) {
    return {
      ...baseResult,
      status: "skipped",
      error: `CLI unavailable: ${cliInfo.note}`,
    };
  }

  const systemPrompt = buildSystemPrompt(mode, expectedArtifactPath, skillText);
  const userPrompt = buildUserPrompt(benchCase);
  const invocation = buildAgentInvocation({
    target,
    cliBin: cliInfo.bin,
    mode,
    systemPrompt,
    userPrompt,
    workDir,
    runDir,
    isolated: options.isolated,
  });

  // Only expose local `tk2` shim in PATH during `tk2` treatment runs.
  // For isolated Codex runs, point CODEX_HOME to a clean dir containing only auth.json
  // so personal ~/.codex/AGENTS.md and installed skills do not leak into baseline runs.
  const env: Record<string, string | undefined> = { ...process.env };
  if (mode === "tk2") {
    env.PATH = `${tk2ShimDir}:${env.PATH ?? ""}`;
  }
  if (target.agent === "codex" && options.isolated) {
    const isoCodexHome = prepareIsolatedCodexHome(runDir);
    if (isoCodexHome) {
      env.CODEX_HOME = isoCodexHome;
    }
  }

  const outcome = await runSubprocess({
    cmd: invocation.cmd,
    cwd: workDir,
    env,
    timeoutMs: options.timeoutSec * 1_000,
    stdinText: invocation.stdinText,
  });

  writeFileSync(join(runDir, "stdout.log"), outcome.stdout, "utf8");
  writeFileSync(join(runDir, "stderr.log"), outcome.stderr, "utf8");

  const combinedErr = `${outcome.stderr}\n${outcome.stdout}`.toLowerCase();
  const isAuthSkip =
    outcome.exitCode !== 0 &&
    (combinedErr.includes("please sign in") ||
      combinedErr.includes("not signed in") ||
      combinedErr.includes("not logged in") ||
      combinedErr.includes("login required") ||
      combinedErr.includes("authentication required") ||
      combinedErr.includes("no credentials"));

  if (isAuthSkip) {
    return {
      ...baseResult,
      status: "skipped",
      wall_time_ms: outcome.wallTimeMs,
      error: `CLI not authenticated (${target.agent}) — sign in locally before running`,
    };
  }

  const parsed = parseAgentOutput(
    target.agent,
    outcome.stdout,
    target.modelOverride ?? target.agent,
  );

  if (outcome.timedOut || (outcome.exitCode !== 0 && parsed.raw_events_count === 0)) {
    return {
      ...baseResult,
      model: parsed.model,
      status: "error",
      wall_time_ms: outcome.wallTimeMs,
      error: outcome.timedOut
        ? `Timed out after ${options.timeoutSec}s`
        : `CLI exited with code ${outcome.exitCode}: ${(outcome.stderr || outcome.stdout).trim().slice(0, 240)}`,
    };
  }

  // Locate produced HTML artifact (expected path, mentioned path, or inline fenced HTML fallback)
  let artifactPath: string | null = null;
  if (existsSync(expectedArtifactPath)) {
    artifactPath = expectedArtifactPath;
  } else {
    for (const mentioned of parsed.artifact_paths_mentioned) {
      if (existsSync(mentioned)) {
        artifactPath = mentioned;
        break;
      }
    }
  }
  if (!artifactPath && parsed.final_text) {
    const inlineHtml = extractInlineHtmlBlock(parsed.final_text);
    if (inlineHtml) {
      writeFileSync(expectedArtifactPath, inlineHtml, "utf8");
      artifactPath = expectedArtifactPath;
    }
  }

  const artifactProduced = Boolean(artifactPath && existsSync(artifactPath));
  const artifactBytes = artifactProduced && artifactPath ? statSync(artifactPath).size : 0;

  let visual = null;
  if (artifactProduced && artifactPath && !options.skipVisual) {
    visual = await verifyArtifactHtml(artifactPath);
  }

  const { breakdown, costSource } = computeCostBreakdown({
    model: parsed.model,
    agent: target.agent,
    inputTokens: parsed.input_tokens,
    cacheReadTokens: parsed.cache_read_tokens,
    cacheWriteTokens: parsed.cache_write_tokens,
    cacheWrite1hTokens: parsed.cache_write_1h_tokens,
    outputTokens: parsed.output_tokens,
    providerTotalUsd: parsed.provider_cost_usd,
  });

  const abstainedCorrectly = !benchCase.expectArtifact ? !artifactProduced : null;
  const expectationMet = benchCase.expectArtifact ? artifactProduced : !artifactProduced;

  const result: BenchRunResult = {
    run_id: runId,
    timestamp: new Date().toISOString(),
    case_id: benchCase.id,
    case_category: benchCase.category,
    expect_artifact: benchCase.expectArtifact,
    agent: target.agent,
    model: parsed.model,
    mode,
    isolated: options.isolated,
    status: "ok",
    input_tokens: parsed.input_tokens,
    cache_read_tokens: parsed.cache_read_tokens,
    cache_write_tokens: parsed.cache_write_tokens,
    output_tokens: parsed.output_tokens,
    reasoning_tokens: parsed.reasoning_tokens,
    cost_usd: breakdown.total,
    cost_source: costSource,
    cost_breakdown_usd: breakdown,
    llm_roundtrips: parsed.llm_roundtrips,
    validation_retries: parsed.validation_retries,
    wall_time_ms: outcome.wallTimeMs,
    history_footprint_tokens: parsed.history_footprint_tokens,
    history_footprint_chars: parsed.history_footprint_chars,
    skill_overhead_tokens: mode === "tk2" ? skillTokens : 0,
    artifact_produced: artifactProduced,
    artifact_path: artifactPath,
    artifact_bytes: artifactBytes,
    abstained_correctly: abstainedCorrectly,
    artifact_expectation_met: expectationMet,
    visual,
    final_text_preview: parsed.final_text.trim().slice(0, 300),
  };

  writeFileSync(join(runDir, "metrics.json"), JSON.stringify(result, null, 2), "utf8");
  return result;
}

function formatRunLine(r: BenchRunResult): string {
  const statusTag = r.status.toUpperCase().padEnd(7);
  if (r.status !== "ok") {
    return `  [${statusTag}] ${r.case_id} | ${r.agent} (${r.mode}) -> ${r.error ?? "failed"}`;
  }
  const vis = !r.expect_artifact
    ? r.abstained_correctly
      ? "abstained:OK"
      : "abstained:FAIL"
    : r.visual
      ? r.visual.passed
        ? `visual:PASS(${r.visual.fallback_mode})`
        : `visual:FAIL(${r.visual.issues.length} issues)`
      : r.artifact_produced
        ? "artifact:YES"
        : "artifact:MISSING";

  return `  [${statusTag}] ${r.case_id.padEnd(22)} | ${r.model.padEnd(18)} | ${r.mode.padEnd(8)} | out=${String(r.output_tokens).padStart(5)} | hist=${String(r.history_footprint_tokens).padStart(5)} | $${r.cost_usd.toFixed(4)} | ${(r.wall_time_ms / 1000).toFixed(1)}s | rt=${r.llm_roundtrips} ret=${r.validation_retries} | ${vis}`;
}

async function main(): Promise<void> {
  const options = parseCliArgs(process.argv.slice(2));
  const allCases = loadBenchCases(CASES_DIR);
  const selectedCases = selectCases(allCases, options.caseFilters);

  if (selectedCases.length === 0) {
    throw new Error(`No cases matched filter: ${options.caseFilters.join(", ")}`);
  }

  const skillText = readFileSync(SKILL_PATH, "utf8");
  const skillTokens = estimateTokens(skillText);
  const cliAvailability = detectCliAvailability();
  const browserBinary = options.skipVisual ? null : findChromiumBinary();

  console.log("tk2 Benchmark & Metrics Harness");
  console.log(`  Cases:          ${selectedCases.map((c) => c.id).join(", ")}`);
  console.log(
    `  Targets:        ${options.targets.map((t) => (t.modelOverride ? `${t.agent}:${t.modelOverride}` : t.agent)).join(", ")}`,
  );
  console.log(`  Modes:          ${options.modes.join(", ")}`);
  console.log(`  Isolation:      ${options.isolated ? "isolated (clean A/B)" : "full-env"}`);
  console.log(`  SKILL.md size:  ${skillText.length} chars (~${skillTokens} tokens)`);
  console.log(
    `  Visual checker: ${options.skipVisual ? "disabled" : browserBinary ? `Chromium CDP (${browserBinary})` : "static fallback (no Chromium found)"}`,
  );
  for (const [agent, info] of Object.entries(cliAvailability)) {
    console.log(
      `  CLI [${agent.padEnd(6)}]:   ${info.available ? "FOUND" : "MISSING"} — ${info.note}`,
    );
  }
  console.log(`  Output dir:     ${options.outDir}`);

  const totalRuns = selectedCases.length * options.targets.length * options.modes.length;
  if (options.dryRun) {
    console.log(`\n[DRY RUN] Planned ${totalRuns} run(s):`);
    for (const benchCase of selectedCases) {
      for (const target of options.targets) {
        for (const mode of options.modes) {
          const info = cliAvailability[target.agent];
          const label = target.modelOverride
            ? `${target.agent}:${target.modelOverride}`
            : target.agent;
          console.log(
            `  - ${benchCase.id} | ${label.padEnd(20)} | ${mode.padEnd(8)} | expectArtifact=${benchCase.expectArtifact} | cli=${info.available ? "ready" : "missing"}`,
          );
        }
      }
    }
    return;
  }

  mkdirSync(options.outDir, { recursive: true });
  const tk2ShimDir = ensureTk2Shim(join(options.outDir, "_bin"));
  const resultsPath = join(options.outDir, "results.json");
  const repoCommit = getRepoCommit();
  const runs: BenchRunResult[] = [];
  const authSkippedAgents = new Map<AgentTarget, string>();

  console.log(`\nRunning ${totalRuns} benchmark run(s)...\n`);

  for (const benchCase of selectedCases) {
    for (const target of options.targets) {
      for (const mode of options.modes) {
        const cachedAuthErr = authSkippedAgents.get(target.agent);
        const cliInfo = cachedAuthErr
          ? { available: false, bin: null, note: cachedAuthErr }
          : cliAvailability[target.agent];

        const res = await executeSingleRun({
          benchCase,
          target,
          mode,
          cliInfo,
          skillText,
          skillTokens,
          outDir: options.outDir,
          tk2ShimDir,
          options,
        });
        if (
          res.status === "skipped" &&
          res.error &&
          res.error.startsWith("CLI not authenticated")
        ) {
          authSkippedAgents.set(target.agent, res.error);
        }
        runs.push(res);
        console.log(formatRunLine(res));

        // Checkpoint results.json incrementally after every run
        const snapshot: BenchSuiteOutput = {
          schema: "tk2.bench-results/1",
          generated_at: new Date().toISOString(),
          repo_commit: repoCommit,
          skill_overhead_tokens: skillTokens,
          runs,
        };
        writeFileSync(resultsPath, JSON.stringify(snapshot, null, 2), "utf8");
      }
    }
  }

  console.log(`\nSaved benchmark results to: ${resultsPath}`);

  if (options.compileReport) {
    const { compileReportFromSuite } = await import("./report.ts");
    const suite: BenchSuiteOutput = {
      schema: "tk2.bench-results/1",
      generated_at: new Date().toISOString(),
      repo_commit: repoCommit,
      skill_overhead_tokens: skillTokens,
      runs,
    };
    const reportOut = compileReportFromSuite(suite, options.outDir);
    console.log(`Compiled dogfooded Calma report:`);
    console.log(`  HTML: ${reportOut.htmlPath}`);
    console.log(`  YAML: ${reportOut.yamlPath}`);
    console.log(`  MD:   ${reportOut.mdPath}`);
  }
}

if (import.meta.main) {
  await main();
}

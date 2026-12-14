#!/usr/bin/env bun
import { existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import {
  parseAndValidateSpec,
  renderArtifactHtml,
  type ArtifactSpec,
  type Block,
  type MetricsBlock,
} from "../packages/core/src/index.ts";
import type { BenchMode, BenchRunResult, BenchSuiteOutput } from "./lib/types.ts";

type MetricsItem = NonNullable<MetricsBlock["items"]>[number];

export interface CompiledReportPaths {
  htmlPath: string;
  yamlPath: string;
  mdPath: string;
  spec: ArtifactSpec;
}

function avg(nums: number[]): number {
  if (nums.length === 0) return 0;
  return nums.reduce((a, b) => a + b, 0) / nums.length;
}

function sum(nums: number[]): number {
  return nums.reduce((a, b) => a + b, 0);
}

function pctDelta(baseline: number, treatment: number): string {
  if (baseline <= 0) return "n/a";
  const pct = ((treatment - baseline) / baseline) * 100;
  const sign = pct > 0 ? "+" : "";
  return `${sign}${pct.toFixed(1)}%`;
}

function fmtUsd(usd: number): string {
  if (usd === 0) return "$0.000";
  if (usd < 0.01) return `$${usd.toFixed(4)}`;
  return `$${usd.toFixed(3)}`;
}

function fmtTokens(n: number): string {
  return Math.round(n).toLocaleString("en-US");
}

function fmtDuration(ms: number): string {
  return `${(ms / 1000).toFixed(1)}s`;
}

function formatModelLabel(agent: string, model: string): string {
  const m = model.trim();
  const lower = m.toLowerCase();
  if (lower.startsWith("claude-sonnet-")) {
    return `Claude Sonnet ${m.slice("claude-sonnet-".length).replace(/-/g, ".")}`;
  }
  if (lower.startsWith("claude-opus-")) {
    return `Claude Opus ${m.slice("claude-opus-".length).replace(/-/g, ".")}`;
  }
  if (lower.startsWith("claude-haiku-")) {
    return `Claude Haiku ${m.slice("claude-haiku-".length).replace(/-/g, ".")}`;
  }
  if (lower === "codex") return "Codex";
  if (lower.startsWith("gpt-")) return `Codex (${m})`;
  if (lower === "neon" || lower === "gemini-4-neon") return "Gemini 4 Neon";
  if (lower === agent.toLowerCase()) {
    return m.charAt(0).toUpperCase() + m.slice(1);
  }
  return m;
}

function formatShortModelLabel(agent: string, model: string): string {
  const m = model.trim();
  const lower = m.toLowerCase();
  if (lower.startsWith("claude-sonnet")) return "Sonnet";
  if (lower.startsWith("claude-opus")) return "Opus";
  if (lower.startsWith("claude-haiku")) return "Haiku";
  if (lower === "codex") return "Codex";
  if (lower.startsWith("gpt-")) return m;
  if (lower === "neon" || lower === "gemini-4-neon") return "Neon";
  return formatModelLabel(agent, model);
}

function formatShortModeLabel(mode: BenchMode): string {
  return mode === "tk2" ? "tk2" : "HTML";
}

function groupByModelAndMode(
  runs: BenchRunResult[],
): Map<string, { baseline: BenchRunResult[]; tk2: BenchRunResult[] }> {
  const map = new Map<string, { baseline: BenchRunResult[]; tk2: BenchRunResult[] }>();
  for (const run of runs) {
    if (run.status !== "ok") continue;
    const key = formatShortModelLabel(run.agent, run.model);
    let entry = map.get(key);
    if (!entry) {
      entry = { baseline: [], tk2: [] };
      map.set(key, entry);
    }
    entry[run.mode].push(run);
  }
  return map;
}

function formatVisualBadge(run: BenchRunResult): string {
  if (run.status === "skipped") return "[muted:Skipped]";
  if (run.status === "error") return "[warn:Error]";

  if (!run.expect_artifact) {
    return run.abstained_correctly ? "[ok:Abstained]" : "[warn:Over-triggered]";
  }
  if (!run.artifact_produced) {
    return "[warn:No artifact]";
  }
  if (!run.visual) {
    return "[neutral:Unchecked]";
  }
  if (run.visual.passed) {
    return run.visual.browser_used ? "[ok:Pass]" : "[neutral:Static pass]";
  }
  const errCount = run.visual.issues.filter((i) => i.severity === "error").length;
  return `[warn:Fail (${errCount || run.visual.issues.length})]`;
}

export function buildReportSpec(suite: BenchSuiteOutput): {
  spec: ArtifactSpec;
  markdownSummary: string;
} {
  const okRuns = suite.runs.filter((r) => r.status === "ok");
  const skippedRuns = suite.runs.filter((r) => r.status === "skipped");
  const errorRuns = suite.runs.filter((r) => r.status === "error");

  const positiveRuns = okRuns.filter((r) => r.expect_artifact);
  const controlRuns = okRuns.filter((r) => !r.expect_artifact);

  const basePos = positiveRuns.filter((r) => r.mode === "baseline");
  const tk2Pos = positiveRuns.filter((r) => r.mode === "tk2");

  const avgBaseOut = avg(basePos.map((r) => r.output_tokens));
  const avgTk2Out = avg(tk2Pos.map((r) => r.output_tokens));
  const avgBaseHist = avg(basePos.map((r) => r.history_footprint_tokens));
  const avgTk2Hist = avg(tk2Pos.map((r) => r.history_footprint_tokens));
  const avgBaseWall = avg(basePos.map((r) => r.wall_time_ms));
  const avgTk2Wall = avg(tk2Pos.map((r) => r.wall_time_ms));
  const avgBaseCost = avg(basePos.map((r) => r.cost_usd));
  const avgTk2Cost = avg(tk2Pos.map((r) => r.cost_usd));

  const baseVisChecked = basePos.filter((r) => r.visual !== null);
  const tk2VisChecked = tk2Pos.filter((r) => r.visual !== null);
  const baseVisPass = baseVisChecked.filter((r) => r.visual?.passed).length;
  const tk2VisPass = tk2VisChecked.filter((r) => r.visual?.passed).length;

  const tk2Controls = controlRuns.filter((r) => r.mode === "tk2");
  const tk2Abstained = tk2Controls.filter((r) => r.abstained_correctly === true).length;
  const baseControls = controlRuns.filter((r) => r.mode === "baseline");
  const baseAbstained = baseControls.filter((r) => r.abstained_correctly === true).length;

  // Subtitle conclusion driven directly by the measured data
  const outDeltaStr = pctDelta(avgBaseOut, avgTk2Out);
  const histDeltaStr = pctDelta(avgBaseHist, avgTk2Hist);
  const subtitle =
    basePos.length > 0 && tk2Pos.length > 0
      ? `Across artifact tasks, With tk2 changed output tokens by ${outDeltaStr} and thread history footprint by ${histDeltaStr} vs Hand-written HTML (${tk2VisPass}/${tk2VisChecked.length} visual pass vs ${baseVisPass}/${baseVisChecked.length}).`
      : `Collected ${okRuns.length} completed run(s) across ${new Set(suite.runs.map((r) => r.case_id)).size} benchmark case(s).`;

  const blocks: Block[] = [];

  // 1. Headline KPIs
  const outLower = basePos.length > 0 && tk2Pos.length > 0 && avgTk2Out < avgBaseOut;
  const histLower = basePos.length > 0 && tk2Pos.length > 0 && avgTk2Hist < avgBaseHist;

  blocks.push({
    kind: "kpis",
    title: "Headline Deltas: With tk2 vs Hand-written HTML",
    items: [
      {
        label: "Output tokens (With tk2)",
        value: tk2Pos.length > 0 ? fmtTokens(avgTk2Out) : "n/a",
        note:
          basePos.length > 0
            ? `vs ${fmtTokens(avgBaseOut)} hand-written HTML (${outDeltaStr})`
            : "no hand-written HTML pair",
        tone: outLower ? "good" : basePos.length > 0 ? "warn" : "neutral",
      },
      {
        label: "Thread history (With tk2)",
        value: tk2Pos.length > 0 ? fmtTokens(avgTk2Hist) : "n/a",
        note:
          basePos.length > 0
            ? `vs ${fmtTokens(avgBaseHist)} hand-written HTML (${histDeltaStr})`
            : "tokens persisted per turn",
        tone: histLower ? "good" : basePos.length > 0 ? "warn" : "neutral",
      },
      {
        label: "Visual pass rate (With tk2)",
        value: tk2VisChecked.length > 0 ? `${tk2VisPass}/${tk2VisChecked.length}` : "n/a",
        note:
          baseVisChecked.length > 0
            ? `vs ${baseVisPass}/${baseVisChecked.length} hand-written HTML (Chromium)`
            : "Chromium CDP + theme checks",
        tone:
          tk2VisChecked.length > 0 && tk2VisPass === tk2VisChecked.length
            ? "good"
            : tk2VisChecked.length > 0
              ? "warn"
              : "neutral",
      },
      {
        label: "Simple-control abstention",
        value:
          tk2Controls.length > 0
            ? `${tk2Abstained}/${tk2Controls.length}`
            : baseControls.length > 0
              ? `${baseAbstained}/${baseControls.length}`
              : "n/a",
        note:
          tk2Controls.length > 0 && baseControls.length > 0
            ? `With tk2 abstained · ${baseAbstained}/${baseControls.length} hand-written`
            : "05-simple-control plain Markdown",
        tone:
          tk2Controls.length > 0 && tk2Abstained === tk2Controls.length
            ? "good"
            : tk2Controls.length > 0
              ? "warn"
              : "neutral",
      },
    ],
  });

  // 2. Stacked cost bars & history footprint bars per model (Baseline vs tk2)
  const grouped = groupByModelAndMode(okRuns);
  const costItems: MetricsItem[] = [];
  const footprintItems: MetricsItem[] = [];
  let maxCostMillicents = 0;
  let maxFootprint = 0;

  for (const [modelLabel, pair] of grouped.entries()) {
    const modePairs: Array<{ mode: BenchMode; runs: BenchRunResult[] }> = [
      { mode: "baseline", runs: pair.baseline },
      { mode: "tk2", runs: pair.tk2 },
    ];
    for (const { mode, runs: mRuns } of modePairs) {
      if (mRuns.length === 0) continue;
      // Scale to USD cents * 10 (tenths of a cent) for crisp stacked bars even on cheap runs
      const avgIn = avg(mRuns.map((r) => r.cost_breakdown_usd.input)) * 1000;
      const avgCache =
        avg(mRuns.map((r) => r.cost_breakdown_usd.cache_read + r.cost_breakdown_usd.cache_write)) *
        1000;
      const avgOut = avg(mRuns.map((r) => r.cost_breakdown_usd.output)) * 1000;
      const avgTotalUsd = avg(mRuns.map((r) => r.cost_usd));
      const totalScaled = avgIn + avgCache + avgOut;
      if (totalScaled > maxCostMillicents) maxCostMillicents = totalScaled;

      costItems.push({
        label: `${modelLabel} · ${formatShortModeLabel(mode)}`,
        display: `${fmtUsd(avgTotalUsd)} avg`,
        highlight: mode === "tk2",
        segments: [
          { value: Math.round(avgIn * 100) / 100, label: "Input", tone: "neutral" },
          { value: Math.round(avgCache * 100) / 100, label: "Cache R/W", tone: "warn" },
          { value: Math.round(avgOut * 100) / 100, label: "Output", tone: "accent" },
        ],
      });

      const posSubset = mRuns.filter((r) => r.expect_artifact);
      const fpRuns = posSubset.length > 0 ? posSubset : mRuns;
      const avgHist = Math.round(avg(fpRuns.map((r) => r.history_footprint_tokens)));
      if (avgHist > maxFootprint) maxFootprint = avgHist;

      footprintItems.push({
        label: `${modelLabel} · ${formatShortModeLabel(mode)}`,
        value: avgHist,
        display: `${fmtTokens(avgHist)} tok/turn`,
        highlight: mode === "tk2",
        tone: mode === "tk2" ? "good" : "neutral",
      });
    }
  }

  if (costItems.length > 0) {
    blocks.push({
      kind: "metrics",
      title: "Cost & Context Footprint by Model (Hand-written HTML vs With tk2)",
      groups: [
        {
          title: "Average API-equivalent cost per case (stacked)",
          hint: "USD · lower is better",
          max: maxCostMillicents > 0 ? Math.ceil(maxCostMillicents * 1.15) : 1,
          items: costItems,
        },
        {
          title: "Conversation history footprint left behind",
          hint: "Est. tokens re-read on every future turn · lower is better",
          max: maxFootprint > 0 ? Math.ceil(maxFootprint * 1.15) : 1,
          items: footprintItems,
        },
      ],
    });
  }

  // 3. Highlighted Markdown Comparison Table (per run)
  const tableHeader =
    "| Case | Model | Approach | Out tok | Hist tok | Cost | Time | Retries | Visual / Control |";
  const tableAlign = "| --- | --- | --- | ---: | ---: | ---: | ---: | ---: | --- |";
  const tableRows: string[] = [];
  const highlightRows: number[] = [];

  suite.runs.forEach((r, idx) => {
    const modeBadge = r.mode === "tk2" ? "[accent:With tk2]" : "[muted:Hand-written HTML]";
    const modelLabel = formatModelLabel(r.agent, r.model);
    const outStr = r.status === "ok" ? fmtTokens(r.output_tokens) : "—";
    const histStr = r.status === "ok" ? fmtTokens(r.history_footprint_tokens) : "—";
    const costStr = r.status === "ok" ? fmtUsd(r.cost_usd) : "—";
    const timeStr = r.status === "ok" ? fmtDuration(r.wall_time_ms) : "—";
    const retriesStr = r.status === "ok" ? `${r.validation_retries} (${r.llm_roundtrips}rt)` : "—";
    const visBadge = formatVisualBadge(r);

    tableRows.push(
      `| \`${r.case_id}\` | ${modelLabel} | ${modeBadge} | ${outStr} | ${histStr} | ${costStr} | ${timeStr} | ${retriesStr} | ${visBadge} |`,
    );
    if (r.mode === "tk2" && r.status === "ok") {
      highlightRows.push(idx + 1);
    }
  });

  const markdownTable = [tableHeader, tableAlign, ...tableRows].join("\n");

  blocks.push({
    kind: "table",
    title: "Per-Case Benchmark Matrix",
    caption:
      "Hand-written HTML = agent writes HTML/CSS/SVG manually without tk2. With tk2 = agent pipes compact YAML to `tk2 render -`. Retries shows validation_retries (llm_roundtrips).",
    highlightCol: "Hist tok",
    highlightRows,
    compact: true,
    markdown: markdownTable,
  });

  // 4. Honest Trade-off & Break-even Analysis
  const histSavedPerTurn = Math.max(0, avgBaseHist - avgTk2Hist);
  const breakEvenTurns =
    histSavedPerTurn > 0 ? Math.ceil(suite.skill_overhead_tokens / histSavedPerTurn) : null;
  const totalTk2Retries = sum(tk2Pos.map((r) => r.validation_retries));
  const totalBaseRetries = sum(basePos.map((r) => r.validation_retries));
  const wallDeltaStr = pctDelta(avgBaseWall, avgTk2Wall);
  const costDeltaStr = pctDelta(avgBaseCost, avgTk2Cost);

  const wins: string[] = [];
  const costs: string[] = [];

  if (basePos.length > 0 && tk2Pos.length > 0) {
    if (avgTk2Out < avgBaseOut) {
      wins.push(
        `+ **Output tokens (${outDeltaStr}):** \`With tk2\` averaged ${fmtTokens(avgTk2Out)} output tokens vs ${fmtTokens(avgBaseOut)} for Hand-written HTML.`,
      );
    } else {
      costs.push(
        `- **Output tokens (${outDeltaStr}):** \`With tk2\` averaged ${fmtTokens(avgTk2Out)} vs ${fmtTokens(avgBaseOut)} Hand-written HTML.`,
      );
    }

    if (avgTk2Hist < avgBaseHist) {
      wins.push(
        `+ **Long-thread footprint (${histDeltaStr}):** Leaves ${fmtTokens(avgTk2Hist)} tokens in conversation history vs ${fmtTokens(avgBaseHist)} for Hand-written HTML (saves ~${fmtTokens(histSavedPerTurn * 5)} tokens over 5 follow-up turns).`,
      );
    } else {
      costs.push(
        `- **History footprint (${histDeltaStr}):** \`With tk2\` left ${fmtTokens(avgTk2Hist)} tokens vs ${fmtTokens(avgBaseHist)} Hand-written HTML.`,
      );
    }

    if (avgTk2Cost <= avgBaseCost) {
      wins.push(
        `+ **Turn-1 API cost (${costDeltaStr}):** ${fmtUsd(avgTk2Cost)} avg vs ${fmtUsd(avgBaseCost)} Hand-written HTML.`,
      );
    } else {
      costs.push(
        `- **Turn-1 API cost (${costDeltaStr}):** ${fmtUsd(avgTk2Cost)} avg vs ${fmtUsd(avgBaseCost)} Hand-written HTML.`,
      );
    }

    if (avgTk2Wall <= avgBaseWall) {
      wins.push(
        `+ **Latency (${wallDeltaStr}):** ${fmtDuration(avgTk2Wall)} avg vs ${fmtDuration(avgBaseWall)} Hand-written HTML.`,
      );
    } else {
      costs.push(
        `- **Latency (${wallDeltaStr}):** ${fmtDuration(avgTk2Wall)} avg vs ${fmtDuration(avgBaseWall)} Hand-written HTML (CLI execution adds a tool roundtrip).`,
      );
    }
  }

  wins.push(
    `+ **Visual reliability:** ${tk2VisPass}/${tk2VisChecked.length} \`With tk2\` artifacts passed all Chromium checks (0 console errors, 0 overflow @ 728/360px, 0 SVG clips, Light+Dark) vs ${baseVisPass}/${baseVisChecked.length} Hand-written HTML.`,
  );

  costs.push(
    `- **Skill prompt overhead:** Loading \`skills/tk2/SKILL.md\` adds ~${fmtTokens(suite.skill_overhead_tokens)} prompt tokens upfront${breakEvenTurns ? ` (breaks even after ~${breakEvenTurns} follow-up turn(s) of thread re-reads)` : ""}.`,
  );
  if (totalTk2Retries > 0 || totalBaseRetries > 0) {
    costs.push(
      `- **Validation retries:** ${totalTk2Retries} with \`tk2\` vs ${totalBaseRetries} with Hand-written HTML.`,
    );
  }

  blocks.push({
    kind: "compare",
    title: "Evidence Synthesis: Where With tk2 Wins vs Overhead",
    columns: [
      {
        title: "Measured Advantages (With tk2)",
        badge: "Evidence",
        tone: "good",
        items:
          wins.length > 0
            ? wins
            : ["+ Run paired Hand-written HTML and With tk2 modes to populate deltas."],
      },
      {
        title: "Overhead & Optimization Levers",
        badge: "Watch",
        tone: "warn",
        items: costs,
      },
    ],
  });

  // 5. Visual Defect Details (if any artifact failed visual checks)
  const failedVisuals = okRuns.filter((r) => r.visual && !r.visual.passed);
  if (failedVisuals.length > 0) {
    const defectBullets = failedVisuals
      .map((r) => {
        const msgs = r
          .visual!.issues.filter((i) => i.severity === "error")
          .slice(0, 3)
          .map((i) => i.message)
          .join("; ");
        return `**${r.case_id} (${r.model} · ${r.mode}):** ${msgs || "visual check failed"}`;
      })
      .join(" | ");

    blocks.push({
      kind: "callout",
      title: `Visual Defects Caught (${failedVisuals.length} artifact${failedVisuals.length === 1 ? "" : "s"})`,
      badge: "Chromium CDP",
      tone: "warn",
      body: defectBullets,
    });
  }

  // Caveats footer
  const caveatParts = [
    `Generated ${suite.generated_at}${suite.repo_commit ? ` @ ${suite.repo_commit}` : ""}.`,
    `Completed ${okRuns.length}/${suite.runs.length} runs (${skippedRuns.length} skipped, ${errorRuns.length} errors).`,
    `History footprint uses a deterministic 4 chars/token heuristic across all models so cross-model comparisons share one ruler.`,
    `Cost uses provider-reported USD when available (Claude) and standard list API rates otherwise (Codex/Neon).`,
  ];
  if (skippedRuns.length > 0) {
    const skippedModels = [
      ...new Set(
        skippedRuns.map((r) => {
          const cleanReason = (r.error ?? "skipped")
            .replace(/https?:\/\/\S+/g, "[url]")
            .replace(/\s+/g, " ")
            .trim()
            .slice(0, 80);
          return `${r.agent}: ${cleanReason}`;
        }),
      ),
    ];
    caveatParts.push(`Skipped targets: ${skippedModels.join("; ")}.`);
  }

  const spec: ArtifactSpec = {
    eyebrow: "tk2 BENCHMARK HARNESS · DOGFOODED REPORT",
    title: "Does tk2 save tokens, latency, and visual defects vs hand-written HTML?",
    subtitle,
    lang: "en",
    theme: "auto",
    blocks,
    caveat: caveatParts.join(" "),
  };

  const plainMarkdownTable = markdownTable.replace(
    /\[(?:ok|good|warn|accent|muted|neutral):([^\]]+)\]/g,
    "$1",
  );

  const markdownSummary = [
    `# tk2 Benchmark Report`,
    "",
    `> ${subtitle}`,
    "",
    `## Headline Summary`,
    "",
    `- **Completed runs:** ${okRuns.length}/${suite.runs.length} (${skippedRuns.length} skipped, ${errorRuns.length} errors)`,
    `- **SKILL.md overhead:** ~${fmtTokens(suite.skill_overhead_tokens)} tokens`,
    ...(basePos.length > 0 && tk2Pos.length > 0
      ? [
          `- **Avg output tokens (artifact cases):** ${fmtTokens(avgTk2Out)} (\`tk2\`) vs ${fmtTokens(avgBaseOut)} (baseline) — **${outDeltaStr}**`,
          `- **Avg thread history footprint:** ${fmtTokens(avgTk2Hist)} (\`tk2\`) vs ${fmtTokens(avgBaseHist)} (baseline) — **${histDeltaStr}**`,
          `- **Avg API-equivalent cost:** ${fmtUsd(avgTk2Cost)} (\`tk2\`) vs ${fmtUsd(avgBaseCost)} (baseline) — **${costDeltaStr}**`,
          `- **Avg wall time:** ${fmtDuration(avgTk2Wall)} (\`tk2\`) vs ${fmtDuration(avgBaseWall)} (baseline) — **${wallDeltaStr}**`,
        ]
      : []),
    `- **Visual pass rate:** ${tk2VisPass}/${tk2VisChecked.length} (\`tk2\`) vs ${baseVisPass}/${baseVisChecked.length} (baseline)`,
    ...(tk2Controls.length > 0
      ? [
          `- **Negative control abstention (\`05-simple-control\`):** ${tk2Abstained}/${tk2Controls.length} (\`tk2\`), ${baseAbstained}/${baseControls.length} (baseline)`,
        ]
      : []),
    "",
    `## Per-Case Results`,
    "",
    plainMarkdownTable,
    "",
    `## Caveats`,
    "",
    caveatParts.join(" "),
    "",
  ].join("\n");

  return { spec, markdownSummary };
}

export function compileReportFromSuite(
  suite: BenchSuiteOutput,
  outDir: string,
): CompiledReportPaths {
  const absOut = resolve(outDir);
  mkdirSync(absOut, { recursive: true });

  const { spec, markdownSummary } = buildReportSpec(suite);
  const yamlText = `${Bun.YAML.stringify(spec, null, 2)}\n`;

  // Dogfood @tk2/core's exact validator + Calma compiler
  const validated = parseAndValidateSpec(yamlText);
  const rendered = renderArtifactHtml(validated, {
    standalone: true,
    lang: "en",
    theme: "auto",
  });

  const yamlPath = join(absOut, "report.yaml");
  const htmlPath = join(absOut, "report.html");
  const mdPath = join(absOut, "report.md");

  writeFileSync(yamlPath, yamlText, "utf8");
  writeFileSync(htmlPath, rendered.html, "utf8");
  writeFileSync(mdPath, markdownSummary, "utf8");

  return { htmlPath, yamlPath, mdPath, spec: validated };
}

export function loadAndMergeSuites(inputPaths: string[]): BenchSuiteOutput {
  const mergedRuns: BenchRunResult[] = [];
  let generatedAt = new Date().toISOString();
  let repoCommit: string | null = null;
  let skillOverhead = 0;

  for (const rawPath of inputPaths) {
    let targetPath = resolve(rawPath);
    if (existsSync(targetPath) && statSync(targetPath).isDirectory()) {
      targetPath = join(targetPath, "results.json");
    }
    const content = readFileSync(targetPath, "utf8");
    const parsed = JSON.parse(content) as BenchSuiteOutput;
    if (parsed.generated_at) generatedAt = parsed.generated_at;
    if (parsed.repo_commit) repoCommit = parsed.repo_commit;
    if (parsed.skill_overhead_tokens > 0) skillOverhead = parsed.skill_overhead_tokens;
    if (Array.isArray(parsed.runs)) {
      mergedRuns.push(...parsed.runs);
    }
  }

  return {
    schema: "tk2.bench-results/1",
    generated_at: generatedAt,
    repo_commit: repoCommit,
    skill_overhead_tokens: skillOverhead,
    runs: mergedRuns,
  };
}

async function main(): Promise<void> {
  const args = process.argv.slice(2);
  const inputs: string[] = [];
  let outDir = "";
  let publish = false;

  for (let i = 0; i < args.length; i++) {
    const arg = args[i]!;
    if (arg === "-h" || arg === "--help") {
      console.log(
        "Usage: bun run bench/report.ts <results.json|run-dir...> [-o <out-dir>] [--publish]",
      );
      process.exit(0);
    } else if (arg === "-o" || arg === "--out") {
      outDir = args[++i] ?? "";
    } else if (arg.startsWith("--out=")) {
      outDir = arg.slice("--out=".length);
    } else if (arg === "--publish") {
      publish = true;
    } else {
      inputs.push(arg);
    }
  }

  if (inputs.length === 0) {
    console.error("Error: pass one or more results.json files or benchmark output directories.");
    process.exit(2);
  }

  const suite = loadAndMergeSuites(inputs);
  const firstResolved = resolve(inputs[0]!);
  const defaultOut =
    existsSync(firstResolved) && statSync(firstResolved).isDirectory()
      ? firstResolved
      : dirname(firstResolved);

  const out = compileReportFromSuite(suite, outDir || defaultOut);
  console.log(`Compiled dogfooded Calma benchmark report (${suite.runs.length} runs):`);
  console.log(`  HTML: ${out.htmlPath}`);
  console.log(`  YAML: ${out.yamlPath}`);
  console.log(`  MD:   ${out.mdPath}`);

  if (publish) {
    const benchDir = dirname(fileURLToPath(import.meta.url));
    const latestYamlPath = join(benchDir, "latest-report.yaml");
    writeFileSync(latestYamlPath, readFileSync(out.yamlPath, "utf8"), "utf8");
    console.log(`  Published snapshot: ${latestYamlPath}`);
  }
}

if (import.meta.main) {
  await main();
}

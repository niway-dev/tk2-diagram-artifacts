import { afterAll, describe, expect, test } from "bun:test";
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { renderArtifactHtml } from "../packages/core/src/index.ts";
import { loadBenchCases, selectCases } from "../bench/lib/cases.ts";
import { parseClaudeStreamJson, parseCodexJsonl, parseNeonOutput } from "../bench/lib/parsers.ts";
import { computeCostBreakdown } from "../bench/lib/pricing.ts";
import type { BenchRunResult, BenchSuiteOutput } from "../bench/lib/types.ts";
import { compileReportFromSuite } from "../bench/report.ts";
import { verifyArtifactHtml } from "../bench/verify-visual.ts";

const REPO_ROOT = resolve(import.meta.dir, "..");
const CASES_DIR = join(REPO_ROOT, "bench", "cases");
const TEMP_ROOT = mkdtempSync(join(tmpdir(), "tk2-bench-test-"));

afterAll(() => {
  rmSync(TEMP_ROOT, { recursive: true, force: true });
});

describe("bench fixtures", () => {
  test("loads all 5 realistic cases with expected metadata and negative control", () => {
    const cases = loadBenchCases(CASES_DIR);
    expect(cases.map((c) => c.id)).toEqual([
      "01-wall-of-synthesis",
      "02-tangled-flow",
      "03-messy-comparison",
      "04-incident-status",
      "05-simple-control",
    ]);

    const wall = cases[0]!;
    expect(wall.expectArtifact).toBe(true);
    expect(wall.wordCount).toBeGreaterThan(750);
    expect(wall.body).toContain("938 KB");
    expect(wall.body).toContain("246 KB");
    expect(wall.body).toContain("3.7×");
    expect(wall.body).toContain("+890 KB");
    expect(wall.body).toContain("Option 2A");
    expect(wall.body).toContain("Option 2B");

    const control = cases[4]!;
    expect(control.expectArtifact).toBe(false);
    expect(control.body).toContain("40ms");
    expect(control.body).toContain("55ms");

    expect(selectCases(cases, ["01", "05"]).map((c) => c.id)).toEqual([
      "01-wall-of-synthesis",
      "05-simple-control",
    ]);
    expect(selectCases(cases, ["all"]).length).toBe(5);
  });
});

describe("bench stream-json / jsonl parsers", () => {
  test("parses Claude stream-json with retry, tool footprint, and provider cost", () => {
    const sample = [
      JSON.stringify({
        type: "assistant",
        request_id: "req_1",
        message: {
          model: "claude-sonnet-5",
          content: [
            {
              type: "tool_use",
              name: "Bash",
              input: { command: "tk2 render - << 'EOF'\ntitle: Bad\nEOF" },
            },
          ],
          usage: { input_tokens: 1000, output_tokens: 120, cache_read_input_tokens: 500 },
        },
      }),
      JSON.stringify({
        type: "user",
        message: {
          content: [
            {
              type: "tool_result",
              is_error: true,
              content:
                '{"schema":"tk2.error/1","ok":false,"code":"SPEC_VALIDATION_ERROR","issues":[{"path":"blocks","message":"required"}]}',
            },
          ],
        },
      }),
      JSON.stringify({
        type: "assistant",
        request_id: "req_2",
        message: {
          model: "claude-sonnet-5",
          content: [
            {
              type: "tool_use",
              name: "Bash",
              input: { command: "tk2 render - -o /tmp/out.html << 'EOF'\ntitle: Good\nEOF" },
            },
          ],
          usage: { input_tokens: 200, output_tokens: 180, cache_read_input_tokens: 1400 },
        },
      }),
      JSON.stringify({
        type: "user",
        message: {
          content: [
            {
              type: "tool_result",
              is_error: false,
              content:
                '{"schema":"tk2.render-result/1","ok":true,"path":"/tmp/out.html","bytes":18420}',
            },
          ],
        },
      }),
      JSON.stringify({
        type: "result",
        num_turns: 3,
        total_cost_usd: 0.0142,
        result: "Rendered brief at /tmp/out.html.",
        modelUsage: {
          "claude-sonnet-5": {
            inputTokens: 1200,
            outputTokens: 350,
            cacheReadInputTokens: 3000,
            cacheCreationInputTokens: 800,
            cacheCreationEphemeral1hInputTokens: 0,
            thinkingTokens: 40,
          },
        },
      }),
    ].join("\n");

    const parsed = parseClaudeStreamJson(sample);
    expect(parsed.model).toBe("claude-sonnet-5");
    expect(parsed.input_tokens).toBe(1200);
    expect(parsed.output_tokens).toBe(350);
    expect(parsed.cache_read_tokens).toBe(3000);
    expect(parsed.cache_write_tokens).toBe(800);
    expect(parsed.provider_cost_usd).toBe(0.0142);
    expect(parsed.llm_roundtrips).toBe(3);
    expect(parsed.validation_retries).toBe(1);
    expect(parsed.artifact_paths_mentioned).toContain("/tmp/out.html");
    expect(parsed.history_footprint_tokens).toBeGreaterThan(0);
  });

  test("parses Codex JSONL separating cached vs uncached input tokens", () => {
    const sample = [
      JSON.stringify({ type: "thread.started", thread_id: "t1" }),
      JSON.stringify({ type: "turn.started" }),
      JSON.stringify({
        type: "item.completed",
        item: {
          id: "item_0",
          type: "command_execution",
          command: "tk2 render - -o /tmp/codex.html",
          aggregated_output: '{"schema":"tk2.render-result/1","ok":true,"path":"/tmp/codex.html"}',
          exit_code: 0,
        },
      }),
      JSON.stringify({
        type: "item.completed",
        item: {
          id: "item_1",
          type: "agent_message",
          text: "Artifact compiled to /tmp/codex.html.",
        },
      }),
      JSON.stringify({
        type: "turn.completed",
        usage: {
          input_tokens: 15000,
          cached_input_tokens: 10000,
          cache_write_input_tokens: 0,
          output_tokens: 420,
          reasoning_output_tokens: 110,
        },
      }),
    ].join("\n");

    const parsed = parseCodexJsonl(sample, "gpt-5.3-codex");
    expect(parsed.input_tokens).toBe(5000);
    expect(parsed.cache_read_tokens).toBe(10000);
    expect(parsed.output_tokens).toBe(420);
    expect(parsed.reasoning_tokens).toBe(110);
    expect(parsed.llm_roundtrips).toBe(2);
    expect(parsed.validation_retries).toBe(0);
    expect(parsed.artifact_paths_mentioned).toContain("/tmp/codex.html");
  });

  test("parses Gemini/Neon single-JSON format and estimates cost cleanly", () => {
    const sample = JSON.stringify({
      response: "Compiled to /tmp/neon.html",
      stats: {
        models: {
          "gemini-4-neon": {
            api: { totalRequests: 2 },
            tokens: { prompt: 4000, cached: 1500, candidates: 600, thoughts: 150 },
          },
        },
      },
    });

    const parsed = parseNeonOutput(sample);
    expect(parsed.model).toBe("gemini-4-neon");
    expect(parsed.input_tokens).toBe(2500);
    expect(parsed.cache_read_tokens).toBe(1500);
    expect(parsed.output_tokens).toBe(600);
    expect(parsed.reasoning_tokens).toBe(150);
    expect(parsed.llm_roundtrips).toBe(2);

    const { breakdown, costSource } = computeCostBreakdown({
      model: parsed.model,
      agent: "neon",
      inputTokens: parsed.input_tokens,
      cacheReadTokens: parsed.cache_read_tokens,
      cacheWriteTokens: 0,
      outputTokens: parsed.output_tokens,
    });
    expect(costSource).toBe("estimated");
    expect(breakdown.total).toBeGreaterThan(0);
  });
});

describe("bench visual verifier & dogfooded report compiler", () => {
  test("passes valid tk2 standalone & embed artifacts and catches defective HTML", async () => {
    const goodSpecHtml = renderArtifactHtml(
      {
        title: "Smoke visual check",
        subtitle: "Valid Calma brief with Pele diagram.",
        blocks: [
          {
            kind: "kpis",
            items: [{ label: "p95", value: "0.18 ms", tone: "good" }],
          },
          {
            kind: "diagram",
            source: "flowchart LR\n  A[Client] --> B[Gateway] --> C[DB]",
          },
        ],
      },
      { standalone: true },
    ).html;

    const goodPath = join(TEMP_ROOT, "good-standalone.html");
    writeFileSync(goodPath, goodSpecHtml, "utf8");

    const embedHtml = renderArtifactHtml(
      {
        title: "Embed check",
        blocks: [{ kind: "callout", title: "Ready", body: "Embed adapts to host theme." }],
      },
      { standalone: false },
    ).html;
    const embedPath = join(TEMP_ROOT, "good-embed.html");
    writeFileSync(embedPath, embedHtml, "utf8");

    const badHtml = `<!doctype html>
<html>
<head><style>
  body { background: #ffffff; color: #111111; margin: 0; }
  .wide { width: 1200px; }
</style></head>
<body>
  <h1>Broken Light-Only Artifact</h1>
  <div class="wide">Forced 1200px overflow</div>
  <svg width="80" height="40" viewBox="0 0 80 40">
    <text x="50" y="25" font-size="16">This SVG label definitely clips past 80px</text>
  </svg>
  <script>console.error("synthetic runtime failure");</script>
</body>
</html>`;
    const badPath = join(TEMP_ROOT, "bad.html");
    writeFileSync(badPath, badHtml, "utf8");

    const goodRes = await verifyArtifactHtml(goodPath);
    expect(goodRes.passed).toBe(true);
    expect(goodRes.dark_mode_supported).toBe(true);
    expect(goodRes.light_mode_supported).toBe(true);

    const embedRes = await verifyArtifactHtml(embedPath);
    expect(embedRes.passed).toBe(true);

    const staticRes = await verifyArtifactHtml(goodPath, { staticOnly: true });
    expect(staticRes.browser_used).toBe(false);
    expect(staticRes.fallback_mode).toBe("static");

    const badRes = await verifyArtifactHtml(badPath);
    expect(badRes.passed).toBe(false);
    if (badRes.browser_used) {
      expect(badRes.console_errors).toBeGreaterThanOrEqual(1);
      expect(badRes.overflow_728_px).toBeGreaterThan(100);
      expect(badRes.overflow_360_px).toBeGreaterThan(500);
      expect(badRes.svg_clipped_texts).toBeGreaterThanOrEqual(1);
      expect(badRes.dark_mode_supported).toBe(false);
    }
  }, 20_000);

  test("compiles a valid dogfooded Calma report that itself passes visual checks", async () => {
    const mkRun = (overrides: Partial<BenchRunResult>): BenchRunResult => ({
      run_id: "r",
      timestamp: "2026-12-14T15:00:00Z",
      case_id: "01-wall-of-synthesis",
      case_category: "synthesis",
      expect_artifact: true,
      agent: "claude",
      model: "claude-sonnet-5",
      mode: "baseline",
      isolated: true,
      status: "ok",
      input_tokens: 2000,
      cache_read_tokens: 0,
      cache_write_tokens: 1200,
      output_tokens: 2800,
      reasoning_tokens: 0,
      cost_usd: 0.035,
      cost_source: "provider",
      cost_breakdown_usd: {
        input: 0.004,
        cache_read: 0,
        cache_write: 0.003,
        output: 0.028,
        total: 0.035,
      },
      llm_roundtrips: 2,
      validation_retries: 0,
      wall_time_ms: 19500,
      history_footprint_tokens: 3400,
      history_footprint_chars: 13600,
      skill_overhead_tokens: 0,
      artifact_produced: true,
      artifact_path: "/tmp/a.html",
      artifact_bytes: 12500,
      abstained_correctly: null,
      artifact_expectation_met: true,
      visual: {
        file_path: "/tmp/a.html",
        passed: false,
        browser_used: true,
        browser_binary: "chrome",
        fallback_mode: "chromium-cdp",
        console_errors: 0,
        page_errors: 0,
        overflow_728_px: 0,
        overflow_360_px: 140,
        svg_count: 1,
        svg_clipped_texts: 1,
        dark_mode_supported: true,
        light_mode_supported: true,
        theme_adapts: true,
        content_height_728: 1200,
        issues: [
          {
            severity: "error",
            check: "overflow",
            viewport: 360,
            message: "Horizontal overflow of 140px at 360px width",
          },
        ],
      },
      final_text_preview: "Done",
      ...overrides,
    });

    const suite: BenchSuiteOutput = {
      schema: "tk2.bench-results/1",
      generated_at: "2026-12-14T15:00:00Z",
      repo_commit: "abc1234",
      skill_overhead_tokens: 1050,
      runs: [
        mkRun({ run_id: "01-base", mode: "baseline" }),
        mkRun({
          run_id: "01-tk2",
          mode: "tk2",
          output_tokens: 680,
          cost_usd: 0.013,
          cost_breakdown_usd: {
            input: 0.004,
            cache_read: 0.0005,
            cache_write: 0.0017,
            output: 0.0068,
            total: 0.013,
          },
          wall_time_ms: 11200,
          history_footprint_tokens: 720,
          history_footprint_chars: 2880,
          skill_overhead_tokens: 1050,
          visual: {
            file_path: "/tmp/b.html",
            passed: true,
            browser_used: true,
            browser_binary: "chrome",
            fallback_mode: "chromium-cdp",
            console_errors: 0,
            page_errors: 0,
            overflow_728_px: 0,
            overflow_360_px: 0,
            svg_count: 1,
            svg_clipped_texts: 0,
            dark_mode_supported: true,
            light_mode_supported: true,
            theme_adapts: true,
            content_height_728: 1100,
            issues: [],
          },
        }),
        mkRun({
          run_id: "05-tk2",
          case_id: "05-simple-control",
          case_category: "control",
          expect_artifact: false,
          mode: "tk2",
          artifact_produced: false,
          artifact_path: null,
          artifact_bytes: 0,
          abstained_correctly: true,
          artifact_expectation_met: true,
          visual: null,
          output_tokens: 90,
          history_footprint_tokens: 95,
        }),
      ],
    };

    const reportDir = join(TEMP_ROOT, "report-out");
    const out = compileReportFromSuite(suite, reportDir);

    expect(existsSync(out.htmlPath)).toBe(true);
    expect(existsSync(out.yamlPath)).toBe(true);
    expect(existsSync(out.mdPath)).toBe(true);
    expect(readFileSync(out.mdPath, "utf8")).toContain("01-wall-of-synthesis");

    const reportVis = await verifyArtifactHtml(out.htmlPath);
    expect(reportVis.passed).toBe(true);
  }, 20_000);
});

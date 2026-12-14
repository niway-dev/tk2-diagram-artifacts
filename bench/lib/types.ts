export type BenchMode = "baseline" | "tk2";

export type AgentTarget = "claude" | "codex" | "neon";

export interface BenchCase {
  id: string;
  title: string;
  category: string;
  expectArtifact: boolean;
  promptInstruction: string;
  body: string;
  filePath: string;
  wordCount: number;
}

export interface VisualIssue {
  severity: "error" | "warn";
  check: "console" | "pageerror" | "overflow" | "svg_clipping" | "theme" | "structure" | "browser";
  message: string;
  viewport?: number;
  theme?: "light" | "dark";
}

export interface VisualCheckResult {
  file_path: string;
  passed: boolean;
  browser_used: boolean;
  browser_binary: string | null;
  fallback_mode: "chromium-cdp" | "static";
  console_errors: number | null;
  page_errors: number | null;
  overflow_728_px: number | null;
  overflow_360_px: number | null;
  svg_count: number;
  svg_clipped_texts: number | null;
  dark_mode_supported: boolean;
  light_mode_supported: boolean;
  theme_adapts: boolean | null;
  content_height_728: number | null;
  issues: VisualIssue[];
}

export interface CostBreakdownUsd {
  input: number;
  cache_read: number;
  cache_write: number;
  output: number;
  total: number;
}

export interface ParsedAgentRun {
  model: string;
  input_tokens: number;
  cache_read_tokens: number;
  cache_write_tokens: number;
  cache_write_1h_tokens: number;
  output_tokens: number;
  reasoning_tokens: number;
  provider_cost_usd: number | null;
  llm_roundtrips: number;
  validation_retries: number;
  history_footprint_chars: number;
  history_footprint_tokens: number;
  artifact_paths_mentioned: string[];
  final_text: string;
  raw_events_count: number;
}

export interface BenchRunResult {
  run_id: string;
  timestamp: string;
  case_id: string;
  case_category: string;
  expect_artifact: boolean;
  agent: AgentTarget;
  model: string;
  mode: BenchMode;
  isolated: boolean;
  status: "ok" | "error" | "skipped";
  error?: string;
  input_tokens: number;
  cache_read_tokens: number;
  cache_write_tokens: number;
  output_tokens: number;
  reasoning_tokens: number;
  cost_usd: number;
  cost_source: "provider" | "estimated";
  cost_breakdown_usd: CostBreakdownUsd;
  llm_roundtrips: number;
  validation_retries: number;
  wall_time_ms: number;
  history_footprint_tokens: number;
  history_footprint_chars: number;
  skill_overhead_tokens: number;
  artifact_produced: boolean;
  artifact_path: string | null;
  artifact_bytes: number;
  abstained_correctly: boolean | null;
  artifact_expectation_met: boolean;
  visual: VisualCheckResult | null;
  final_text_preview: string;
}

export interface BenchSuiteOutput {
  schema: "tk2.bench-results/1";
  generated_at: string;
  repo_commit: string | null;
  skill_overhead_tokens: number;
  runs: BenchRunResult[];
}

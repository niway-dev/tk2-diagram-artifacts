import type { AgentTarget, CostBreakdownUsd } from "./types.ts";

export interface ModelRatesPerMillion {
  key: string;
  input: number;
  output: number;
  cacheRead: number;
  cacheWrite5mMultiplier: number;
  cacheWrite1hMultiplier: number;
}

/**
 * Transparent list-API rates (USD per 1M tokens).
 * Claude rates align with local token-usage/analyze.py; Codex/Gemini rates use
 * published standard-tier API pricing. Provider-reported `total_cost_usd` takes
 * precedence whenever a CLI emits it directly.
 */
export const MODEL_RATES: readonly ModelRatesPerMillion[] = [
  // Anthropic / Claude
  {
    key: "fable",
    input: 10,
    output: 50,
    cacheRead: 0.25,
    cacheWrite5mMultiplier: 1.25,
    cacheWrite1hMultiplier: 2,
  },
  {
    key: "opus-5-5",
    input: 4,
    output: 20,
    cacheRead: 0.2,
    cacheWrite5mMultiplier: 1.25,
    cacheWrite1hMultiplier: 2,
  },
  {
    key: "opus-5",
    input: 5,
    output: 25,
    cacheRead: 0.5,
    cacheWrite5mMultiplier: 1.25,
    cacheWrite1hMultiplier: 2,
  },
  {
    key: "opus-4",
    input: 5,
    output: 25,
    cacheRead: 0.5,
    cacheWrite5mMultiplier: 1.25,
    cacheWrite1hMultiplier: 2,
  },
  {
    key: "sonnet-5-5",
    input: 2,
    output: 10,
    cacheRead: 0.2,
    cacheWrite5mMultiplier: 1.25,
    cacheWrite1hMultiplier: 2,
  },
  {
    key: "sonnet-5",
    input: 2,
    output: 10,
    cacheRead: 0.2,
    cacheWrite5mMultiplier: 1.25,
    cacheWrite1hMultiplier: 2,
  },
  {
    key: "sonnet-4",
    input: 3,
    output: 15,
    cacheRead: 0.3,
    cacheWrite5mMultiplier: 1.25,
    cacheWrite1hMultiplier: 2,
  },
  {
    key: "haiku-5-5",
    input: 0.1,
    output: 0.5,
    cacheRead: 0.01,
    cacheWrite5mMultiplier: 1.25,
    cacheWrite1hMultiplier: 2,
  },
  {
    key: "haiku-4",
    input: 1,
    output: 5,
    cacheRead: 0.1,
    cacheWrite5mMultiplier: 1.25,
    cacheWrite1hMultiplier: 2,
  },
  // OpenAI / Codex
  {
    key: "gpt-5.4",
    input: 2.5,
    output: 15,
    cacheRead: 0.25,
    cacheWrite5mMultiplier: 1,
    cacheWrite1hMultiplier: 1,
  },
  {
    key: "gpt-5.3-codex",
    input: 1.75,
    output: 14,
    cacheRead: 0.175,
    cacheWrite5mMultiplier: 1,
    cacheWrite1hMultiplier: 1,
  },
  {
    key: "gpt-5.2-codex",
    input: 1.75,
    output: 14,
    cacheRead: 0.175,
    cacheWrite5mMultiplier: 1,
    cacheWrite1hMultiplier: 1,
  },
  {
    key: "gpt-5.1-codex",
    input: 1.25,
    output: 10,
    cacheRead: 0.125,
    cacheWrite5mMultiplier: 1,
    cacheWrite1hMultiplier: 1,
  },
  {
    key: "gpt-5-mini",
    input: 0.25,
    output: 2,
    cacheRead: 0.025,
    cacheWrite5mMultiplier: 1,
    cacheWrite1hMultiplier: 1,
  },
  {
    key: "gpt-5",
    input: 1.25,
    output: 10,
    cacheRead: 0.125,
    cacheWrite5mMultiplier: 1,
    cacheWrite1hMultiplier: 1,
  },
  {
    key: "o4-mini",
    input: 1.1,
    output: 4.4,
    cacheRead: 0.275,
    cacheWrite5mMultiplier: 1,
    cacheWrite1hMultiplier: 1,
  },
  {
    key: "o3",
    input: 2,
    output: 8,
    cacheRead: 0.5,
    cacheWrite5mMultiplier: 1,
    cacheWrite1hMultiplier: 1,
  },
  {
    key: "gpt-4.1",
    input: 2,
    output: 8,
    cacheRead: 0.5,
    cacheWrite5mMultiplier: 1,
    cacheWrite1hMultiplier: 1,
  },
  // Google / Gemini / Neon
  {
    key: "gemini-4-neon",
    input: 2,
    output: 12,
    cacheRead: 0.2,
    cacheWrite5mMultiplier: 1,
    cacheWrite1hMultiplier: 1,
  },
  {
    key: "neon",
    input: 2,
    output: 12,
    cacheRead: 0.2,
    cacheWrite5mMultiplier: 1,
    cacheWrite1hMultiplier: 1,
  },
  {
    key: "gemini-3-pro",
    input: 2,
    output: 12,
    cacheRead: 0.2,
    cacheWrite5mMultiplier: 1,
    cacheWrite1hMultiplier: 1,
  },
  {
    key: "gemini-2.5-pro",
    input: 1.25,
    output: 10,
    cacheRead: 0.125,
    cacheWrite5mMultiplier: 1,
    cacheWrite1hMultiplier: 1,
  },
  {
    key: "gemini-2.5-flash",
    input: 0.3,
    output: 2.5,
    cacheRead: 0.03,
    cacheWrite5mMultiplier: 1,
    cacheWrite1hMultiplier: 1,
  },
];

const AGENT_FALLBACK_KEY: Record<AgentTarget, string> = {
  claude: "sonnet-4",
  codex: "gpt-5.3-codex",
  neon: "gemini-4-neon",
};

export function resolveModelRates(model: string, agent: AgentTarget): ModelRatesPerMillion {
  const lower = model.toLowerCase();
  for (const rate of MODEL_RATES) {
    if (lower.includes(rate.key)) {
      return rate;
    }
  }
  const fallbackKey = AGENT_FALLBACK_KEY[agent];
  return MODEL_RATES.find((r) => r.key === fallbackKey) ?? MODEL_RATES[0]!;
}

/**
 * Deterministic zero-dependency token approximation (~4 UTF-8 chars per token).
 * Used for `history_footprint_tokens` and `skill_overhead_tokens` so footprint
 * comparisons across Claude, Codex, and Neon share one consistent ruler.
 */
export function estimateTokens(text: string): number {
  if (!text) return 0;
  return Math.ceil(text.length / 4);
}

export function roundUsd(value: number): number {
  return Math.round(value * 1_000_000) / 1_000_000;
}

export function computeCostBreakdown(params: {
  model: string;
  agent: AgentTarget;
  inputTokens: number;
  cacheReadTokens: number;
  cacheWriteTokens: number;
  cacheWrite1hTokens?: number;
  outputTokens: number;
  providerTotalUsd?: number | null;
}): { breakdown: CostBreakdownUsd; costSource: "provider" | "estimated" } {
  const rates = resolveModelRates(params.model, params.agent);
  const w1h = Math.min(params.cacheWrite1hTokens ?? 0, params.cacheWriteTokens);
  const w5m = Math.max(0, params.cacheWriteTokens - w1h);

  const inputUsd = (params.inputTokens * rates.input) / 1_000_000;
  const cacheReadUsd = (params.cacheReadTokens * rates.cacheRead) / 1_000_000;
  const cacheWriteUsd =
    ((w5m * rates.cacheWrite5mMultiplier + w1h * rates.cacheWrite1hMultiplier) * rates.input) /
    1_000_000;
  const outputUsd = (params.outputTokens * rates.output) / 1_000_000;
  const estimatedTotal = inputUsd + cacheReadUsd + cacheWriteUsd + outputUsd;

  if (
    typeof params.providerTotalUsd === "number" &&
    Number.isFinite(params.providerTotalUsd) &&
    params.providerTotalUsd >= 0
  ) {
    const scale = estimatedTotal > 0 ? params.providerTotalUsd / estimatedTotal : 1;
    return {
      costSource: "provider",
      breakdown: {
        input: roundUsd(inputUsd * scale),
        cache_read: roundUsd(cacheReadUsd * scale),
        cache_write: roundUsd(cacheWriteUsd * scale),
        output: roundUsd(outputUsd * scale),
        total: roundUsd(params.providerTotalUsd),
      },
    };
  }

  return {
    costSource: "estimated",
    breakdown: {
      input: roundUsd(inputUsd),
      cache_read: roundUsd(cacheReadUsd),
      cache_write: roundUsd(cacheWriteUsd),
      output: roundUsd(outputUsd),
      total: roundUsd(estimatedTotal),
    },
  };
}

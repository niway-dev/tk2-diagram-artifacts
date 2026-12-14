import { estimateTokens } from "./pricing.ts";
import type { AgentTarget, ParsedAgentRun } from "./types.ts";

function asRecord(value: unknown): Record<string, unknown> | null {
  return value && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}

function num(value: unknown): number {
  return typeof value === "number" && Number.isFinite(value) ? value : 0;
}

function str(value: unknown): string {
  return typeof value === "string" ? value : "";
}

function extractArtifactPathsFromText(text: string): string[] {
  const found: string[] = [];

  // 1. JSON payload from tk2 render: {"schema":"tk2.render-result/1",...,"path":"/..."}
  const tk2JsonRe = /\{[^{}]*"schema"\s*:\s*"tk2\.render-result\/1"[^{}]*\}/g;
  for (const match of text.matchAll(tk2JsonRe)) {
    try {
      const parsed = JSON.parse(match[0]) as { path?: unknown };
      if (typeof parsed.path === "string" && parsed.path.trim()) {
        found.push(parsed.path.trim());
      }
    } catch {
      // ignore partial JSON
    }
  }

  // 2. Explicit absolute HTML paths (e.g. /tmp/tk2/foo.html or /tmp/tk2-bench-.../artifact.html)
  const htmlPathRe = /(?:^|[\s"'`(])((?:\/[A-Za-z0-9._-]+)+\.html?)(?=$|[\s"'`),;:])/g;
  for (const match of text.matchAll(htmlPathRe)) {
    const candidate = match[1];
    if (candidate) found.push(candidate);
  }

  return found;
}

function parseJsonLines(raw: string): Record<string, unknown>[] {
  const events: Record<string, unknown>[] = [];
  for (const line of raw.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed.startsWith("{")) continue;
    try {
      const parsed = JSON.parse(trimmed);
      const rec = asRecord(parsed);
      if (rec) events.push(rec);
    } catch {
      // skip non-JSON diagnostic lines (e.g. stderr warnings mixed in)
    }
  }
  return events;
}

function isValidationRetrySignal(text: string): boolean {
  return (
    text.includes("tk2.error/1") ||
    text.includes("SPEC_VALIDATION_ERROR") ||
    text.includes("YAML_PARSE_ERROR") ||
    text.includes("INVALID_ARGUMENT") ||
    text.includes("ValidationError")
  );
}

/**
 * Parse `claude -p --output-format stream-json --verbose` NDJSON output.
 */
export function parseClaudeStreamJson(raw: string, fallbackModel = "claude"): ParsedAgentRun {
  const events = parseJsonLines(raw);

  let model = fallbackModel;
  let inputTokens = 0;
  let cacheReadTokens = 0;
  let cacheWriteTokens = 0;
  let cacheWrite1hTokens = 0;
  let outputTokens = 0;
  let reasoningTokens = 0;
  let providerCostUsd: number | null = null;
  let llmRoundtrips = 0;
  let validationRetries = 0;
  let historyChars = 0;
  let finalText = "";
  const artifactPaths: string[] = [];

  // Deduplicate streamed assistant messages by request_id / message.id
  const seenRequests = new Set<string>();
  let fallbackUsageIn = 0;
  let fallbackUsageOut = 0;
  let fallbackUsageCr = 0;
  let fallbackUsageCw = 0;
  let fallbackUsageCw1h = 0;
  let hasResultUsage = false;
  let writeHtmlCount = 0;

  for (const ev of events) {
    const type = str(ev.type);

    if (type === "assistant") {
      const msg = asRecord(ev.message);
      if (!msg) continue;

      const reqKey = str(ev.request_id) || str(msg.id) || str(ev.uuid);
      if (reqKey && !seenRequests.has(reqKey)) {
        seenRequests.add(reqKey);
        llmRoundtrips += 1;
        const msgModel = str(msg.model);
        if (msgModel && msgModel !== "<synthetic>") {
          model = msgModel;
        }
        const u = asRecord(msg.usage);
        if (u) {
          fallbackUsageIn += num(u.input_tokens);
          fallbackUsageOut += num(u.output_tokens);
          fallbackUsageCr += num(u.cache_read_input_tokens);
          const cc = asRecord(u.cache_creation);
          const w1 = cc ? num(cc.ephemeral_1h_input_tokens) : 0;
          const w5 = cc ? num(cc.ephemeral_5m_input_tokens) : num(u.cache_creation_input_tokens);
          fallbackUsageCw += w1 + w5;
          fallbackUsageCw1h += w1;
        }
      }

      const content = Array.isArray(msg.content) ? msg.content : [];
      for (const block of content) {
        const b = asRecord(block);
        if (!b) continue;
        const bType = str(b.type);
        if (bType === "text") {
          const text = str(b.text);
          historyChars += text.length;
          finalText = text;
          artifactPaths.push(...extractArtifactPathsFromText(text));
        } else if (bType === "thinking") {
          const thinking = str(b.thinking);
          // Thinking blocks are not always replayed, but keep track only in reasoning tokens if reported
          void thinking;
        } else if (bType === "tool_use") {
          const toolName = str(b.name);
          const serializedInput = JSON.stringify(b.input ?? {});
          historyChars += toolName.length + serializedInput.length;
          artifactPaths.push(...extractArtifactPathsFromText(serializedInput));

          const inputObj = asRecord(b.input);
          const filePath = inputObj ? str(inputObj.file_path) || str(inputObj.path) : "";
          if (
            (toolName === "Write" || toolName === "Edit" || toolName === "MultiEdit") &&
            /\.html?$/i.test(filePath)
          ) {
            artifactPaths.push(filePath);
            writeHtmlCount += 1;
          }
        }
      }
    } else if (type === "user") {
      const msg = asRecord(ev.message);
      const content = msg && Array.isArray(msg.content) ? msg.content : [];
      for (const block of content) {
        const b = asRecord(block);
        if (!b || str(b.type) !== "tool_result") continue;

        let resultText = "";
        if (typeof b.content === "string") {
          resultText = b.content;
        } else if (Array.isArray(b.content)) {
          resultText = b.content
            .map((item) => {
              const rec = asRecord(item);
              return rec ? str(rec.text) : "";
            })
            .join("\n");
        }
        historyChars += resultText.length;
        artifactPaths.push(...extractArtifactPathsFromText(resultText));

        if (b.is_error === true || isValidationRetrySignal(resultText)) {
          validationRetries += 1;
        }
      }
    } else if (type === "result") {
      hasResultUsage = true;
      const resultText = str(ev.result);
      if (resultText) {
        finalText = resultText;
        artifactPaths.push(...extractArtifactPathsFromText(resultText));
      }
      if (typeof ev.total_cost_usd === "number" && Number.isFinite(ev.total_cost_usd)) {
        providerCostUsd = ev.total_cost_usd;
      }
      if (typeof ev.num_turns === "number" && ev.num_turns > llmRoundtrips) {
        llmRoundtrips = ev.num_turns;
      }

      const modelUsage = asRecord(ev.modelUsage);
      if (modelUsage) {
        const entries = Object.entries(modelUsage);
        if (entries.length > 0) {
          const [firstModelName] = entries[0]!;
          if (firstModelName && firstModelName !== "<synthetic>") {
            model = firstModelName;
          }
          let sumIn = 0;
          let sumOut = 0;
          let sumCr = 0;
          let sumCw = 0;
          let sumCw1h = 0;
          let sumThink = 0;
          for (const [, val] of entries) {
            const mu = asRecord(val);
            if (!mu) continue;
            sumIn += num(mu.inputTokens);
            sumOut += num(mu.outputTokens);
            sumCr += num(mu.cacheReadInputTokens);
            sumCw += num(mu.cacheCreationInputTokens);
            sumCw1h += num(mu.cacheCreationEphemeral1hInputTokens);
            sumThink += num(mu.thinkingTokens);
          }
          inputTokens = sumIn;
          outputTokens = sumOut;
          cacheReadTokens = sumCr;
          cacheWriteTokens = sumCw;
          cacheWrite1hTokens = sumCw1h;
          reasoningTokens = sumThink;
        }
      } else {
        const u = asRecord(ev.usage);
        if (u) {
          inputTokens = num(u.input_tokens);
          outputTokens = num(u.output_tokens);
          cacheReadTokens = num(u.cache_read_input_tokens);
          const cc = asRecord(u.cache_creation);
          const w1 = cc ? num(cc.ephemeral_1h_input_tokens) : 0;
          const w5 = cc ? num(cc.ephemeral_5m_input_tokens) : num(u.cache_creation_input_tokens);
          cacheWriteTokens = w1 + w5;
          cacheWrite1hTokens = w1;
          const details = asRecord(u.output_tokens_details);
          reasoningTokens = details ? num(details.thinking_tokens) : 0;
        }
      }
    }
  }

  if (!hasResultUsage) {
    inputTokens = fallbackUsageIn;
    outputTokens = fallbackUsageOut;
    cacheReadTokens = fallbackUsageCr;
    cacheWriteTokens = fallbackUsageCw;
    cacheWrite1hTokens = fallbackUsageCw1h;
  }

  // In baseline mode, overwriting the same HTML file multiple times indicates a fix retry
  if (validationRetries === 0 && writeHtmlCount > 1) {
    validationRetries = writeHtmlCount - 1;
  }

  const dedupedPaths = [...new Set(artifactPaths)];

  return {
    model,
    input_tokens: inputTokens,
    cache_read_tokens: cacheReadTokens,
    cache_write_tokens: cacheWriteTokens,
    cache_write_1h_tokens: cacheWrite1hTokens,
    output_tokens: outputTokens,
    reasoning_tokens: reasoningTokens,
    provider_cost_usd: providerCostUsd,
    llm_roundtrips: Math.max(llmRoundtrips, events.length > 0 ? 1 : 0),
    validation_retries: validationRetries,
    history_footprint_chars: historyChars,
    history_footprint_tokens: estimateTokens("x".repeat(historyChars)),
    artifact_paths_mentioned: dedupedPaths,
    final_text: finalText,
    raw_events_count: events.length,
  };
}

/**
 * Parse `codex exec --json` NDJSON output.
 */
export function parseCodexJsonl(raw: string, fallbackModel = "gpt-5.3-codex"): ParsedAgentRun {
  const events = parseJsonLines(raw);

  let model = fallbackModel;
  let inputTokens = 0;
  let cacheReadTokens = 0;
  let cacheWriteTokens = 0;
  let outputTokens = 0;
  let reasoningTokens = 0;
  let turnCompletedCount = 0;
  let toolExecutions = 0;
  let validationRetries = 0;
  let historyChars = 0;
  let finalText = "";
  const artifactPaths: string[] = [];

  for (const ev of events) {
    const type = str(ev.type);

    if (type === "thread.started") {
      const m = str(ev.model);
      if (m) model = m;
    } else if (type === "item.completed") {
      const item = asRecord(ev.item);
      if (!item) continue;
      const itemType = str(item.type);

      if (itemType === "agent_message") {
        const text = str(item.text);
        historyChars += text.length;
        finalText = text;
        artifactPaths.push(...extractArtifactPathsFromText(text));
      } else if (itemType === "command_execution") {
        toolExecutions += 1;
        const command = str(item.command);
        const output = str(item.aggregated_output);
        historyChars += command.length + output.length;
        artifactPaths.push(...extractArtifactPathsFromText(command));
        artifactPaths.push(...extractArtifactPathsFromText(output));

        const exitCode = typeof item.exit_code === "number" ? item.exit_code : 0;
        if (exitCode !== 0 || isValidationRetrySignal(output)) {
          validationRetries += 1;
        }
      } else if (itemType === "file_change") {
        toolExecutions += 1;
        const serialized = JSON.stringify(item);
        historyChars += serialized.length;
        artifactPaths.push(...extractArtifactPathsFromText(serialized));
      }
    } else if (type === "turn.completed") {
      turnCompletedCount += 1;
      const u = asRecord(ev.usage);
      if (u) {
        // Codex reports `input_tokens` inclusive of `cached_input_tokens`
        const rawIn = num(u.input_tokens);
        const cached = num(u.cached_input_tokens);
        const cw = num(u.cache_write_input_tokens);
        inputTokens += Math.max(0, rawIn - cached);
        cacheReadTokens += cached;
        cacheWriteTokens += cw;
        outputTokens += num(u.output_tokens);
        reasoningTokens += num(u.reasoning_output_tokens);
      }
    }
  }

  // Each tool execution requires a model roundtrip before the final agent_message
  const llmRoundtrips = Math.max(turnCompletedCount, toolExecutions + (finalText ? 1 : 0));

  return {
    model,
    input_tokens: inputTokens,
    cache_read_tokens: cacheReadTokens,
    cache_write_tokens: cacheWriteTokens,
    cache_write_1h_tokens: 0,
    output_tokens: outputTokens,
    reasoning_tokens: reasoningTokens,
    provider_cost_usd: null,
    llm_roundtrips: llmRoundtrips,
    validation_retries: validationRetries,
    history_footprint_chars: historyChars,
    history_footprint_tokens: estimateTokens("x".repeat(historyChars)),
    artifact_paths_mentioned: [...new Set(artifactPaths)],
    final_text: finalText,
    raw_events_count: events.length,
  };
}

/**
 * Parse Neon / Gemini CLI output (`agy -p --output-format stream-json` or `gemini --output-format json`).
 */
export function parseNeonOutput(raw: string, fallbackModel = "gemini-4-neon"): ParsedAgentRun {
  const trimmed = raw.trim();

  // Case 1: Single JSON object from `gemini --output-format json`
  if (trimmed.startsWith("{") && !trimmed.includes("\n{")) {
    try {
      const obj = JSON.parse(trimmed) as Record<string, unknown>;
      const stats = asRecord(obj.stats);
      const models = stats ? asRecord(stats.models) : null;
      const responseText = str(obj.response) || str(obj.result) || str(obj.text);

      if (models || obj.usageMetadata) {
        let model = fallbackModel;
        let inputTokens = 0;
        let cacheReadTokens = 0;
        let outputTokens = 0;
        let reasoningTokens = 0;
        let roundtrips = 1;

        if (models) {
          const entries = Object.entries(models);
          if (entries.length > 0) {
            model = entries[0]![0];
            for (const [, mVal] of entries) {
              const mRec = asRecord(mVal);
              const tokens = mRec ? asRecord(mRec.tokens) : null;
              const api = mRec ? asRecord(mRec.api) : null;
              if (tokens) {
                const prompt = num(tokens.prompt);
                const cached = num(tokens.cached);
                inputTokens += Math.max(0, prompt - cached);
                cacheReadTokens += cached;
                outputTokens += num(tokens.candidates);
                reasoningTokens += num(tokens.thoughts);
              }
              if (api && num(api.totalRequests) > 0) {
                roundtrips = Math.max(roundtrips, num(api.totalRequests));
              }
            }
          }
        } else {
          const um = asRecord(obj.usageMetadata);
          if (um) {
            const prompt = num(um.promptTokenCount);
            const cached = num(um.cachedContentTokenCount);
            inputTokens = Math.max(0, prompt - cached);
            cacheReadTokens = cached;
            outputTokens = num(um.candidatesTokenCount);
            reasoningTokens = num(um.thoughtsTokenCount);
          }
        }

        const historyChars = responseText.length;
        return {
          model,
          input_tokens: inputTokens,
          cache_read_tokens: cacheReadTokens,
          cache_write_tokens: 0,
          cache_write_1h_tokens: 0,
          output_tokens: outputTokens,
          reasoning_tokens: reasoningTokens,
          provider_cost_usd: null,
          llm_roundtrips: roundtrips,
          validation_retries: isValidationRetrySignal(responseText) ? 1 : 0,
          history_footprint_chars: historyChars,
          history_footprint_tokens: estimateTokens(responseText),
          artifact_paths_mentioned: [...new Set(extractArtifactPathsFromText(responseText))],
          final_text: responseText,
          raw_events_count: 1,
        };
      }
    } catch {
      // fall through to stream-json parser
    }
  }

  // Case 2: NDJSON stream-json from `agy -p --output-format stream-json` (Claude-compatible events)
  const parsed = parseClaudeStreamJson(raw, fallbackModel);
  if (parsed.raw_events_count > 0) {
    return parsed;
  }

  // Case 3: Plain text fallback
  const historyChars = trimmed.length;
  return {
    model: fallbackModel,
    input_tokens: 0,
    cache_read_tokens: 0,
    cache_write_tokens: 0,
    cache_write_1h_tokens: 0,
    output_tokens: estimateTokens(trimmed),
    reasoning_tokens: 0,
    provider_cost_usd: null,
    llm_roundtrips: trimmed ? 1 : 0,
    validation_retries: 0,
    history_footprint_chars: historyChars,
    history_footprint_tokens: estimateTokens(trimmed),
    artifact_paths_mentioned: [...new Set(extractArtifactPathsFromText(trimmed))],
    final_text: trimmed,
    raw_events_count: 0,
  };
}

export function parseAgentOutput(
  agent: AgentTarget,
  raw: string,
  fallbackModel?: string,
): ParsedAgentRun {
  switch (agent) {
    case "claude":
      return parseClaudeStreamJson(raw, fallbackModel ?? "claude");
    case "codex":
      return parseCodexJsonl(raw, fallbackModel ?? "gpt-5.3-codex");
    case "neon":
      return parseNeonOutput(raw, fallbackModel ?? "gemini-4-neon");
  }
}

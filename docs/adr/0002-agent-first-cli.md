# ADR 0002: Agent-First CLI Contract & File-Path Delivery

- **Status:** Accepted
- **Date:** 2026-12-14

## Context

The primary user of the `tk2` CLI is an AI coding agent—not a human typing flags interactively. Traditional human-first CLIs break agent loops in four predictable ways:

1. Interactive prompts hang unattended tool calls.
2. Unstructured prose error messages force multiple blind retries.
3. Printing raw HTML or SVG to `stdout` floods the agent's context window with thousands of low-value tokens.
4. Discovering CLI capabilities or wiring instructions into a repository requires manual copy-paste.

## Decision

Design `packages/cli` (`tk2`) around an explicit **agent-first contract**:

1. **Versioned JSON on `stdout` by default.** Every command (`render`, `validate`, `schema`, `skills install`, `init`, `doctor`) emits one deterministic JSON object carrying a `schema` discriminator (`tk2.<cmd>-result/1`). Raw HTML/SVG is never printed unless `-o -` is explicitly passed.
2. **File-path delivery.** `tk2 render -` reads YAML from `stdin`, writes the compiled artifact to disk (temp file or `-o <path>`), and returns `{ schema, path, format, theme, lang, blocks, diagrams, bytes }`. Agents pass `path` straight to ADE viewers (`html_preview` / `html_render`, static artifact hosts, or PR attachments), cutting token usage by ~85–90% compared to inline HTML/SVG.
3. **Structured errors and stable exit codes.** All failures emit `tk2.error/1` with a machine-readable `code` and `issues: [{ path, message, hint }]`. Exit codes are fixed: `0` success, `1` runtime/I/O error, `2` CLI usage or spec validation error.
4. **Zero interactive prompts.** Every option is an explicit flag; `--help` and `--version` never touch disk or network.
5. **Built-in agent distribution & discovery.**
   - `tk2 schema [block]` returns compact grammar for a single block on demand.
   - `tk2 skills install` installs `skills/tk2/SKILL.md` globally or per-project.
   - `tk2 init` idempotently manages a `<!-- tk2:begin --> ... <!-- tk2:end -->` pointer block in `AGENTS.md` or `CLAUDE.md`.
   - `tk2 doctor` verifies runtime, Pele rendering, and skill installation in one JSON call.

## Consequences

- **Positive:** Agents recover from YAML mistakes in a single retry; context windows stay clean; host integrations (T3 Code, Threadbear, CI, GitHub PRs) remain decoupled from `tk2` internals; contract tests can assert exact schemas and exit codes.
- **Trade-off:** Humans inspecting raw output in a terminal must pass `-o -` or open the returned `path` (or pass `--standalone` for a browser-ready page with a Light/Dark toggle).

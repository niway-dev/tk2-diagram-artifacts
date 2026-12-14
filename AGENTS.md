# AGENTS.md — tk2-diagram-artifacts

- **Single source of truth for green:** `bun run verify` (`oxlint`, `oxfmt --check`, `tsgo`, `bun test`, `bun run build`).
- **Visual design system:** Pure **Calma** only (Light & Dark). Do not introduce alternative visual styles or Trazo-style ruler bars.
- **Runtime dependency budget:** `@tk2/core` has one runtime dependency (`pele`) for rendering plus browser-safe YAML parsing (`yaml` or `Bun.YAML`). Keep the core browser-compatible so `apps/web` runs the live playground client-side with zero backend.
- **CLI contract:** Agent-first only. Default stdout is versioned JSON (`tk2.*-result/1`); errors are structured JSON (`tk2.error/1`) with field paths and fix hints; zero interactive prompts.
- **Docs single home:** Reference docs live in `docs/`; `apps/web` links or imports them instead of duplicating prose.
- **Public skill:** `skills/tk2/SKILL.md` is the public distribution unit; keep it compact, trigger-first, and synced with `packages/cli` commands.

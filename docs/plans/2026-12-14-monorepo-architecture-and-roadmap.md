# tk2-diagram-artifacts — Monorepo Architecture & Rollout Plan (Draft)

- **Status:** Draft (awaiting approval before Phase 1 migration)
- **Date:** 2026-12-14
- **Design system:** Calma only (Light & Dark, zero Trazo variants)
- **Reference conventions:** `monorepo-template` (Bun workspaces + Turborepo + `oxlint`/`oxfmt` + `verify` gate + Astro docs) and `wachiman` (agent-first CLI JSON contracts, exit codes, `docs/agents.md`, public `skills/` with `skills install` + managed `AGENTS.md` pointer block)

---

## 1. Product thesis

`tk2` (*Tiktu* — Quechua sureño for drawing: creativity and simplicity) is an **agent-first, local-first visual artifact compiler** paired with a **public skill** and a **web home/docs app**:

1. **Agents are the primary CLI user** — nobody hand-types YAML in a terminal. Every command speaks structured JSON, returns actionable fix hints on validation errors, adapts UI labels to the spec's `lang`, and outputs a file path (saving ~85–90% tokens compared to hand-written HTML/SVG).
2. **Public skill owns visual judgment** — teaches any model (Claude, Gemini/Neon, Codex/ChatGPT) *when* to stay in plain Markdown vs. *when* to pick a structured table, bar/delta chart, Pele UML/flow diagram, inventory grid, or decision box.
3. **One core engine powers both CLI and Web** — `@tk2/core` depends only on `pele` (0 sub-deps, MIT) and compiles the exact same Calma HTML/SVG in the CLI binary and inside `apps/web` (home, live playground, and component docs — zero drifted screenshots).

---

## 2. Target folder architecture

```text
tk2-diagram-artifacts/
├── package.json                 # Bun workspaces (apps/*, packages/*), catalog:, single `verify` gate
├── bunfig.toml                  # linker = "isolated"
├── turbo.json                   # build, dev, check-types, lint, test
├── .oxlintrc.json               # oxlint rules (from monorepo-template)
├── .oxfmtrc.json                # oxfmt formatting rules
├── lefthook.yml                 # pre-commit (oxfmt + oxlint), commit-msg (Conventional Commits), pre-push (verify)
├── AGENTS.md                    # Repo-local engineering rules (concise, points to docs/)
├── README.md                    # Public overview + quick install for agents & humans
│
├── packages/
│   ├── config/                  # @tk2/config — shared tsconfig.base.json (strict, tsgo-compatible)
│   │   ├── package.json
│   │   └── tsconfig.base.json
│   │
│   ├── core/                    # @tk2/core — pure TS engine, 1 runtime dep (`pele`)
│   │   ├── package.json
│   │   ├── tsconfig.json
│   │   └── src/
│   │       ├── index.ts         # Public API exports
│   │       ├── schema.ts        # ArtifactSpec types + structured validator (field path + hint)
│   │       ├── i18n.ts          # Localized UI chrome (en, es, pt, fr, auto fallback)
│   │       ├── calma.ts         # Pure Calma design tokens (Light & Dark) + --pele-* bridge
│   │       ├── pele.ts          # Pele SVG renderer + adaptive node tones (highlight/good/warn/dashed)
│   │       ├── markdown-table.ts# Markdown table parser + inline badges + row/col highlight
│   │       ├── blocks.ts        # 12 Calma block renderers (solid & stacked bars only; no Trazo ruler)
│   │       └── render.ts        # Embed HTML (T3 Code/Threadbear), Standalone HTML, and SVG output
│   │
│   └── cli/                     # tk2 — agent-first CLI package (npm publishable + compiled binary)
│       ├── package.json         # bin: { tk2: "./bin/tk2.js" }, publishConfig: public
│       ├── bin/
│       │   └── tk2.js           # Thin launcher shim (mirroring wachiman) or compiled dist/tk2
│       └── src/
│           ├── cli.ts           # Subcommand router + JSON-first stdout/stderr
│           ├── formats.ts       # Versioned JSON schemas (tk2.render-result/1, tk2.error/1, ...)
│           ├── commands/
│           │   ├── render.ts    # `tk2 render <file|->` -> JSON { schema, path, blocks, diagrams, bytes }
│           │   ├── validate.ts  # `tk2 validate <file|->` -> JSON { schema, ok, issues[] }
│           │   ├── schema.ts    # `tk2 schema [block]` -> compact grammar / JSON schema per block
│           │   ├── skills.ts    # `tk2 skills install [--global|--project]`
│           │   ├── init.ts      # `tk2 init` -> idempotent <!-- tk2:begin/end --> pointer in AGENTS.md/CLAUDE.md
│           │   └── doctor.ts    # `tk2 doctor` -> verifies Bun, Pele, skill install, PATH
│           └── help.ts          # Per-command help without touching disk/network
│
├── skills/                      # Public agent skill (installable via `tk2 skills install` or skills CLI)
│   └── tk2/
│       └── SKILL.md             # Trigger-first frontmatter + decision matrix + YAML cheat sheet + ADE delivery
│
├── apps/
│   └── web/                     # Astro 5 site (Home + Live Playground + Block Gallery + Docs)
│       ├── package.json         # Imports @tk2/core directly for live compiled examples
│       ├── astro.config.mjs     # Astro 5 + Starlight (or Astro landing + Starlight docs)
│       ├── wrangler.jsonc       # Cloudflare Workers static assets deploy (like monorepo-template & wachiman)
│       └── src/
│           ├── pages/
│           │   ├── index.astro  # Home: problem -> 20-line YAML -> live Calma output + install snippet
│           │   └── playground.astro # Client-side YAML -> Pele + Calma live preview (zero backend)
│           ├── components/      # Reusable Astro components (live Tk2Preview, theme toggle)
│           └── content/docs/    # Links/imports reference docs (single source of truth in docs/)
│
├── examples/                    # Canonical YAML specs shared by tests, CLI, skill & web playground
│   ├── architecture-brief.yaml  # Full 8-block decision brief
│   ├── offline-sync.yaml        # Diagram + compare + metrics
│   ├── comparison-table.yaml    # Enhanced Markdown comparison table showcase
│   └── uml-sequence.yaml        # Pele sequence + state + ER diagrams
│
├── docs/                        # Single source of truth for reference documentation
│   ├── cli.md                   # Commands, flags, JSON schemas, exit codes
│   ├── agents.md                # Agent-first recipes, token math, ADE delivery matrix
│   ├── blocks.md                # Visual decision matrix + all 12 blocks reference
│   ├── adr/                     # Numbered Architecture Decision Records (0001..N)
│   ├── specs/                   # Feature specs (YYYY-MM-DD-<slug>-design.md)
│   └── plans/                   # Rollout plans (this document)
│
├── scripts/
│   └── install-local.sh         # Contributor symlink helper (`~/.local/bin/tk2` + `~/.agents/skills/tk2`)
│
└── test/                        # Repo-wide integration & packaging checks (mirroring wachiman)
    ├── package.test.ts          # Verifies `npm pack` / published files allowlist & bin shim
    └── cli-contract.test.ts     # Verifies exit codes & versioned JSON schemas across all commands
```

---

## 3. Agent-first CLI contract (`packages/cli`)

Every design choice assumes an **AI agent** is the caller:

| Aspect | Contract |
| --- | --- |
| **Stdout** | Always one deterministic, versioned JSON object (`schema: "tk2.<cmd>-result/1"`). Never dumps raw HTML unless `-o -` is passed. |
| **Errors** | Structured JSON (`schema: "tk2.error/1"`, `code`, `issues: [{ path, message, hint }]`) so an agent fixes invalid YAML in 1 retry without guessing. |
| **Exit codes** | `0` = success · `1` = unexpected engine/IO error · `2` = invalid CLI args or YAML validation failure. |
| **Zero prompts** | Strictly non-interactive. Every option has an explicit flag. |
| **Language-aware (`lang`)** | Spec supports `lang: "en" \| "es" \| "pt" \| "fr"` (default `"en"` in core, auto-matching prompt language in skill). All built-in UI chrome (`Copy`, `Recommended`, `Unchanged`, `Action`, `Not decided`, `Deliverables`) localizes automatically. |
| **Discovery & setup** | `tk2 schema [block]` returns compact grammar for 1 block on demand; `tk2 skills install` installs `skills/tk2/SKILL.md`; `tk2 init` writes an idempotent `<!-- tk2:begin --> ... <!-- tk2:end -->` trigger block to `AGENTS.md`/`CLAUDE.md`. |

---

## 4. Public Skill & Visual Decision Matrix (`skills/tk2/SKILL.md`)

Following `wachiman`'s trigger-first skill pattern (with explicit negatives so agents never overuse visuals):

- **Trigger when:** synthesizing ≥2 sources/subagents, comparing ≥3 metrics/deltas, explaining a topology/flow of ≥3 services, presenting a multi-column comparison, or asking for a decision with trade-offs + CTA.
- **Do NOT trigger for:** lookups, single numbers, yes/no questions, 2-item text comparisons, or short code snippets.
- **Decision rule inside the skill:**
  - *Executive status (2–4 key figures)* → `kpis`
  - *Topology / inventory of services (with untouched items)* → `grid` or `layers`
  - *Flows, UML sequence, state machine, ER, timeline, gantt* → `diagram` (Pele / Mermaid 12.1 + adaptive `highlight`/`good`/`warn`/`dashed`)
  - *Numeric benchmarks or additive deltas (`+SSO`)* → `metrics` (solid horizontal or stacked delta bars — pure Calma)
  - *Multi-criteria comparison (≥3 rows × ≥3 columns)* → `table` (Markdown table + `[ok:]`/`[warn:]`/`[accent:]`/`[muted:]` badges + `highlightCol`/`highlightRows`)
  - *Binary/ternary trade-off options* → `compare`
  - *Critical risk / warning* → `callout`
  - *Ready-to-use command / draft / post* → `copybox`
  - *Pending approval / CTA* → `decision`
- **Hard rule:** *"Never hand-write HTML or SVG. Choose the blocks, pipe YAML to `tk2 render -`, and pass the returned `path` to your ADE viewer."*

---

## 5. Phased rollout plan

| Phase | Scope | Exit criteria (`bun run verify`) |
| --- | --- | --- |
| **Phase 1 — Monorepo foundation & `@tk2/core`** | Migrate prototype into Bun + Turborepo workspaces (`packages/config`, `packages/core`), remove Trazo `ruler` style (pure Calma only), add `i18n.ts` (`en`/`es` + custom), add `oxlint`/`oxfmt` + `tsgo` + `lefthook.yml`. | `bun run verify` green (`oxlint`, `oxfmt --check`, `tsgo`, `bun test`). |
| **Phase 2 — Agent-first CLI (`packages/cli`)** | Versioned JSON schemas (`tk2.*-result/1`), structured validation hints, `render`/`validate`/`schema [block]`/`skills install`/`init`/`doctor`, binary build (`dist/tk2`) + Node launcher shim, `test/cli-contract.test.ts` + `test/package.test.ts`. | All contract & packaging tests pass; `tk2 render -` < 50ms. |
| **Phase 3 — Public Skill & Reference Docs** | Finalize `skills/tk2/SKILL.md` (with full table vs bar vs UML decision matrix), `docs/cli.md`, `docs/agents.md`, `docs/blocks.md`, ADRs (`0001-pele-and-calma.md`, `0002-agent-first-cli.md`), and canonical `examples/`. | Skill installs cleanly via `tk2 skills install`; `tk2 init` idempotency tested. |
| **Phase 4 — Web Home, Docs & Live Playground (`apps/web`)** | Astro 5 app with: Home landing page (live Calma demos compiled from `examples/` via `@tk2/core`), interactive browser Playground (YAML → live Pele + Calma preview with Light/Dark toggle, zero backend), Block Gallery, and Docs powered by `docs/`, deployable via Cloudflare `wrangler.jsonc`. | `bun run build` builds `apps/web` cleanly; zero broken links; dark & light visual checks pass. |
| **Phase 5 — Release & Ecosystem Integration** | `release-please` config, GitHub Actions (`verify` gate on Linux), npm publish readiness (`tk2-diagram-artifacts` / `tk2`), and optional link from `cs-tack`. | Clean `npm pack` verified; ready to publish publicly. |

# ADR 0001: Pele Rendering Engine & Pure Calma Design System

- **Status:** Accepted
- **Date:** 2026-12-14

## Context

`tk2` compiles compact YAML specifications into visual artifacts (KPIs, comparison tables, bar/delta charts, UML/graph diagrams, and decision cards) for AI coding agents and a static browser playground (`apps/web`).

Two constraints shape the rendering core (`@tk2/core`):

1. **Speed and portability:** Rendering must run synchronously in milliseconds inside a compiled CLI binary *and* directly in a browser with zero backend. Standard Mermaid.js requires a DOM or headless Chromium, adding hundreds of megabytes and seconds of cold start.
2. **Visual restraint and legibility:** Agent-generated briefs fail when they introduce competing visual themes, hardcoded hex colors that break in dark mode, or decorative chrome that obscures the actual decision.

## Decision

1. **Adopt [`pele`](https://github.com/obsidianmd/pele) as the sole diagram renderer.** Pele is MIT-licensed, synchronous, zero-dependency, supports Mermaid 12.1 diagram families (`flowchart`, `sequenceDiagram`, `stateDiagram-v2`, `erDiagram`, `timeline`, `gantt`, `mindmap`, `classDiagram`), and styles output through CSS custom properties (`--pele-*`).
2. **Standardize on a single design system: Pure Calma (Light & Dark).** `@tk2/core` ships one cohesive palette and typography scale with automatic `prefers-color-scheme` support plus explicit `light` / `dark` overrides. `--tk-*` tokens bridge directly onto `--pele-*` so embedded SVGs share the exact surface, border, line, and accent colors as surrounding cards and tables.
3. **Keep diagram emphasis theme-adaptive.** Rather than putting hardcoded `style Node fill:#...` lines inside Mermaid source, `diagram` blocks accept semantic node ID lists (`highlight`, `good`, `warn`, `dashed`) compiled into scoped CSS rules referencing Calma variables.
4. **Keep `@tk2/core` browser-safe with minimal dependencies.** Only `pele` (SVG rendering) and `yaml` (browser-safe YAML parsing) are runtime dependencies so `packages/cli` and `apps/web` execute the exact same compiler.

## Consequences

- **Positive:** Sub-50ms offline rendering with zero headless browser; guaranteed visual parity between CLI output and the web playground; automatic dark/light adaptation across both HTML blocks and Pele SVGs; zero style-flag sprawl (solid horizontal bars and stacked delta bars only).
- **Trade-off:** Diagram syntax coverage follows Pele's Mermaid support matrix rather than every experimental Mermaid.js plugin, and users cannot switch between multiple visual themes—consistency is chosen deliberately over theme customization.

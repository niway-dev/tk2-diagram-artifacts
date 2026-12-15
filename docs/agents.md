# Agent-First Guide

`tk2` is designed for AI coding agents first. Instead of burning output tokens hand-coding HTML, CSS, and SVG diagrams—or dumping walls of Markdown tables that lose hierarchy—an agent writes a short YAML spec, compiles it locally with `tk2`, and delivers the returned file path.

## 1. Core workflow

1. **Decide whether a visual beats Markdown.** Use `tk2` when synthesizing >=2 sources/subagents, comparing >=3 metrics or options, explaining a flow/topology of >=3 services, or presenting a decision with trade-offs and a CTA. Keep simple lookups, single numbers, yes/no answers, and short code snippets in plain Markdown.
2. **Pipe YAML to `tk2 render -`.** Never create throwaway `.yaml` files on disk when piping via heredoc works cleanly.
3. **Read the JSON result.** Capture `path` from `tk2.render-result/1`. If exit code is `2`, fix the exact `issues[].path` using `issues[].hint` and re-run once.
4. **Deliver by path.** Pass `path` to your host's artifact viewer—never paste compiled HTML back into the conversation context.
5. **Keep follow-up prose minimal.** State only what the visual omits; never repeat the title, subtitle, or table contents.

## 2. Token-saving math

Why compiling YAML to a file path matters for every turn:

| Approach | Agent output tokens | Context pollution | Theme & layout consistency |
| --- | ---: | --- | --- |
| Hand-written HTML + CSS + SVG | ~2,500–4,500 tokens | Entire HTML sits in transcript | Varies every turn; dark mode breaks easily |
| `tk2 render -` (20–35 lines YAML) | **~220–380 tokens** | **~60 tokens** (JSON `{ path, blocks, bytes }`) | Deterministic Light & Dark theme + Pele SVG |

Passing `path` instead of raw HTML cuts visual artifact token cost by **~85–90%** and eliminates broken SVG coordinates and contrast bugs.

## 3. Installing the skill and managed pointer block

Install the public skill (`skills/tk2/SKILL.md`) once so any compatible agent discovers it:

```bash
tk2 skills install --global
```

To wire a short, non-intrusive trigger pointer into a repository's `AGENTS.md` or `CLAUDE.md`, run:

```bash
tk2 init                 # updates AGENTS.md
tk2 init --file CLAUDE.md
```

`tk2 init` wraps its pointer in idempotent markers:

```markdown
<!-- tk2:begin -->
## Visual briefs (`tk2`)
When synthesizing >=2 sources/subagents, comparing >=3 benchmarks/deltas, explaining a topology/flow of >=3 services, or presenting a decision with trade-offs and a CTA (or when asked for a diagram/artifact), load the `tk2` skill and render via `tk2 render -` instead of hand-coding HTML/SVG. Keep simple lookups, single numbers, and short code snippets in plain Markdown.
<!-- tk2:end -->
```

Re-running `tk2 init` replaces only the content between `<!-- tk2:begin -->` and `<!-- tk2:end -->`, preserving all other instructions in the file.

## 4. Multi-language rules (`lang`)

`@tk2/core` localizes all built-in UI labels (`Copy`, `Copied`, `Draft`, `Unchanged:`, `Recommended`, `Pending decision`, `Action`, `Deliverables:`, `Not decided`, theme toggle labels) automatically from `lang`:

| Context | Recommended `lang` |
| --- | --- |
| Interactive chat brief | Match the user's language (`en`, `es`, `pt`, or `fr`; BCP-47 tags like `es-PE` resolve to `es`) |
| Pull requests, RFCs, repository docs | `en` (or the repository's documentation language) |

## 5. ADE delivery matrix

| Host / Environment | Command | How to deliver |
| --- | --- | --- |
| **T3 Code** | `tk2 render -` | Call `html_preview(path)` to inspect the rendered PNG and `contentHeight`, then call `html_render(path, height: contentHeight)`. |
| **Threadbear / HTML artifact hosts** | `tk2 render -` | Pass the generated static HTML `path` directly to the host's HTML artifact renderer. |
| **GitHub PRs, issues, Markdown docs** | `tk2 render - --format svg -o docs/arch.svg` | Commit or attach the standalone themed SVG (also accepts raw `.mmd` files). |
| **Standalone browser / sharing** | `tk2 render - --standalone -o /tmp/brief.html` | Open or share the self-contained HTML file with built-in Light/Dark toggle. |
| **Plain terminal (no T3 Code, no artifact host)** | `tk2 render - --open` | Render with `--open` (implies `--standalone`), then give the `file://` `url` from the JSON in the reply and summarize key takeaways in 2–3 bullets. If `opened` is `false` (SSH, headless), report `path` instead: the link only helps a reader on the same machine. |

## 6. On-demand schema discovery

Avoid pasting full block docs into agent prompts. When an agent needs the exact fields for a single block, it calls:

```bash
tk2 schema table
tk2 schema diagram
```

# Trigger Rule for AGENTS.md / CLAUDE.md

Paste these lines into your global agent instructions (`AGENTS.md`, `CLAUDE.md`, or `~/.gemini/` rules) so any agent triggers `tk2` automatically only when a visual beats Markdown:

```markdown
## Visual briefs (`tk2`)
When synthesizing ≥2 sources/subagents, comparing ≥3 benchmarks/deltas, explaining a topology/flow of ≥3 services, or presenting a decision with trade-offs and a CTA (or when asked for a diagram/artifact), load the `tk2` skill and render via `tk2 render -` instead of writing a wall of Markdown or hand-coded HTML. Keep simple answers, single numbers, and short code snippets in plain Markdown.
```

# tk2-cli (`tk2`)

Agent-first, local-first CLI that compiles compact YAML specs (~20 lines) into
self-contained visual artifacts: Light/Dark HTML pages, UI wireframes,
annotated screenshots, and crisp [Pele](https://www.npmjs.com/package/pele)
SVG diagrams. Everything renders on your machine; no network. The only process
it ever spawns is your OS file opener, and only when you pass `--open`.

Runs on Node >= 20 and Bun. Two runtime dependencies (`pele`, `yaml`), zero
install scripts.

## Install

```bash
npm i -g tk2-cli        # or: bun add -g tk2-cli
npx tk2-cli doctor      # no install needed
```

## Quick start

```bash
cat > spec.yaml <<'YAML'
title: "Which sync strategy fits offline edits?"
blocks:
  - kind: diagram
    highlight: [Merge]
    source: |
      flowchart LR
        Client[Client] --> Merge[CRDT Merge] --> Store[Store]
  - kind: callout
    tone: good
    title: "Recommendation"
    body: "Item-level CRDT merge preserves parallel edits."
YAML

tk2 validate spec.yaml      # check the spec, get structured issues on failure
tk2 render spec.yaml        # writes the HTML artifact, prints tk2.render-result/1 JSON
tk2 render - < spec.yaml    # read the spec from stdin
tk2 render spec.yaml --open # also open the page in your default browser
tk2 schema [blockKind]      # block reference for agents
```

## Commands

| Command                | Purpose                                                      |
| ---------------------- | ------------------------------------------------------------ |
| `tk2 render <spec>`    | Compile a spec to HTML (or SVG with `-f svg`) |
| `tk2 validate <spec>`  | Validate a spec without rendering                            |
| `tk2 schema [kind]`    | Print block schemas and examples as JSON                     |
| `tk2 grid <image>`     | Overlay a calibration grid on a screenshot                   |
| `tk2 init`             | Add tk2 instructions to an agent file                        |
| `tk2 skills install`   | Install the bundled agent skill                              |
| `tk2 doctor`           | Check runtime, Pele rendering, skill, and PATH               |

Output is machine-readable JSON (`tk2.*-result/1`); errors go to stderr as
`tk2.error/1` with exit code 1 (engine) or 2 (invalid input).

## Agent skill

```bash
tk2 skills install --global              # ~/.agents, ~/.claude, other ~/.claude-* profiles
tk2 skills install --project ./my-repo   # <repo>/.claude/skills/tk2
```

The package ships the exact `skills/tk2/SKILL.md` used by the repository.

## Links

- Docs and playground: https://tk2.niway.dev
- Source and issues: https://github.com/niway-dev/tk2-diagram-artifacts

MIT © Niway Dev

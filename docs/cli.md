# CLI Reference

`tk2` is a non-interactive, local-first CLI designed for AI agents and scripts. Every command emits a single deterministic, versioned JSON object to `stdout` (unless `-o -` explicitly requests raw HTML/SVG) and uses stable exit codes.

## Install

```bash
npm i -g tk2-cli       # or: bun add -g tk2-cli (or run once: npx tk2-cli --help)
tk2 skills install     # installs /tk2 globally for your agents
tk2 doctor             # verifies runtime, Pele rendering, skill & PATH
```

Requires Node.js >= 20 or Bun >= 1.4.5. The package has two runtime dependencies (`pele`, `yaml`), no install scripts, and makes no network calls at runtime. In the published package, the only process it spawns is the OS file opener, and only when you pass `--open`. Agents: follow [agent-install.md](agent-install.md); audit details are in [on-your-machine.md](on-your-machine.md).

## Global rules

- **Zero prompts:** Every behavior is controlled by explicit flags or stdin.
- **No stdout pollution:** Raw HTML/SVG is written to disk and referenced by `path` in JSON unless `-o -` is passed.
- **Help & version:** `tk2 --help`, `tk2 <command> --help`, and `tk2 --version` never touch disk or network.

## Commands

### `tk2 render <file|->`

Compiles a YAML or JSON `ArtifactSpec` (or a raw `.mmd` Mermaid file when `--format svg` is used) into self-contained HTML or themed standalone SVG. Local image paths in `annotate` blocks are embedded automatically as base64 data URIs.

```bash
# Pipe YAML from stdin (default: embed-ready HTML in temp file)
tk2 render - < examples/offline-sync.yaml

# Standalone browser page with Light/Dark toggle
tk2 render examples/architecture-brief.yaml --standalone -o /tmp/brief.html

# Themed standalone SVG for PRs or Markdown docs
tk2 render examples/uml-sequence.yaml --format svg --theme light -o /tmp/sequence.svg

# Write the page and open it in the default browser (plain terminal, no viewer)
tk2 render examples/architecture-brief.yaml --open
```

| Flag | Values | Default | Description |
| --- | --- | --- | --- |
| `-o, --output` | `<path>` \| `-` | temp file | Output file path. Pass `-` to write raw HTML/SVG directly to `stdout`. |
| `--format` | `html` \| `svg` | `html` | Output format. `svg` renders the first `diagram` block (or a raw `.mmd` input). |
| `--standalone` | boolean | `false` | Adds full-page canvas padding and a Light/Dark toggle button. |
| `--theme` | `auto` \| `light` \| `dark` | spec `theme` or `auto` | Color theme (`svg` defaults to `light`). |
| `--lang` | `en` \| `es` \| `pt` \| `fr` | spec `lang` or `en` | Overrides UI chrome language (`Copy`, `Recommended`, `Unchanged`, `Action`, etc.). |
| `--open` | boolean | `false` | After writing the file, open it with the OS opener (`open` on macOS, `xdg-open` on Linux and other Unix, `start` on Windows), detached. Implies `--standalone` for `--format html`; with `--format svg` it opens the SVG file. Cannot be combined with `-o -`. |

#### `--open`

`--open` is for a plain terminal with no viewer: the agent writes the page, the OS shows it, and the reply links the `url`. Behavior:

- Without `--open`, nothing is spawned and stdout is unchanged apart from the additive `url` field.
- The result stays exactly one JSON object on `stdout`. The opener's own output is discarded.
- A missing or failing opener never fails the render. Exit code stays `0`, and the payload carries `"opened": false` plus a short one-line `"openError"`. On success it carries `"opened": true`. `opened` and `openError` are absent without `--open`.
- `-o -` writes nothing to disk, so `--open -o -` exits `2` with `INVALID_ARGUMENT`.

Success payload (`tk2.render-result/1`):

```json
{
  "schema": "tk2.render-result/1",
  "path": "/tmp/tk2/where-should-the-new-share-button-go-a1b2c3d4.html",
  "url": "file:///tmp/tk2/where-should-the-new-share-button-go-a1b2c3d4.html",
  "format": "html",
  "theme": "auto",
  "lang": "en",
  "blocks": 3,
  "diagrams": 1,
  "bytes": 28410
}
```

`url` is the absolute `file://` URL of `path`, percent-encoded for spaces and non-ASCII characters; paste it into a reply as a clickable link. With `--open`, the payload also carries `"opened": true` (or `"opened": false, "openError": "..."`).

**Schema versioning.** Adding `url`, `opened`, and `openError` is additive, so the result schemas stay `tk2.render-result/1` and `tk2.grid-result/1` (no version bump). Consumers must ignore fields they do not know. A rename, removal, or type change of an existing field would be a new `/2`.

### `tk2 grid <image-path>`

Overlays a labeled 10×10 (`0–100%`) coordinate ruler on any local screenshot and reports its detected pixel dimensions (`width`, `height`) so an agent can place `annotate` markers accurately without guessing.

```bash
tk2 grid ./screenshot.png
tk2 grid ./screenshot.png --open   # also open the calibrated page in the browser
```

| Flag | Default | Description |
| --- | --- | --- |
| `-o, --output` | temp file | Output HTML path, or `-` to stream raw HTML to `stdout`. |
| `--theme` | `auto` | `auto`, `light`, or `dark`. |
| `--standalone` | `false` | Adds the page header and Light/Dark toggle. |
| `--open` | `false` | Open the written page with the OS opener, as for `render`. Implies `--standalone`. Cannot be combined with `-o -`. |

Success payload (`tk2.grid-result/1`):

```json
{
  "schema": "tk2.grid-result/1",
  "ok": true,
  "path": "/tmp/tk2/grid-screenshot-a1b2c3d4.html",
  "url": "file:///tmp/tk2/grid-screenshot-a1b2c3d4.html",
  "width": 1329,
  "height": 1022,
  "bytes": 248120
}
```

### `tk2 validate <file|->`

Parses and validates a spec without rendering HTML or SVG. Useful in CI or pre-flight checks.

```bash
tk2 validate examples/comparison-table.yaml
```

Success payload (`tk2.validate-result/1`):

```json
{
  "schema": "tk2.validate-result/1",
  "ok": true,
  "blocks": 3,
  "diagrams": 0,
  "lang": "en"
}
```

On invalid input, exits with code `2` and emits `tk2.error/1` with `issues[]`.

### `tk2 schema [block]`

Prints the compact spec grammar for all 13 blocks or a single block (e.g., `tk2 schema table`, `tk2 schema annotate`). Designed so agents fetch one block's fields on demand without loading full documentation.

```bash
tk2 schema
tk2 schema metrics
```

Success payload (`tk2.schema-result/1`):

```json
{
  "schema": "tk2.schema-result/1",
  "blocks": ["metrics"],
  "locales": ["en", "es", "pt", "fr"],
  "tones": ["neutral", "accent", "good", "warn", "muted"],
  "spec": { "...": "..." }
}
```

### `tk2 skills install`

Installs the public `skills/tk2/SKILL.md` skill so agents discover `/tk2`. By default it copies the skill into `~/.agents/skills/tk2` and `~/.claude/skills/tk2`, and into any existing `~/.claude-*` or `$CLAUDE_CONFIG_DIR` skill directories.

```bash
tk2 skills install
tk2 skills install --project ./my-repo
tk2 skills install --symlink
```

| Flag | Default | Description |
| --- | --- | --- |
| `--global` | default | Installs into the global agent skill directories listed above. Implied when `--project` is absent. |
| `--project <dir>` | none | Also installs into `<dir>/.claude/skills/tk2`. |
| `--copy` | default | Copies the skill files (works from an npm install). |
| `--symlink` | `false` | Symlinks the skill directory instead; needs a local clone of this repository. Conflicts with `--copy`. |

Success payload (`tk2.skills-install-result/1`):

```json
{
  "schema": "tk2.skills-install-result/1",
  "ok": true,
  "mode": "copy",
  "targets": ["/home/user/.agents/skills/tk2", "/home/user/.claude/skills/tk2"],
  "source": "bundled:skills/tk2/SKILL.md"
}
```

### `tk2 init`

Idempotently writes or updates a managed `<!-- tk2:begin --> ... <!-- tk2:end -->` trigger pointer in `AGENTS.md` or `CLAUDE.md`. Re-running `tk2 init` updates only the managed block without touching surrounding instructions.

```bash
tk2 init
tk2 init --file CLAUDE.md
```

| Flag | Default | Description |
| --- | --- | --- |
| `--file` | `AGENTS.md` | Target instruction file (`AGENTS.md`, `CLAUDE.md`, or custom path). |

Success payload (`tk2.init-result/1`):

```json
{
  "schema": "tk2.init-result/1",
  "path": "/path/to/repo/AGENTS.md",
  "action": "updated"
}
```

### `tk2 doctor`

Checks local health: Node.js >= 20 or Bun >= 1.4.5, a Pele SVG render smoke test, the installed global skill, and `tk2` on `PATH`. It exits `0` only when every check passes.

```bash
tk2 doctor
```

Success payload (`tk2.doctor-result/1`):

```json
{
  "schema": "tk2.doctor-result/1",
  "ok": true,
  "checks": [
    { "name": "runtime", "ok": true, "detail": "Node.js 22.11.0" },
    { "name": "pele-render", "ok": true, "detail": "rendered smoke-test SVG (4210 bytes)" },
    { "name": "skill-installed", "ok": true, "detail": "/home/user/.agents/skills/tk2/SKILL.md" },
    { "name": "tk2-in-path", "ok": true, "detail": "/usr/local/bin/tk2" }
  ]
}
```

## Error schema (`tk2.error/1`)

All failures emit a single JSON object with a stable `code` and optional structured `issues[]` so an agent can repair invalid YAML in one retry:

```json
{
  "schema": "tk2.error/1",
  "code": "VALIDATION_ERROR",
  "message": "Invalid tk2 spec",
  "issues": [
    {
      "path": "blocks[0].source",
      "message": "required non-empty Mermaid/Pele diagram source",
      "hint": "e.g. flowchart LR, sequenceDiagram, stateDiagram-v2, erDiagram"
    }
  ]
}
```

## Exit codes

| Code | Meaning | Typical cause |
| --- | --- | --- |
| `0` | Success | Command completed and emitted `tk2.<cmd>-result/1`. |
| `1` | Runtime / I/O error | Missing input file, unwritable output path, or Pele render failure. |
| `2` | Usage / validation error | Unknown flag, malformed YAML/JSON, or `SpecValidationError`. |

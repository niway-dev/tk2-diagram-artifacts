#!/usr/bin/env bash
# Install the packed `@niway-dev/tk2` tarball the way a user would and check that it runs on Node alone. No
# model call and no registry write.
#
# `@niway-dev/tk2` (packages/cli) depends only on `pele` and `yaml`, has no install scripts and does not need
# Bun. This script proves that: it unpacks the tarball, drops its `dependencies` (npm cannot omit a
# regular dependency), installs that copy globally from an empty cache with the registry on a closed
# port and --ignore-scripts, then copies the two dependencies in from this checkout's node_modules
# (exactly the files npm would have placed; run `bun install` first). Every command then runs with a
# PATH that holds `node` and nothing else, so a hidden `bun` requirement fails here.
#
#   scripts/verify-package.sh                  pack packages/cli (run `bun run build:cli` first) and verify it
#   scripts/verify-package.sh --tarball FILE   verify an existing tarball (what the release workflow does)
#
# Needs bash, node >= 20, npm and tar. Contributors can run it locally; nothing here writes to a registry.
set -euo pipefail

root="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd -P)"
cli="$root/packages/cli"
tarball=""
while [[ $# -gt 0 ]]; do
  case "$1" in
    --tarball) tarball="${2:?--tarball needs a file}"; shift 2 ;;
    *) echo "usage: verify-package.sh [--tarball FILE]" >&2; exit 2 ;;
  esac
done

work="$(mktemp -d "${TMPDIR:-/tmp}/tk2-verify.XXXXXX")"
trap 'rm -rf "$work"' EXIT
ok() { echo "ok    $*"; }
fail() { echo "FAIL  $*" >&2; exit 1; }

export npm_config_cache="$work/cache"
export npm_config_update_notifier=false
dead_registry="http://127.0.0.1:9"

sha256_file() { node -e 'const c=require("crypto"),f=require("fs");console.log(c.createHash("sha256").update(f.readFileSync(process.argv[1])).digest("hex"))' "$1"; }
sha256_stdin() { node -e 'const c=require("crypto");const h=c.createHash("sha256");process.stdin.on("data",d=>h.update(d)).on("end",()=>console.log(h.digest("hex")))'; }

# --- the tarball -------------------------------------------------------------------------------

if [[ -z "$tarball" ]]; then
  [[ -f "$cli/dist/cli.js" ]] || fail "packages/cli/dist/cli.js is missing: run \`bun run build:cli\` first"
  mkdir "$work/pack"
  name="$(cd "$cli" && npm pack --pack-destination "$work/pack" --json --ignore-scripts | node -e 'let s="";process.stdin.on("data",d=>s+=d).on("end",()=>console.log(JSON.parse(s)[0].filename))')"
  tarball="$work/pack/$name"
fi
[[ -f "$tarball" ]] || fail "no tarball at $tarball"
# Absolute, because the npm exec check below runs from another directory.
tarball="$(cd "$(dirname "$tarball")" && pwd -P)/$(basename "$tarball")"
ok "tarball $(basename "$tarball") sha256 $(sha256_file "$tarball")"

# --- contents ----------------------------------------------------------------------------------

tar -tzf "$tarball" >"$work/contents.txt" || fail "could not list the tarball"
for packed in package/bin/tk2.js package/dist/cli.js package/skills/tk2/SKILL.md package/README.md package/LICENSE package/package.json; do
  grep -qxF "$packed" "$work/contents.txt" || fail "the tarball does not contain $packed"
done
if grep -E '\.test\.ts$' "$work/contents.txt" >"$work/leaked.txt"; then
  fail "the tarball contains test files: $(head -n 3 "$work/leaked.txt" | tr '\n' ' ')"
fi
if grep -E '^package/src(/|$)' "$work/contents.txt" >"$work/leaked.txt"; then
  fail "the tarball contains package/src/: $(head -n 3 "$work/leaked.txt" | tr '\n' ' ')"
fi
ok "tarball contains bin/tk2.js, dist/cli.js, skills/tk2/SKILL.md, README.md and LICENSE, and no src/ or *.test.ts"

repo_skill="$root/skills/tk2/SKILL.md"
[[ -f "$repo_skill" ]] || fail "no $repo_skill in the checkout"
repo_skill_hash="$(sha256_stdin <"$repo_skill")"
packed_skill_hash="$(tar -xzOf "$tarball" package/skills/tk2/SKILL.md | sha256_stdin)" || fail "could not hash the packed SKILL.md"
[[ -n "$packed_skill_hash" && "$packed_skill_hash" == "$repo_skill_hash" ]] \
  || fail "the packed skills/tk2/SKILL.md differs from the repository's skills/tk2/SKILL.md (run \`bun run build:cli\`)"
ok "packed SKILL.md is byte-identical to skills/tk2/SKILL.md"

mkdir "$work/unpacked"
tar -xzf "$tarball" -C "$work/unpacked"
node -e '
  const p = JSON.parse(require("fs").readFileSync(process.argv[1] + "/package/package.json", "utf8"));
  const errors = [];
  if (p.name !== "@niway-dev/tk2") errors.push(`name is ${JSON.stringify(p.name)}, expected "@niway-dev/tk2"`);
  if (p.private !== false) errors.push(`private is ${JSON.stringify(p.private)}, expected false`);
  const deps = p.dependencies || {};
  if (Object.keys(deps).sort().join(",") !== "pele,yaml") errors.push(`dependencies are ${JSON.stringify(deps)}, expected exactly pele and yaml`);
  for (const [name, range] of Object.entries(deps)) {
    if (/^(workspace|catalog):/.test(range)) errors.push(`dependency ${name} is still ${JSON.stringify(range)}`);
  }
  for (const hook of ["install", "preinstall", "postinstall"]) {
    if (p.scripts && p.scripts[hook] !== undefined) errors.push(`the package declares a ${hook} script`);
  }
  if (errors.length) { console.error(errors.join("\n")); process.exit(1); }
' "$work/unpacked" || fail "package.json of the tarball is not publishable"
ok "package.json: name @niway-dev/tk2, private false, dependencies pele and yaml with concrete ranges, no install scripts"

# --- install it with a closed registry ---------------------------------------------------------

# The tarball without its dependencies: drop `dependencies` and repack.
node -e 'const fs=require("fs"),f=process.argv[1]+"/package/package.json",p=JSON.parse(fs.readFileSync(f,"utf8"));delete p.dependencies;fs.writeFileSync(f,JSON.stringify(p,null,2)+"\n")' "$work/unpacked"
tar -czf "$work/tk2-nodeps.tgz" -C "$work/unpacked" package

prefix="$work/prefix"
npm install --global --prefix "$prefix" --offline --registry "$dead_registry" --ignore-scripts --no-audit --no-fund "$work/tk2-nodeps.tgz" >/dev/null
installed="$prefix/lib/node_modules/@niway-dev/tk2"
[[ -f "$installed/package.json" ]] || installed="$prefix/node_modules/@niway-dev/tk2" # Windows layout
[[ -f "$installed/package.json" ]] || fail "npm i -g did not install @niway-dev/tk2 under $prefix"
version="$(node -p 'require(process.argv[1]).version' "$installed/package.json")"
ok "npm i -g of the tarball (without its dependencies) installed @niway-dev/tk2 $version without a registry"

bin="$prefix/bin"
[[ -e "$bin/tk2" ]] || bin="$prefix" # Windows layout

# Copies the two dependencies from this checkout into <dest>/node_modules, the way npm would have
# laid them out. The workspace links packages with bunfig.toml `linker = "isolated"`, so a package
# sits in a workspace's node_modules as a symlink; -L copies what it points to.
copy_dependencies() {
  local dest="$1" pkg dir found
  for pkg in pele yaml; do
    found=""
    for dir in "$root/packages/cli/node_modules" "$root/packages/core/node_modules" "$root/node_modules"; do
      if [[ -f "$dir/$pkg/package.json" ]]; then found="$dir/$pkg"; break; fi
    done
    [[ -n "$found" ]] || fail "$pkg is not installed in this checkout: run \`bun install\` first"
    rm -rf "$dest/node_modules/$pkg"
    mkdir -p "$dest/node_modules"
    cp -RL "$found" "$dest/node_modules/$pkg"
  done
}
copy_dependencies "$installed"

# PATH holds node and nothing else (plus the installed bin directory), so no `bun` is found.
nobun="$work/node-only"
mkdir "$nobun"
# process.execPath is the real binary even when `node` on PATH is a version-manager shim.
ln -s "$(node -p process.execPath)" "$nobun/node"
mkdir -p "$work/home" "$work/cwd"
tk2_path="$bin:$nobun"
# Runs tk2 with only node on PATH, a fixture HOME and no ambient agent configuration directory.
tk2() {
  (cd "$work/cwd" && env -u CLAUDE_CONFIG_DIR -u BUN_INSTALL HOME="$work/home" USERPROFILE="$work/home" PATH="$tk2_path" tk2 "$@")
}
# JSON helper: json_check <file> <js expression over r that must be truthy> <description>
json_check() {
  node -e '
    const r = JSON.parse(require("fs").readFileSync(process.argv[1], "utf8"));
    if (!eval(process.argv[2])) { console.error(JSON.stringify(r, null, 2)); process.exit(1); }
  ' "$1" "$2" || fail "$3"
}

if PATH="$nobun" command -v bun >/dev/null 2>&1; then fail "bun is on the node-only PATH"; fi

got="$(tk2 --version)" || fail "tk2 --version did not run with only node on PATH"
[[ "$got" == "tk2 $version" ]] || fail "tk2 --version printed '$got', expected 'tk2 $version'"
ok "only node on PATH: tk2 --version -> $got"

tk2 schema diagram >"$work/schema.json" || fail "tk2 schema diagram failed"
json_check "$work/schema.json" 'r.schema === "tk2.schema/1" && r.blocks && r.blocks.diagram' "tk2 schema diagram is not a tk2.schema/1 document with blocks.diagram"
ok "tk2 schema diagram -> tk2.schema/1 with blocks.diagram"

cat >"$work/flow.yaml" <<'SPEC'
title: "Verify the tarball"
subtitle: "A flowchart rendered from stdin by the installed package."
blocks:
  - kind: diagram
    highlight: [Render]
    source: |
      flowchart LR
        Pack[Pack] --> Install[Install offline] --> Render[Render]
SPEC
tk2 render - <"$work/flow.yaml" >"$work/render.json" || fail "tk2 render - failed"
json_check "$work/render.json" 'r.schema === "tk2.render-result/1" && r.ok === true && typeof r.path === "string"' "tk2 render - did not return an ok tk2.render-result/1 with a path"
rendered="$(node -p 'JSON.parse(require("fs").readFileSync(process.argv[1], "utf8")).path' "$work/render.json")"
[[ "$rendered" == /* ]] || rendered="$work/cwd/$rendered"
[[ -s "$rendered" ]] || fail "tk2 render - reported $rendered, which does not exist"
grep -q '<svg' "$rendered" || fail "the rendered file $rendered has no <svg"
ok "tk2 render - (YAML on stdin) -> tk2.render-result/1, $(basename "$rendered") contains <svg"

tk2 skills install --global >"$work/skills.out" 2>&1 || { cat "$work/skills.out" >&2; fail "tk2 skills install --global failed"; }
for dest in "$work/home/.agents/skills/tk2/SKILL.md" "$work/home/.claude/skills/tk2/SKILL.md"; do
  [[ -f "$dest" ]] || fail "tk2 skills install --global did not write $dest"
  cmp -s "$dest" "$repo_skill" || fail "$dest differs from skills/tk2/SKILL.md"
done
ok "tk2 skills install --global -> ~/.agents/skills/tk2 and ~/.claude/skills/tk2, byte-identical to SKILL.md"

tk2 doctor >"$work/doctor.json" || { cat "$work/doctor.json" >&2; fail "tk2 doctor exited non-zero against a fixture home"; }
json_check "$work/doctor.json" 'r.schema === "tk2.doctor-result/1" && r.ok === true' "tk2 doctor did not report ok"
for check in runtime pele-render skill-installed tk2-in-path; do
  json_check "$work/doctor.json" "(r.checks || []).some((c) => (c.id || c.name) === \"$check\" && c.ok === true)" "tk2 doctor check $check is missing or not ok"
done
ok "tk2 doctor -> tk2.doctor-result/1, ok, with runtime, pele-render, skill-installed and tk2-in-path ok"

# --- npm exec from a project -------------------------------------------------------------------

# An npm exec run that can only succeed from an installed copy: the tarball goes into a project's
# node_modules, the registry is a closed port and the cache is empty, so a registry download would
# fail with ENOTCACHED instead of being the thing under test.
project="$work/project"
mkdir "$project"
(
  cd "$project"
  npm init -y >/dev/null
  npm install --offline --registry "$dead_registry" --ignore-scripts --no-audit --no-fund "$work/tk2-nodeps.tgz" >/dev/null
  copy_dependencies "$project/node_modules/@niway-dev/tk2"
  got="$(npm exec --offline --registry "$dead_registry" -- tk2 --version)"
  [[ "$got" == "tk2 $version" ]] || { echo "FAIL  npm exec tk2 --version printed '$got'" >&2; exit 1; }
) || fail "npm exec -- tk2 --version failed from the installed copy"
ok "npm exec -- tk2 --version from the installed copy, no registry -> tk2 $version"

echo "verified @niway-dev/tk2 $version"

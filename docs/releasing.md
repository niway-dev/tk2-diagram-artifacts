# Releasing

For the maintainer. One merge publishes the npm package `@niway-dev/tk2` (providing the `tk2` CLI) and deploys
[tk2.niway.dev](https://tk2.niway.dev). Releases are automated with
[release-please](https://github.com/googleapis/release-please); your job is to read and merge the
release pull request.

The published package is `@niway-dev/tk2`, in `packages/cli/`. It depends only on `pele` and `yaml`, has no
install scripts and runs on Node 20 or later and on Bun 1.4.5 or later. The workspace root
(`tk2-diagram-artifacts`) is private and is never published.

The latest release is the version in `.release-please-manifest.json` and the newest entry of
`CHANGELOG.md`; this page does not repeat it so that it cannot go stale.

## How a release happens

1. Changes land on `main` with Conventional Commit titles. `feat:` is a minor bump, `fix:` a
   patch, and `feat!:` or a `BREAKING CHANGE:` footer a major one.
2. On every push to `main`, `.github/workflows/release-please.yml` opens or updates one pull
   request that bumps the version and adds a section to `CHANGELOG.md`.
3. You review the notes and merge that pull request. release-please then creates the tag and a
   GitHub Release.
4. In the same workflow run, three more jobs start. They live in `release-please.yml` on purpose:
   a workflow cannot `needs:` a job of another file, and a tag created with `GITHUB_TOKEN` does
   not start a workflow on `push: tags`.

| Job | What it does | Authority |
| --- | --- | --- |
| `verify-release` | Checks out the tagged SHA, checks that `packages/cli/package.json` is named `@niway-dev/tk2` at the released version, runs `bun install --frozen-lockfile` and `bun run verify`, packs the tarball with `npm pack`, runs `scripts/verify-package.sh` on that exact tarball, logs its SHA-256 and uploads it as the `tk2-tarball` artifact (kept 30 days) | `contents: read` |
| `publish` | `needs: [release-please, verify-release]`; downloads that tarball, checks its version, requires npm 11.5.1 or later, runs `npm publish ./<tarball> --provenance --access public` (`--tag next` for a pre-release version) | `id-token: write`, environment `npm` |
| `deploy-web` | `needs: [release-please, verify-release]`; builds `apps/web` and deploys it to `tk2.niway.dev` on Cloudflare Workers | environment `production` |

There is no `NPM_TOKEN` secret anywhere. npm accepts the workflow's OpenID Connect identity
(trusted publishing), and the provenance statement names the workflow run and the tagged commit.
The tarball that `scripts/verify-package.sh` checked is byte for byte the tarball that is
published.

## One-time bootstrap by the owner

Nothing in this repository can do these steps; the first release fails at `publish` until they are
done.

1. **Create the GitHub environment `npm`** (Settings, Environments). Do not add required
   reviewers or a wait timer: the job runs on every release and would wait for an approval.
2. **Publish `@niway-dev/tk2` once by hand.** npmjs.com only offers the Trusted Publisher setting on a
   package that already exists, so the workflow cannot publish the very first version:

   ```sh
   npm login
   bun run build:cli
   cd packages/cli
   npm publish --access public --provenance=false
   ```

   Run `scripts/verify-package.sh` first (below) so the first version is the one CI would ship.
3. **Add the trusted publisher.** On npmjs.com, open `@niway-dev/tk2`, Settings, Trusted Publisher, and
   choose GitHub Actions with repository `niway-dev/tk2-diagram-artifacts`, workflow file
   `release-please.yml`, environment `npm`.

The `production` environment keeps the other release secrets (`RELEASE_PLEASE_TOKEN`,
`CLOUDFLARE_API_TOKEN`, `CLOUDFLARE_ACCOUNT_ID`). `release-please` and `deploy-web` declare it, so
do not add required reviewers or a wait timer to it either.

## If `publish` fails

If `publish` fails after the tag exists (the registry was down, the trusted publisher was not set
yet) and that version is not on npm, use "Re-run failed jobs" on that run. It publishes the same
tarball from the same `tk2-tarball` artifact, so nothing is rebuilt and the tag does not move. Do
not move or delete the tag. If the artifact has expired (30 days), ship the fix as a new release.

npm cannot publish an existing version twice. If a version was already published by hand (the
bootstrap step), its `publish` run stays failed; the next version validates the trusted
publisher.

## Verify the package locally

Contributors can check the packaging without publishing:

```sh
bun install
bun run build:cli
scripts/verify-package.sh                     # packs packages/cli and verifies it
scripts/verify-package.sh --tarball FILE      # verifies a tarball you already have
```

The script checks the tarball contents (`bin/tk2.js`, `dist/cli.js`, `skills/tk2/SKILL.md`,
`README.md`, `LICENSE`; no `src/` or `*.test.ts`; `SKILL.md` byte-identical to the repository's),
checks `package.json` (name `@niway-dev/tk2`, not private, dependencies exactly `pele` and `yaml` with no
`workspace:` or `catalog:` ranges, no install scripts), then installs the tarball globally into a
temporary prefix with a closed registry and an empty cache. With only `node` on `PATH` (no `bun`)
it runs `tk2 --version`, `tk2 schema diagram`, `tk2 render -`, `tk2 skills install --global` into
a fixture home and `tk2 doctor`, and an offline `npm exec -- tk2 --version`. CI runs it on every
pull request and push. No command in this repository writes to a registry except the `publish`
job.

To try your clone as the real command instead, run `scripts/install-local.sh` (it builds, then
links `tk2` into `~/.local/bin` and the skill into the agent skill folders;
`--uninstall` removes only those links). It refuses to run from a linked worktree. People who
installed the package use `npm i -g @niway-dev/tk2 && tk2 skills install`.

## What release notes show

Only some commit types reach the notes; `release-please-config.json` lists them. A change
committed as `docs:` or `ci:` does not appear, even when a consumer cares about it. When a
release includes such a change, use a visible type (`fix:`, `feat:`) or add a line to the release
notes by hand, right before merging the release pull request, because release-please regenerates
the pull request when new commits land on `main`.

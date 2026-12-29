# Releasing

> Note: this is a document primarily intended for maintainers at Infinite Red.

## Versioning and release branches

CircleCI runs `yarn release:tags --push` on `master`, `beta`, and `alpha`. Use `yarn release:tags:local` to preview a stable release from the current commit. Pass `--branch beta` or `--branch alpha` to preview a prerelease.

The release command uses Nx affected to select workspaces from the triggering commit and its first parent. It determines each candidate's bump from commits that touch its directory since its latest reachable `<workspace>@<version>` tag. `feat` bumps the minor version, breaking changes bump the major version, and other commits bump the patch version. `docs` and `release` commits skip version bumps.

A release run must never publish from a commit that is behind its branch. If a newer commit lands first, the older run fails without pushing anything. The next run also checks each first-parent commit since the last release commit and adds any workspace that the commit's own run should have released. This covers superseded, failed, and canceled runs, and earlier commits in a multi-commit push. `[skip ci]` commits do not select workspaces. Their changes ship the next time a later commit selects the same workspace.

A workspace without a release tag starts from the version in its `package.json`. Its first changelog covers every commit since the workspace was added.

The desktop app also gets a patch bump when commits since its last release only change libraries listed in its workspace dependencies. This includes the private `reactotron-mcp` workspace. The example app and private workspace do not receive release tags.

Nx Release updates manifests and project changelogs, then creates one release commit with a tag for each released workspace. Keep workspace dependency ranges as `workspace:*`. CircleCI pushes the commit before pushing each tag individually. Rerun a failed tag job for the same triggering commit to publish any missing tags.

## Publishing artifacts

Each published tag triggers CircleCI to build and publish the corresponding artifacts. Library tags publish to npm under `latest`, `beta`, or `alpha`. Desktop tags publish installers to GitHub Releases.

Run `yarn test:release` to rehearse release commits, tags, first releases, superseded runs, and a partial-push retry in a temporary repository.

## npm Authentication (Trusted Publishing via OIDC)

npm packages are published using [npm Trusted Publishing](https://docs.npmjs.com/trusted-publishers/) — CircleCI mints a short-lived OIDC token that Yarn 4.14+ exchanges for a single-use publish token. There is no long-lived `NPM_TOKEN` to rotate.

### How it works in CI

The `release_package` job in `.circleci/config.yml` runs two steps:

1. **Mint npm OIDC token** — runs `circleci run oidc get --claims '{"aud":"npm:registry.npmjs.org"}'` and exports the result as `NPM_ID_TOKEN`.
2. **Release to npm and github** — `yarn release:artifacts $CIRCLE_TAG` calls `scripts/release.artifacts.mjs`. The script (not Yarn) exchanges `NPM_ID_TOKEN` for a single-use npm publish token via a direct `POST` to `https://registry.npmjs.org/-/npm/v1/oidc/token/exchange/package/<name>`, then exposes the result as `NPM_TOKEN` so `.yarnrc.yml`'s `npmAuthToken: "${NPM_TOKEN-}"` picks it up at config-load time. Finally it invokes `yarn npm publish`.

The reason the script does the exchange rather than Yarn: Yarn 4.14.1's `yarn npm publish` gates the OIDC code path on `GITHUB_ACTIONS || GITLAB_CI`, even though its `getOidcToken` helper already handles `CIRCLECI`. The companion fix is tracked upstream at [yarnpkg/berry#7122](https://github.com/yarnpkg/berry/pull/7122). Once Yarn ships the one-line gate fix and we bump, the exchange block in `release.artifacts.mjs` can be deleted and `yarn npm publish` will pick up `NPM_ID_TOKEN` directly.

The job still requires the `reactotron-npm-context` CircleCI context for `$GITHUB_TOKEN` (used to create the GitHub release).

### Adding a trusted publisher to a new package

When publishing a new `reactotron-*` package, configure its Trusted Publisher on npm before the first release tag, otherwise the publish will fail with a "no trusted publisher configured" error.

For each package:

1. Navigate to `https://www.npmjs.com/package/<pkg>/access`.
2. Scroll to "Trusted Publisher" and select **CircleCI**.
3. Fill in the org/project/context IDs (ask a maintainer for current values; they live in the CircleCI project settings, not in this repo).
4. Save.

`npm trust` (npm v11.10.0+) supports batch configuration after `npm login`. See [npm bulk trusted publishing config](https://github.blog/changelog/2026-02-18-npm-bulk-trusted-publishing-config-and-script-security-now-generally-available/).

### Out-of-scope packages

- `reactotron-app` is published as GitHub release artifacts, not to npm.
- `reactotron-mcp` is private (`"private": true`) and intentionally not on npm. An unrelated `reactotron-mcp` package by `steve228uk` exists on npm — that is his own project and is not affiliated with Infinite Red.

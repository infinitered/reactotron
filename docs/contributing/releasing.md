# Releasing

> Note: this is a document primarily intended for maintainers at Infinite Red.

## High Level Overview

### Git Tags

Git tags are used to mark a commit for a release. The format of the git tag is `<workspace>@<version>` (e.g. `reactotron-app@3.0.0`).

A release commit and a git tag is created for every affected workspace on a release branch: `master`, `beta`, or `alpha`.

Versions for a workspace are determined by the version in the workspace `package.json.`

```json
{
  "name": "reactotron-app",
  "version": "3.0.0"
}
```

Would correspond to a git tag `reactotron-app@3.0.0`.

### Release Branches

In CI, on every commit to a release branch, a task is run to determine what changed between the current commit and the last commit. If a workspace has changed, then a new release commit and tag will be added to the release branch.

So if 3 workspaces change, then 3 release commits are added to the release branch and 3 git tags are created.

### Releasing Artifacts

When a new git tag is published, CI will build and publish the workspace artifacts for that tag.

As of writing this, we have two workspaces: `apps` and `lib`.

Artifacts from `lib` workspaces are published to npm.

Artifacts from `app` workspaces are published to GitHub releases.

### Publishing a Desktop Release

CI checks that every `url` in `stable-windows.yml`, `stable-mac.yml` and `stable-linux.yml` matches a file it will upload. It then creates a draft and uploads the assets.

If an upload fails, delete the incomplete draft, keep the tag, and rerun `release_app`.

Wait for `release_app` to pass before publishing the draft. Publishing ships the update to installed apps.

```sh
gh release edit 'reactotron-app@<version>' -R infinitered/reactotron --draft=false --latest
```

## Desktop Auto-Update

The app uses `electron-updater` with the `stable` channel (`build.publish` in `apps/reactotron-app/package.json`). It reads its platform's `stable*.yml` file attached to the repo's "Latest" release.

- Only a `reactotron-app` release can be "Latest". Library releases set `make_latest: "false"`.
- Never attach `latest*.yml` files. Apps up to 4.2.6 read them, and would download and install the update without asking.
- Windows MSI installs must never update themselves, because the update is the setup `.exe`. `src/main/index.ts` skips the check when the NSIS uninstaller is missing.
- `.deb` and `.rpm` installs must never update themselves. `electron-updater` installs them as root from a user-writable cache, so `src/main/index.ts` skips the check outside an AppImage.

To roll back a bad release, delete its `stable*.yml` files to stop new downloads, then release a higher version. Updates that are already downloaded still install.

## How Releases Are Implemented

Releases are implemented using:

- [nx](https://nx.dev/getting-started/intro) to manage workspaces and determine which workspaces have changed between commits
- [jscutlery/semver](https://github.com/jscutlery/semver) to bump package.json versions, create release commits, and create git tags
- [CircleCi](https://circleci.com/docs/configuration-reference/) to run the release tasks

## Nx

`nx` has this concept of [tasks](https://nx.dev/core-features/run-tasks#run-tasks), which are like npm scripts defined in a `project.json` file.

To be consistent in the `jscutlery/semver` docs, we have defined semantic release target task in the `project.json` file as `version`.

This can be run with `npx nx run <project>:version` (e.g. `npx nx run reactotron-app:version`).

However, normally this will be run using `yarn release:tags`, which runs `npx nx run-many --target version --parallel=1`. That runs the `version` task for every workspace, and each one only releases if it has releasable commits since its own last tag. Don't limit it to the projects `nx affected` finds in the last commit, because a push of several commits would skip releases.\n\nThe `version` target runs a workspace's dependencies first (`dependsOn` in `nx.json`), so a library never publishes pointing at a dependency's previous version.

## `jscutlery/semver`

To determine the new version, `jscutlery/semver` will look at the git tags on the repo, and look for an existing tag `<project>@<version>` (e.g. `reactotron-app@1.0.0`). If it finds one, it will increment the version number based on the existing git tags.

Settings for this plugin are managed using the `nx.json` and `project.json` files in a workspace.

By default, only commits that touch a workspace's own folder count toward its version. `docs` and `release` commits never count.

### Desktop App and Library Changes

The desktop app ships `reactotron-core-contract`, `reactotron-core-server`, `reactotron-core-ui` and `reactotron-mcp`, so a releasable commit to any of them must also release the app. `apps/reactotron-app/project.json` sets two options for this:

- `trackDeps` counts commits to the app's direct workspace dependencies. The list comes from `dependencies` in `apps/reactotron-app/package.json`, so every library the app ships must be listed there. A commit that only touches libraries bumps the app by a patch version, even if it is a `feat` or a breaking change.
- `tagPrefix` must use `${target}`, not the `{projectName}` token from `nx.json`. Nx replaces `{projectName}` with `reactotron-app` before the plugin runs, so the app's changelog would list its own version for every updated library.

## CircleCi

CircleCi is used to run the release tasks. The `config.yml` file is located in the `.circleci` folder.

CircleCi is configured to check for whether new release commits and tags are needed on every commit to a release branch: `master`, `beta`, and `alpha`.

Once a new release tag is created, CircleCi will run a job to publish the artifacts for the workspace.

### Desktop installer smoke tests

On a `reactotron-app@*` tag, CircleCI tests the built installers before `release_app` creates the draft release. `release_app` requires every smoke job, so that tag gets no draft if one of the tested installers doesn't install, start, report the right version, or show a log.

| Job                 | Installers          | Runs on                             |
| ------------------- | ------------------- | ----------------------------------- |
| `smoke_app_windows` | `.msi`, `.exe`      | Windows Server 2022                 |
| `smoke_app_linux`   | `.deb`, `.AppImage` | Ubuntu 22.04 with a virtual display |

The gate does not cover:

- The `.rpm`, the `.snap`, and the macOS builds. They are published without being installed or launched.
- Every missing Linux system library. The `.deb` job checks that the package depends on `libgbm1` and `libasound2`, but the Ubuntu image already has some libraries, so a job can pass while another one is undeclared.
- Upgrades from an earlier version, auto-update, and any feature other than receiving a log.

Each installer gets its own clean machine, where `scripts/installer.smoke.mjs`:

1. Installs it silently.
2. Launches the app and waits for it to listen on port 9090.
3. Checks that the app's version matches the tag.
4. Sends a log with the `reactotron-core-client` built from the same commit, and looks for it on the Timeline.
5. Takes a screenshot of the app's window, and checks that the app is still running.

A job that passes always stores that screenshot in its **Artifacts** tab. A job that fails tries to capture the app's window, or the desktop if there is no window, but it can end without a screenshot. The app's output is stored if the app was launched, and the Windows `.msi` job also stores the installer's log.

#### When a smoke job fails

1. Open the job's output and its artifacts to see whether the installer or the machine is at fault.
2. If the machine is at fault, such as a download that timed out, choose **Rerun workflow from failed** in CircleCI. It reuses the installers that are already built, and `release_app` runs once every smoke job passes. CircleCI keeps those installers for 15 days by default.
3. If the installer is broken, push a fix to the release branch in a commit that [releases the app](#desktop-app-and-library-changes). The new version gets its own tag and its own smoke tests. Leave the failed tag without a GitHub release.
4. If the smoke test itself is broken, a rerun uses the same code, and a fix to only CircleCI or the script creates no new tag. Land the fix along with a commit that releases the app.

Before you publish a draft from a rerun, check that no newer desktop version has shipped. The publish command marks that release as **Latest**, even if its version is older.

To run the same test on a Mac, download a `.dmg` and quit Reactotron first. The script tests a temporary copy of the app, and also checks its signature and notarization:

```bash
yarn build
node scripts/installer.smoke.mjs ~/Downloads arm64.dmg
```

The app version must match `apps/reactotron-app/package.json`. To test another version, set `CIRCLE_TAG=reactotron-app@<version>`.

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

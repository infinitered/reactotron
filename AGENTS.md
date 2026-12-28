# Agent Notes

## Rules

- **Commit types drive releases.** Use [Conventional Commits](https://www.conventionalcommits.org/). Only `docs` and `release` commits skip a version bump (`nx.json`), so `chore`, `ci`, and `test` commits that touch a released workspace publish a new version of it.
- **Never hand-edit versions or changelogs.** CI writes them. See [releasing](docs/contributing/releasing.md).
- **`docs/` is public.** CircleCI publishes it to docs.infinite.red from `master`.
- **Rebuild libraries after editing them.** Other workspaces consume their `dist/` output, not `src/`.
- **Every MCP response must be redacted.** Secrets from a debugged app must never reach an AI client. See [MCP server](docs/mcp.md).

## Commands

- `yarn install` installs dependencies and builds every workspace.
- `yarn build` or `yarn build:watch` rebuilds.
- `yarn workspace <name> test` tests one workspace.
- `yarn build-and-test:local` must pass before you open a pull request. Root commands skip `apps/example-app` (`.nxignore`).

## Docs

- **Monorepo layout, build, test**: [docs/contributing/monorepo.md](docs/contributing/monorepo.md) and [docs/contributing/architecture.md](docs/contributing/architecture.md)
- **Verifying fixes at runtime** (real desktop dev build + simulator app, fully scriptable e2e — use this to verify PRs, not just unit tests): [docs/contributing/runtime-verification.md](docs/contributing/runtime-verification.md)
- **CI and trusting fork PRs**: [docs/contributing/ci.md](docs/contributing/ci.md)
- **Releasing**: [docs/contributing/releasing.md](docs/contributing/releasing.md)

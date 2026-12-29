import assert from "node:assert/strict"
import { execFileSync, spawnSync } from "node:child_process"
import {
  cpSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import test from "node:test"
import releaseNotes from "../apps/reactotron-app/scripts/release-notes.js"

test("releases from the triggering tip and retries only missing tags", (t) => {
  const temp = mkdtempSync(join(tmpdir(), "reactotron-release-"))
  t.after(() => rmSync(temp, { recursive: true, force: true }))
  const repo = join(temp, "repo")
  const remote = join(temp, "remote.git")
  mkdirSync(repo)

  const git = (...args) => execFileSync("git", args, { cwd: repo, encoding: "utf8" }).trim()
  const write = (file, value) => writeFileSync(join(repo, file), value)
  const run = (...args) =>
    spawnSync(process.execPath, ["scripts/release.tags.mjs", ...args], {
      cwd: repo,
      encoding: "utf8",
      env: { ...process.env, NX_DAEMON: "false", NX_ISOLATE_PLUGINS: "false", CI: "true" },
    })
  const release = (...args) => {
    const result = run(...args)
    assert.equal(result.status, 0, result.stdout + result.stderr)
  }
  const commit = (message, file, value) => {
    write(file, value)
    git("add", "--", file)
    git("commit", "-m", message)
  }

  git("init", "-b", "master")
  git("config", "user.name", "Release fixture")
  git("config", "user.email", "release@example.com")
  git("init", "--bare", remote)
  git("remote", "add", "origin", remote)
  symlinkSync(new URL("../node_modules", import.meta.url), join(repo, "node_modules"), "junction")
  for (const file of ["nx.json", ".nxignore"]) {
    cpSync(new URL(`../${file}`, import.meta.url), join(repo, file))
  }
  mkdirSync(join(repo, "scripts"))
  cpSync(new URL("./release.tags.mjs", import.meta.url), join(repo, "scripts/release.tags.mjs"))
  write(".gitignore", "node_modules\n.nx\n")
  write("package.json", JSON.stringify({ private: true, workspaces: ["apps/*", "lib/*"] }))

  const projects = [
    [
      "apps",
      "reactotron-app",
      { "reactotron-core-contract": "workspace:*", "reactotron-mcp": "workspace:*" },
    ],
    ["apps", "example-app"],
    ["lib", "reactotron-core-contract"],
    ["lib", "reactotron-mcp"],
    ["lib", "reactotron-redux", { "reactotron-core-contract": "workspace:*" }],
  ]
  for (const [group, name, dependencies] of projects) {
    const root = `${group}/${name}`
    mkdirSync(join(repo, root), { recursive: true })
    write(
      `${root}/package.json`,
      JSON.stringify({ name, version: "1.0.0", dependencies, private: name === "reactotron-mcp" })
    )
    write(`${root}/index.js`, "initial\n")
  }

  git("add", ".")
  git("commit", "-m", "chore: seed release projects")
  for (const name of ["reactotron-app", "reactotron-core-contract", "reactotron-redux"]) {
    git("tag", `${name}@1.0.0`)
  }
  git("push", "origin", "master", "--tags")

  commit("docs: update contract docs", "lib/reactotron-core-contract/index.js", "docs\n")
  const docsTip = git("rev-parse", "HEAD")
  release("--branch", "master")
  assert.equal(git("rev-parse", "HEAD"), docsTip)

  commit("feat!: change the protocol", "lib/reactotron-core-contract/index.js", "breaking\n")
  const tip = git("rev-parse", "HEAD")
  git("push", "origin", "master")
  release("--branch", "master", "--dry-run")
  assert.equal(git("rev-parse", "HEAD"), tip)
  assert.equal(git("status", "--porcelain", "--untracked-files=no"), "")

  const hook = join(remote, "hooks", "update")
  writeFileSync(
    hook,
    '#!/bin/sh\nif [ "$1" = "refs/tags/reactotron-core-contract@2.0.0" ]; then exit 1; fi\n',
    { mode: 0o755 }
  )
  const blocked = run("--branch", "master", "--push")
  assert.notEqual(blocked.status, 0)
  const releaseCommit = git("rev-parse", "origin/master")
  assert.notEqual(releaseCommit, tip, blocked.stdout + blocked.stderr)
  assert.match(git("ls-remote", "--tags", "origin"), /reactotron-app@1\.0\.1/)
  assert.doesNotMatch(git("ls-remote", "--tags", "origin"), /reactotron-core-contract@2\.0\.0/)

  rmSync(hook)
  git("checkout", "--detach", tip)
  git("tag", "-d", "reactotron-app@1.0.1", "reactotron-core-contract@2.0.0")
  release("--branch", "master", "--push")
  assert.equal(git("rev-parse", "origin/master"), releaseCommit)
  const remoteTags = git("ls-remote", "--tags", "--refs", "origin")
  assert.match(remoteTags, /reactotron-core-contract@2\.0\.0/)
  assert.doesNotMatch(remoteTags, /reactotron-redux@1\.0\.1/)
  assert.match(git("show", `${releaseCommit}:apps/reactotron-app/package.json`), /workspace:\*/)
  const changelog = git("show", `${releaseCommit}:apps/reactotron-app/CHANGELOG.md`)
  assert.match(
    releaseNotes.findReleaseNotes(changelog, "1.0.1"),
    /Updated reactotron-core-contract to 2\.0\.0/
  )
  const libraryNotes = git("show", `${releaseCommit}:lib/reactotron-core-contract/CHANGELOG.md`)
  assert.match(releaseNotes.findReleaseNotes(libraryNotes, "2.0.0"), /change the protocol/)

  git("checkout", "-B", "beta", releaseCommit)
  commit("test: update private MCP coverage", "lib/reactotron-mcp/index.js", "coverage\n")
  release("--branch", "beta")
  assert.equal(git("tag", "--points-at", "HEAD"), "reactotron-app@1.0.2-beta.0")
  commit("ci: exercise private MCP", "lib/reactotron-mcp/index.js", "CI\n")
  release("--branch", "beta")
  assert.equal(git("tag", "--points-at", "HEAD"), "reactotron-app@1.0.2-beta.1")
  assert.equal(
    JSON.parse(readFileSync(join(repo, "lib/reactotron-mcp/package.json"), "utf8")).version,
    "1.0.0"
  )
})

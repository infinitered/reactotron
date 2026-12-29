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

  // A newer run must leave the missing tag to a retry of the original run.
  git("checkout", "--detach", releaseCommit)
  commit("chore: land before the retry", "apps/example-app/index.js", "newer\n")
  const beforeRetry = git("rev-parse", "HEAD")
  release("--branch", "master")
  assert.equal(git("rev-parse", "HEAD"), beforeRetry)
  git("checkout", "--detach", tip)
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

  git("checkout", "-B", "master", "origin/master")
  mkdirSync(join(repo, "lib/reactotron-new"))
  write(
    "lib/reactotron-new/package.json",
    JSON.stringify({ name: "reactotron-new", version: "0.1.0" })
  )
  git("add", "lib/reactotron-new")
  commit("feat: add the new plugin", "lib/reactotron-new/index.js", "initial\n")
  git("push", "origin", "master")
  release("--branch", "master", "--push")
  const firstRelease = git("rev-parse", "origin/master")
  assert.equal(git("tag", "--points-at", firstRelease), "reactotron-new@0.2.0")
  assert.match(git("ls-remote", "--tags", "origin"), /reactotron-new@0\.2\.0/)
  const firstNotes = git("show", `${firstRelease}:lib/reactotron-new/CHANGELOG.md`)
  assert.match(releaseNotes.findReleaseNotes(firstNotes, "0.2.0"), /add the new plugin/)

  // Each commit lands before the previous commit's release job reads the remote.
  commit("feat: superseded change", "lib/reactotron-redux/index.js", "superseded\n")
  const superseded = git("rev-parse", "HEAD")
  commit("release: update release documentation [skip ci]", "apps/example-app/index.js", "notes\n")
  commit("feat: deferred change [skip ci]", "lib/reactotron-new/index.js", "deferred\n")
  // A copied trailer names another commit's parent, so it must not count as a release.
  commit(
    `chore: update the example\n\nReactotron-Release-Tip: ${tip}`,
    "apps/example-app/index.js",
    "example\n"
  )
  const newer = git("rev-parse", "HEAD")
  git("push", "origin", "master")
  const remoteRefs = git("ls-remote", "origin")

  git("checkout", "--detach", superseded)
  const refused = run("--branch", "master", "--push")
  assert.notEqual(refused.status, 0)
  assert.match(refused.stderr, /advanced beyond/)
  assert.equal(git("ls-remote", "origin"), remoteRefs)

  // Version commits from before Nx Release still end the scan, even without their tag.
  git("checkout", "--detach", superseded)
  commit("release(reactotron-redux): 1.1.0 [skip ci]", "lib/reactotron-redux/index.js", "legacy\n")
  commit("chore: follow a legacy release", "apps/example-app/index.js", "legacy\n")
  const afterLegacy = git("rev-parse", "HEAD")
  release("--branch", "master")
  assert.equal(git("rev-parse", "HEAD"), afterLegacy)

  // The branch advances again after the newer job reads the remote.
  git("checkout", "-B", "latest", newer)
  commit("docs: explain the example", "apps/example-app/index.js", "docs\n")
  const latest = git("rev-parse", "HEAD")
  git("push", "origin", "latest")
  const racedRefs = git("ls-remote", "--tags", "origin")
  const raceHook = join(repo, ".git/hooks/post-commit")
  writeFileSync(
    raceHook,
    `#!/bin/sh\nunset GIT_DIR GIT_INDEX_FILE\ngit --git-dir='${remote}' update-ref refs/heads/master ${latest}\n`,
    { mode: 0o755 }
  )
  git("checkout", "--detach", newer)
  const raced = run("--branch", "master", "--push")
  rmSync(raceHook)
  assert.notEqual(raced.status, 0)
  assert.match(raced.stderr, /rejected/)
  assert.equal(git("ls-remote", "origin", "refs/heads/master").split("\t")[0], latest)
  assert.equal(git("ls-remote", "--tags", "origin"), racedRefs)
  assert.equal(git("tag", "--points-at", "HEAD"), "reactotron-redux@1.1.0")
  git("tag", "-d", "reactotron-redux@1.1.0")

  git("checkout", "--detach", latest)
  release("--branch", "master", "--push")
  const recovery = git("rev-parse", "origin/master")
  assert.equal(git("rev-parse", `${recovery}^1`), latest)
  assert.equal(git("tag", "--points-at", recovery), "reactotron-redux@1.1.0")
  const recoveredRefs = git("ls-remote", "origin")
  assert.match(recoveredRefs, /reactotron-redux@1\.1\.0/)

  for (const commit of [superseded, newer, latest]) {
    git("checkout", "--detach", commit)
    assert.equal(run("--branch", "master", "--push").status === 0, commit === latest)
    assert.equal(git("ls-remote", "origin"), recoveredRefs)
  }

  git("checkout", "-B", "master", "origin/master")
  commit("fix: follow the recovery", "lib/reactotron-core-contract/index.js", "follow-up\n")
  release("--branch", "master")
  assert.deepEqual(git("tag", "--points-at", "HEAD").split("\n"), [
    "reactotron-app@1.0.2",
    "reactotron-core-contract@2.0.1",
  ])

  // A new prerelease branch must not release changes that master already released.
  git("checkout", "-B", "alpha", superseded)
  commit("docs: start the alpha", "apps/example-app/index.js", "alpha\n")
  const alpha = git("rev-parse", "HEAD")
  release("--branch", "alpha")
  assert.equal(git("rev-parse", "HEAD"), alpha)
})

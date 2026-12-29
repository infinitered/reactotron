import { execFileSync } from "node:child_process"
import { createRequire } from "node:module"
import { parseArgs } from "node:util"
import { createProjectGraphAsync, readJsonFile } from "@nx/devkit"
import { releaseChangelog, releaseVersion } from "nx/release"
import semver from "semver"

const require = createRequire(import.meta.url)
const { values } = parseArgs({
  options: {
    branch: { type: "string", default: process.env.CIRCLE_BRANCH || "master" },
    "dry-run": { type: "boolean", default: false },
    push: { type: "boolean", default: false },
  },
})
const { branch, "dry-run": dryRun, push } = values
if (!["master", "alpha", "beta"].includes(branch))
  throw new Error(`Unknown release branch: ${branch}`)
if (dryRun && push) throw new Error("Choose either --dry-run or --push")

const git = (...args) => execFileSync("git", args, { encoding: "utf8" }).trim()
const lines = (output) => (output ? output.split("\n") : [])
const tip = git("rev-parse", "HEAD")
const tipTrailer = `Reactotron-Release-Tip: ${tip}`
const tagTrailer = "Reactotron-Release-Tag: "
const desktop = "reactotron-app"
const preid = branch === "master" ? undefined : branch
const bumpTypes = ["patch", "minor", "major"]

function bumpFor(paths, previousTag) {
  const range = previousTag ? `refs/tags/${previousTag}..${tip}` : tip
  const commits = git("log", "--format=%B", "-z", range, "--", ...paths)
    .split("\0")
    .filter(Boolean)
  const bumps = commits.map((message) => {
    const header = /^(\w+)(?:\([^)]+\))?(!)?:/.exec(message)
    if (["docs", "release"].includes(header?.[1])) return -1
    if (header?.[2] || /^BREAKING[ -]CHANGES?:/m.test(message)) return 2
    return header?.[1] === "feat" ? 1 : 0
  })
  return bumpTypes[Math.max(-1, ...bumps)]
}

function pushTags(commit, tags) {
  const remoteTags = new Map(
    lines(git("ls-remote", "--tags", "origin")).map((line) => line.split("\t").reverse())
  )
  for (const tag of tags) {
    const ref = `refs/tags/${tag}`
    const remoteTarget = remoteTags.get(`${ref}^{}`) || remoteTags.get(ref)
    if (remoteTarget) {
      if (remoteTarget !== commit) throw new Error(`Remote tag ${tag} points to ${remoteTarget}`)
      continue
    }
    if (!lines(git("tag", "--list", tag)).includes(tag)) {
      git("tag", "-a", "-m", tag, "--", tag, commit)
    }
    if (git("rev-parse", `${ref}^{commit}`) !== commit) {
      throw new Error(`Local tag ${tag} points to another commit`)
    }
    git("push", "origin", `${ref}:${ref}`)
  }
}

async function run() {
  if (git("status", "--porcelain", "--untracked-files=no")) {
    throw new Error("Start releases from a clean checkout")
  }
  if (push) {
    git("fetch", "--tags", "origin", `refs/heads/${branch}`)
    const remoteTip = git("rev-parse", "FETCH_HEAD")
    if (tip !== remoteTip) {
      const release = lines(
        git(
          "log",
          "--first-parent",
          "--format=%H",
          "--fixed-strings",
          `--grep=${tipTrailer}`,
          `${tip}..${remoteTip}`
        )
      ).find((commit) => git("rev-parse", `${commit}^1`) === tip)
      if (!release) throw new Error(`Release branch ${branch} advanced beyond ${tip}`)
      const tags = lines(git("show", "-s", "--format=%B", release))
        .filter((line) => line.startsWith(tagTrailer))
        .map((line) => line.slice(tagTrailer.length))
      pushTags(release, tags)
      return
    }
  }

  const projects = (await createProjectGraphAsync()).nodes
  const affected = JSON.parse(
    execFileSync(
      process.execPath,
      [
        require.resolve("nx/bin/nx"),
        "show",
        "projects",
        "--affected",
        "--json",
        "--base",
        `${tip}^1`,
        "--head",
        tip,
      ],
      { encoding: "utf8" }
    )
  )
  const desktopDependencies = Object.keys(
    readJsonFile(`${projects[desktop].data.root}/package.json`).dependencies
  ).filter((name) => projects[name]?.data.root.startsWith("lib/"))

  const tags = lines(git("tag", "--merged", tip))
  const versionGroups = new Map()
  for (const name of affected.sort()) {
    const { root } = projects[name].data
    const pkg = readJsonFile(`${root}/package.json`)
    if (name !== desktop && (!root.startsWith("lib/") || pkg.private)) continue
    const previousVersion = tags
      .filter((tag) => tag.startsWith(`${name}@`))
      .map((tag) => tag.slice(name.length + 1))
      .filter((version) => {
        if (!semver.valid(version)) return false
        const channel = semver.prerelease(version)?.[0]
        return channel === undefined || channel === preid
      })
      .sort(semver.rcompare)[0]
    const previousTag = previousVersion && `${name}@${previousVersion}`
    const bump =
      bumpFor([root], previousTag) ||
      (name === desktop &&
        desktopDependencies.length > 0 &&
        bumpFor(
          desktopDependencies.map((dependency) => projects[dependency].data.root),
          previousTag
        ) &&
        "patch")
    if (!bump) continue
    const currentVersion = previousVersion || pkg.version
    const nextVersion = semver.inc(
      currentVersion,
      preid ? (semver.prerelease(currentVersion) ? "prerelease" : `pre${bump}`) : bump,
      preid
    )
    const group = versionGroups.get(nextVersion) || []
    group.push(name)
    versionGroups.set(nextVersion, group)
  }

  const versionData = {}
  for (const [specifier, group] of versionGroups) {
    const result = await releaseVersion({
      projects: group,
      specifier,
      preid,
      dryRun,
      stageChanges: true,
    })
    Object.assign(versionData, result.projectsVersionData)
  }
  const released = Object.keys(versionData).filter((name) => versionData[name].newVersion)
  if (!released.length) {
    console.log("No release candidates have version changes")
    return
  }

  const newTags = released.map((name) => `${name}@${versionData[name].newVersion}`).sort()
  const gitCommitMessage = [
    "release: version affected workspaces [skip ci]",
    "",
    tipTrailer,
    ...newTags.map((tag) => tagTrailer + tag),
  ].join("\n")
  await releaseChangelog({
    projects: released,
    versionData,
    dryRun,
    gitCommit: true,
    gitCommitMessage,
    gitTag: true,
    gitPush: false,
  })
  if (!dryRun) {
    const commit = git("rev-parse", "HEAD")
    if (commit === tip) throw new Error("Nx Release did not create a release commit")
    if (push) {
      git("push", "origin", `${commit}:refs/heads/${branch}`)
      pushTags(commit, newTags)
    }
  }
}

await run()

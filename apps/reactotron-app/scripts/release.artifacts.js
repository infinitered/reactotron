// @ts-check
// #region Parse inputs
const [_NODE_PATH, _SCRIPT_PATH, ...args] = process.argv
const [gitTag = ""] = args
const [npmWorkspace, version] = gitTag.split("@")
// #endregion

// #region assert tag matches 'app@1.1.1' format
const GIT_TAG_REGEX = /^[a-z0-9-]+@[a-z0-9\.-]+$/ // 'reactotron-app@3.0.0'
/** @see https://gist.github.com/jhorsman/62eeea161a13b80e39f5249281e17c39 */
const SEM_VER_REGEX =
  /^([0-9]+)\.([0-9]+)\.([0-9]+)(?:-([0-9A-Za-z-]+(?:\.[0-9A-Za-z-]+)*))?(?:\+[0-9A-Za-z-]+)?$/
if (
  !gitTag ||
  !gitTag.match(GIT_TAG_REGEX) ||
  !npmWorkspace ||
  !version ||
  !version.match(SEM_VER_REGEX)
) {
  console.error(`First argument must match format: <workspace>@<version>, got '${gitTag}'`)
  process.exit(1)
}
console.log(`Creating release for '${gitTag}'`)
// #endregion

//#region asserts that $GITHUB_TOKEN environment variable is set
const githubToken = process.env.GITHUB_TOKEN
if (!githubToken) {
  console.error("GITHUB_TOKEN environment variable is required")
  process.exit(1)
}
// #endregion

// #region assert release folder exists
const path = require("path")
const fs = require("fs")

const folder = path.join(__dirname, "..", "/release")

if (!fs.existsSync(folder)) {
  console.error(`Folder '${folder}' does not exist`)
  process.exit(1)
}
console.log(`Found release folder at ${folder}`)
// #endregion

// #region assert release folder is not empty
const files = fs
  .readdirSync(folder)
  // check if file is a directory
  .filter((file) => !fs.lstatSync(path.join(folder, file)).isDirectory())
  .filter((file) => !file.startsWith("builder-"))
  // Older installed apps update without asking from latest*.yml, which a stale build can leave here
  .filter((file) => !/^latest.*\.yml$/.test(file))
  // Windows auto-update is off until it is tested on Windows, so don't publish its metadata
  .filter((file) => file !== "stable.yml")
  // filter out macOS AppleDouble sidecars before GitHub renames them on upload
  .filter((file) => !file.startsWith("._"))
if (files.length === 0) {
  console.error(`Folder '${folder}' is empty`)
  process.exit(1)
}
const metadata = ["stable-mac.yml", "stable-linux.yml"]
const missing = metadata.filter((file) => !files.includes(file))
if (missing.length > 0) {
  console.error(`Missing update metadata: ${missing.join(", ")}`)
  process.exit(1)
}
const { YAML } = require("zx")
for (const file of metadata) {
  const update = YAML.parse(fs.readFileSync(path.join(folder, file), "utf8"))
  if (!update?.files?.length) {
    console.error(`No update files in ${file}`)
    process.exit(1)
  }
  for (const { url } of update.files) {
    if (!files.includes(url)) {
      console.error(`${file} references a missing release asset: ${url}`)
      process.exit(1)
    }
    if (!/^[\w-][\w.-]*[\w-]$/.test(url)) {
      console.error(`GitHub may rename the asset '${url}' referenced by ${file}`)
      process.exit(1)
    }
  }
}
console.log(`Found ${files.length} files to upload`)
console.log(`Files: ${files.join(", ")}`)

// get mimie types
const mime = require("mime-types")
files.forEach((file) => {
  const mimeType = mime.lookup(file)
  console.log(`File '${file}' has mime type '${mimeType}'`)
})
// #endregion

// #region extract changelog entry for this version
/**
 * Gets the changelog entry for a specific version
 * @param {string} version The version to extract (without '@' prefix)
 * @returns {string} The formatted changelog entry or a default message
 */
function getChangelogEntry(version) {
  try {
    // Try to find and parse the appropriate CHANGELOG.md file
    const changelogPath = path.join(__dirname, "..", "CHANGELOG.md")

    // If changelog doesn't exist, return a default message
    if (!fs.existsSync(changelogPath)) {
      console.warn(`No CHANGELOG.md found at ${changelogPath}`)
      return `Release version ${version}. See repository for changes.`
    }

    const changelog = fs.readFileSync(changelogPath, "utf8")

    // Extract the section for this version
    // Match both ## and ### header styles
    const versionHeaderRegex = new RegExp(
      `(?:##|###)\\s*\\[${version}\\][^]*?(?=(?:##|###)\\s*\\[|$)`,
      "s"
    )
    const match = changelog.match(versionHeaderRegex)

    if (!match) {
      console.warn(`No changelog entry found for version ${version}`)
      return `Release version ${version}. See repository for changes.`
    }

    // Return the matching section, excluding the header
    const lines = match[0].split("\n")
    const contentWithoutHeader = lines.slice(1).join("\n").trim()

    // If the changelog entry is empty, try to find accumulated changes
    if (!contentWithoutHeader) {
      console.warn(
        `Empty changelog entry for version ${version}, looking for accumulated changes...`
      )

      // Find previous significant version to compare against
      const allVersionsRegex = /(?:##|###)\s*\[([^\]]+)\]/g
      const versions = []
      let versionMatch

      while ((versionMatch = allVersionsRegex.exec(changelog)) !== null) {
        versions.push(versionMatch[1])
      }

      // Get index of current version
      const currentIndex = versions.indexOf(version)

      if (currentIndex !== -1 && currentIndex < versions.length - 1) {
        // Find previous significant version (with different major or minor)
        const [currentMajor, currentMinor] = version.split(".").map(Number)
        let previousVersion = null

        for (let i = currentIndex + 1; i < versions.length; i++) {
          const ver = versions[i]
          const [major, minor] = ver.split(".").map(Number)

          if (major !== currentMajor || minor !== currentMinor) {
            previousVersion = ver
            break
          }
        }

        if (previousVersion) {
          return `This release includes all changes accumulated since version ${previousVersion}.\n\nSee the [CHANGELOG](https://github.com/infinitered/reactotron/blob/master/apps/reactotron-app/CHANGELOG.md) for more details.`
        }
      }

      return `Release version ${version}. See repository for changes.`
    }

    return contentWithoutHeader
  } catch (error) {
    console.error(`Error extracting changelog entry: ${error.message}`)
    return `Release version ${version}. See repository for changes.`
  }
}

// Get the release notes for this version
const releaseNotes = getChangelogEntry(version)
console.log(`Got release notes (${releaseNotes.length} characters)`)
// #endregion

// #region release on github
const { Octokit } = require("@octokit/rest")
const octokit = new Octokit({ auth: githubToken })

const owner = "infinitered"
const repo = "reactotron"

;(async () => {
  // getReleaseByTag only finds published releases.
  const pages = octokit.paginate.iterator(octokit.repos.listReleases, {
    owner,
    repo,
    per_page: 100,
  })
  for await (const { data } of pages) {
    const existing = data.find((release) => release.tag_name === gitTag)
    if (!existing) continue
    if (!existing.draft) throw new Error(`Release '${gitTag}' is already published`)
    throw new Error(
      `Draft '${gitTag}' already exists. If the upload failed, delete the incomplete draft, keep the tag, and rerun release_app.`
    )
  }

  return octokit.repos
    .createRelease({
      owner,
      repo,
      tag_name: gitTag,
      name: gitTag,
      body: releaseNotes,
      prerelease: gitTag.includes("beta") || gitTag.includes("alpha"),
      // Publishing ships the update to installed apps, so a person must do it
      draft: true,
      target_commitish: gitTag.includes("beta")
        ? "beta"
        : gitTag.includes("alpha")
          ? "alpha"
          : "master",
    })
    .then(({ data: release }) => {
      return Promise.allSettled(
        files.map((file) => {
          console.log(`Uploading '${file}'...`)
          return octokit.repos.uploadReleaseAsset({
            owner,
            repo,
            release_id: release.id,
            name: file,
            headers: {
              "Content-Type": mime.lookup(file) || "application/octet-stream",
            },
            // @ts-ignore data is expecting json by default, but we want to send a buffer
            data: fs.readFileSync(path.join(folder, file)),
          })
        })
      ).then((results) => {
        const failed = results.filter((result) => result.status === "rejected")
        if (failed.length > 0) {
          console.error(`Failed to upload ${failed.length} files`)
          failed.forEach((result, index) => {
            console.error(`Failed to upload ${files[index]}`)
            console.error(result)
          })
          process.exit(1)
        }
        console.log(`Successfully uploaded ${files.length} files`)
        console.log(
          `Check the draft, then publish it: gh release edit '${gitTag}' -R ${owner}/${repo} --draft=false --latest`
        )
        process.exit(0)
      })
    })
})().catch((err) => {
  console.error(err)
  process.exit(1)
})
// #endregion

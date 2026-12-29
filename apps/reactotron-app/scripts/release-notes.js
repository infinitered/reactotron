// @ts-check

/**
 * @param {string} changelog
 * @param {string} version
 */
function findReleaseNotes(changelog, version) {
  const sections = [
    ...changelog.matchAll(
      /^#{1,3}[ \t]+(?:\[(\d+\.\d+\.\d+[\w.+-]*)\]|(\d+\.\d+\.\d+[\w.+-]*)(?=[ \t\r\n]|$))[^\n]*$/gm
    ),
  ]
  const versions = sections.map((match) => match[1] || match[2])
  const currentIndex = versions.indexOf(version)
  const fallback = `Release version ${version}. See repository for changes.`
  if (currentIndex === -1) return fallback

  const header = sections[currentIndex]
  const content = changelog
    .slice(header.index + header[0].length, sections[currentIndex + 1]?.index)
    .trim()
  if (content) return content

  const minorLine = version.split(".").slice(0, 2).join(".")
  const previousVersion = versions
    .slice(currentIndex + 1)
    .find((candidate) => candidate.split(".").slice(0, 2).join(".") !== minorLine)
  return previousVersion
    ? `This release includes all changes accumulated since version ${previousVersion}.\n\nSee the [CHANGELOG](https://github.com/infinitered/reactotron/blob/master/apps/reactotron-app/CHANGELOG.md) for more details.`
    : fallback
}

module.exports = { findReleaseNotes }

/**
 * Babel config for the libraries that report their own version to Reactotron. It's the
 * react-native-builder-bob preset, plus swapping a placeholder such as
 * "REACTOTRON_CORE_CLIENT_VERSION" for the version in that package's package.json.
 * `yarn package:smoke` checks the result.
 */
const path = require("path")

function replaceVersion() {
  return {
    visitor: {
      StringLiteral(node, state) {
        const { name, version } = require(path.join(state.cwd, "package.json"))
        const placeholder = `${name.toUpperCase().replace(/-/g, "_")}_VERSION`
        if (node.node.value === placeholder) node.node.value = version
      },
    },
  }
}

module.exports = {
  presets: [require.resolve("react-native-builder-bob/babel-preset")],
  plugins: [replaceVersion],
}

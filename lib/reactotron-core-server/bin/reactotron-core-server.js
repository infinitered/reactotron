#!/usr/bin/env node
const nodeVersion = process.versions.node
if (Number(nodeVersion.split(".")[0]) < 22) {
  console.error(`reactotron-core-server requires Node.js 22 or later (found ${nodeVersion}).`)
  process.exit(1)
}

require("../dist/commonjs/cli.js").run()

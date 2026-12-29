const { spawn } = require("node:child_process")
const electron = require("electron")
const webpack = require("webpack")
const config = require("../webpack.config")

let app
let stopping = false
const compiler = webpack(config({}, { mode: "development" }))

function launch() {
  if (stopping) return
  app = spawn(electron, [".", ...process.argv.slice(2)], { stdio: "inherit" })
  app.once("exit", () => {
    app = undefined
  })
}

const watcher = compiler.watch({}, (error, stats) => {
  if (error) {
    console.error(error)
    return
  }
  console.log(stats.toString({ colors: process.stdout.isTTY, preset: "errors-warnings" }))
  if (stats.hasErrors() || stopping) return

  if (app) {
    if (!app.killed) {
      app.once("exit", launch)
      app.kill()
    }
  } else {
    launch()
  }
})

function stop() {
  stopping = true
  app?.kill()
  watcher.close(() => compiler.close(() => {}))
}

process.once("SIGINT", stop)
process.once("SIGTERM", stop)

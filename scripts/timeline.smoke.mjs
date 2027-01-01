// @ts-check
import assert from "node:assert/strict"
import { randomUUID } from "node:crypto"
import fs from "node:fs"
import { createRequire } from "node:module"
import path from "node:path"
import {
  SERVER_PORT,
  captureWindow,
  checkPorts,
  evaluate,
  launch,
  stopApp,
  waitFor,
} from "./desktop-driver.mjs"

const require = createRequire(import.meta.url)
const core = require("../lib/reactotron-core-client")
const dist = path.resolve("apps/reactotron-app/dist")
const output = path.resolve("node_modules/.cache/timeline-smoke")
const id = randomUUID().slice(0, 8)
const client = core.createClient({
  name: `Timeline-${id}`,
  port: SERVER_PORT,
  createSocket: (/** @type {string} */ url) => new WebSocket(url),
})

/** @type {string[]} */
const history = []
/** @param {string} what @param {(text: string) => boolean} matches */
function expectTimeline(what, matches) {
  return waitFor(what, async () => {
    const text = await evaluate("document.body.innerText")
    if (text !== history.at(-1)) history.push(text)
    return matches(text) && text
  })
}

console.time("Timeline smoke test")
await checkPorts()
const temp = fs.mkdtempSync(path.join(dist, "smoke-"))
try {
  fs.rmSync(output, { recursive: true, force: true })
  fs.mkdirSync(output, { recursive: true })
  // electron-builder puts both bundles beside each other so main.js can load index.html.
  for (const bundle of ["main", "renderer"]) {
    fs.cpSync(path.join(dist, bundle), temp, { recursive: true })
  }
  await launch(
    require("electron"),
    path.join(temp, "profile"),
    path.join(output, "reactotron.log"),
    [
      path.join(temp, "main.js"),
      ...(process.platform === "linux" && process.env.CI ? ["--no-sandbox"] : []),
    ]
  )
  await waitFor("Timeline navigation", () => evaluate("location.hash = '#/timeline'"))
  await expectTimeline("initial status", (text) => text.includes("Waiting for connection"))
  core.assertHasLoggerPlugin(client)
  client.connect()
  await expectTimeline("connected status", (text) => text.includes(`Timeline-${id} |`))

  client.log(`log-${id}`)
  client.warn(`warning-${id}`)
  client.error(`error-${id}`, [])
  client.display({ name: "CUSTOM", preview: `display-${id}`, value: id })
  await expectTimeline(
    "all four Timeline entries",
    (text) =>
      text.includes(`DEBUG\nlog-${id}`) &&
      text.includes(`WARNING\nwarning-${id}`) &&
      text.includes(`ERROR\nerror-${id}`) &&
      text.includes(`CUSTOM\ndisplay-${id}`)
  )

  await evaluate(`document.querySelector('[data-tip="Clear"]').click()`)
  client.log(`fresh-${id}`)
  const cleared = await expectTimeline("fresh log after clearing", (text) =>
    text.includes(`DEBUG\nfresh-${id}`)
  )
  for (const type of ["log", "warning", "error", "display"]) {
    assert(!cleared.includes(`${type}-${id}`), `Clear left the ${type} entry on the Timeline`)
  }
  client.close()
  await expectTimeline(
    "disconnected status",
    (text) => text.includes("Waiting for connection") && text.includes("No Activity")
  )
} catch (error) {
  console.error(error)
  process.exitCode = 1
  fs.writeFileSync(path.join(output, "events.log"), history.join("\n---\n"))
  await captureWindow(path.join(output, "screenshot.png")).catch(console.warn)
} finally {
  client.close()
  await stopApp()
  fs.rmSync(temp, { recursive: true, force: true, maxRetries: 10 })
  console.timeEnd("Timeline smoke test")
}

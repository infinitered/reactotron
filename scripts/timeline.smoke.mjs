// @ts-check
import assert from "node:assert/strict"
import { randomUUID } from "node:crypto"
import fs from "node:fs"
import { createRequire } from "node:module"
import path from "node:path"
import { getRandomPort } from "get-port-please"
import {
  createSmokeClient,
  captureWindow,
  evaluate,
  isRunning,
  launch,
  stopApp,
  waitFor,
} from "./desktop-driver.mjs"

const require = createRequire(import.meta.url)
const dist = path.resolve("apps/reactotron-app/dist")
const id = randomUUID().slice(0, 8)
const output = path.resolve("node_modules/.cache/timeline-smoke", id)
const serverPort = await getRandomPort()
const clientName = `Timeline-${id}`
const client = createSmokeClient(clientName, serverPort)
const markers = {
  log: `log-${id}`,
  warning: `warning-${id}`,
  error: `error-${id}`,
  display: `display-${id}`,
}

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
const temp = fs.mkdtempSync(path.join(dist, "smoke-"))
try {
  fs.mkdirSync(output, { recursive: true })
  // electron-builder puts both bundles beside each other so main.js can load index.html.
  for (const bundle of ["main", "renderer"]) {
    fs.cpSync(path.join(dist, bundle), temp, { recursive: true })
  }
  const profile = path.join(temp, "profile")
  fs.mkdirSync(profile)
  fs.writeFileSync(path.join(profile, "config.json"), JSON.stringify({ serverPort }))
  await launch({
    executable: require("electron"),
    profile,
    log: path.join(output, "reactotron.log"),
    serverPort,
    debugPort: await getRandomPort(),
    extraArgs: [
      path.join(temp, "main.js"),
      ...(process.platform === "linux" && process.env.CI ? ["--no-sandbox"] : []),
    ],
  })
  await waitFor("Timeline navigation", () => evaluate("location.hash = '#/timeline'"))
  await expectTimeline("initial status", (text) => text.includes("Waiting for connection"))
  client.connect()
  await expectTimeline("connected status", (text) => text.includes(`${clientName} |`))

  client.log(markers.log)
  client.warn(markers.warning)
  client.error(markers.error, [])
  client.display({ name: "CUSTOM", preview: markers.display, value: id })
  await expectTimeline(
    "all four Timeline entries",
    (text) =>
      text.includes(`DEBUG\n${markers.log}`) &&
      text.includes(`WARNING\n${markers.warning}`) &&
      text.includes(`ERROR\n${markers.error}`) &&
      text.includes(`CUSTOM\n${markers.display}`)
  )

  await evaluate(`document.querySelector('[data-tip="Clear"]').click()`)
  client.log(`fresh-${id}`)
  const cleared = await expectTimeline("fresh log after clearing", (text) =>
    text.includes(`DEBUG\nfresh-${id}`)
  )
  for (const marker of Object.values(markers)) {
    assert(!cleared.includes(marker), `Clear left the ${marker} entry on the Timeline`)
  }
  client.close()
  await expectTimeline(
    "disconnected status",
    (text) => text.includes("Waiting for connection") && text.includes("No Activity")
  )
} catch (error) {
  console.error(error, "Artifacts:", output)
  process.exitCode = 1
  fs.writeFileSync(path.join(output, "events.log"), history.join("\n---\n"))
  if (isRunning()) await captureWindow(path.join(output, "screenshot.png")).catch(console.warn)
} finally {
  try {
    client.close()
    await stopApp()
  } finally {
    fs.rmSync(temp, { recursive: true, force: true, maxRetries: 10 })
  }
  console.timeEnd("Timeline smoke test")
}

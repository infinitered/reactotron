// @ts-check
import assert from "node:assert/strict"
import { randomUUID } from "node:crypto"
import { once } from "node:events"
import fs from "node:fs"
import { createServer } from "node:http"
import { createRequire } from "node:module"
import path from "node:path"
import { getRandomPort } from "get-port-please"
import { createStore } from "redux"
import {
  createSmokeClient,
  captureWindow,
  devtools,
  evaluate,
  isRunning,
  launch,
  stopApp,
  waitFor,
} from "./desktop-driver.mjs"

const require = createRequire(import.meta.url)
const { reactotronRedux } = require("../lib/reactotron-redux")
const dist = path.resolve("apps/reactotron-app/dist")
const id = randomUUID().slice(0, 8)
const output = path.resolve("node_modules/.cache/timeline-smoke", id)
const serverPort = await getRandomPort()
const clientName = `Timeline-${id}`
const client = createSmokeClient(clientName, serverPort)
const initial = { order: { status: `pending-${id}` } }
const store = process.argv.includes("--state")
  ? createStore(
      (state = initial, action) =>
        action.type === "ship" ? { order: { status: `shipped-${id}` } } : state,
      client.use(reactotronRedux()).createEnhancer()
    )
  : undefined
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

/** @param {string} tip */
function clickToolbarButton(tip) {
  return evaluate(`document.querySelector('[data-tip="${tip}"]').click()`)
}

const keyCodes = { Backspace: 8, Escape: 27, Enter: 13 }
/** @param {keyof typeof keyCodes} key */
function keyDown(key) {
  return devtools("Input.dispatchKeyEvent", {
    type: "keyDown",
    key,
    text: key === "Enter" ? "\r" : undefined,
    windowsVirtualKeyCode: keyCodes[key],
  })
}

/** @param {string} label */
async function clickLabel(label) {
  await evaluate(`[...document.querySelectorAll("span, div")].find(el =>
    el.innerText === ${JSON.stringify(label)}).click()`)
}

async function checkNetwork() {
  const server = createServer((request, response) => {
    response.writeHead(202, { "x-trace-id": `trace-${id}` })
    response.end(`accepted-${request.headers["x-request-id"]}`)
  })
  server.listen(0, "127.0.0.1")
  try {
    await once(server, "listening")
    const address = server.address()
    assert(address && typeof address !== "string")
    const endpoint = `http://127.0.0.1:${address.port}/orders/${id}`
    const url = new URL(`${endpoint}?region=west-${id}`)
    const headers = { "x-request-id": `request-${id}` }
    const start = Date.now()
    const result = await fetch(url, { headers, signal: AbortSignal.timeout(2000) })
    client.send("api.response", {
      request: {
        method: "GET",
        url: url.href,
        data: null,
        headers,
        params: Object.fromEntries(url.searchParams),
      },
      response: {
        status: result.status,
        headers: Object.fromEntries(result.headers),
        body: await result.text(),
      },
      duration: Date.now() - start,
    })
    const preview = `GET ${endpoint}`
    const timeline = await expectTimeline("network row", (text) => text.includes(preview))
    assert.equal(timeline.split("API RESPONSE").length - 1, 1)
    await clickLabel(preview)
    await expectTimeline("expanded network status", (text) =>
      text.includes(`${url.href}\nStatus Code\n202\n`)
    )
  } finally {
    server.close()
  }
  for (const [tab, expectedText] of [
    ["Request Headers", `x-request-id\nrequest-${id}`],
    ["Request Params", `region\nwest-${id}`],
    ["Response Headers", `x-trace-id\ntrace-${id}`],
    ["Response", `accepted-request-${id}`],
  ]) {
    await clickLabel(tab)
    await expectTimeline(tab, (text) => text.includes(`\n${expectedText}\n`))
  }
}

async function checkFilters() {
  const first = Object.values(markers)
  const second = [`other-debug-${id}`, `other-custom-${id}`]
  const allMarkers = [...first, ...second]
  /** @param {string} what @param {string[]} visible */
  function expectRows(what, visible) {
    return expectTimeline(what, (text) => {
      const lines = text.split("\n")
      return allMarkers.every((marker) => lines.includes(marker) === visible.includes(marker))
    })
  }

  const otherName = `Other-${id}`
  const other = createSmokeClient(otherName, serverPort)
  try {
    other.connect()
    const footer = `port ${serverPort} | 2 connections`
    await expectTimeline("both connections", (text) => text.includes(footer))
    other.log(second[0])
    other.display({ name: "CUSTOM", preview: second[1], value: id })
    await clickToolbarButton("Search")
    await waitFor("focused search field", () => evaluate("document.activeElement.matches('input')"))
    await devtools("Input.insertText", { text: markers.log })
    await expectRows("search results", [markers.log])
    await evaluate("document.activeElement.select()")
    await keyDown("Backspace")
    await expectRows("cleared search", first)

    await clickToolbarButton("Filter")
    await expectTimeline("filter dialog", (text) => text.includes("Check all"))
    await clickLabel("Log")
    await expectRows("hidden logs", [markers.display])
    await clickLabel("Check all")
    await keyDown("Escape")
    await expectTimeline("closed filter dialog", (text) => !text.includes("Check all"))
    await expectRows("reset filters", first)

    await clickLabel(footer)
    await expectTimeline("client selector", (text) => text.includes(otherName))
    await clickLabel(otherName)
    await expectRows("second client", second)
    await clickLabel(clientName)
    await expectRows("first client again", first)
  } finally {
    other.close()
  }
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

  if (store) {
    await evaluate("location.hash = '#/state/subscriptions'")
    await expectTimeline("empty subscriptions", (text) => text.includes("No Subscriptions"))
    await clickToolbarButton("Add")
    await waitFor("subscription input", () => evaluate("document.activeElement.matches('input')"))
    await devtools("Input.insertText", { text: "order.status" })
    await keyDown("Enter")
    const pending = initial.order.status
    const shipped = `shipped-${id}`
    await expectTimeline("initial state", (text) => text.includes(pending))
    await clickLabel("Snapshots")
    await expectTimeline("empty snapshots", (text) => text.includes("No Snapshots"))
    await clickToolbarButton("Add Snapshot")
    const snapshotReady = () =>
      evaluate(`document.querySelectorAll('[data-tip="Restore Snapshot"]').length === 1`)
    await waitFor("saved snapshot", snapshotReady)

    await clickLabel("Subscriptions")
    await expectTimeline("subscribed order", (text) => text.includes(pending))
    store.dispatch({ type: "ship" })
    assert.equal(store.getState().order.status, shipped)
    await expectTimeline(
      "shipped order",
      (text) => text.includes(shipped) && !text.includes(pending)
    )

    await clickLabel("Snapshots")
    await waitFor("snapshot to restore", snapshotReady)
    await clickToolbarButton("Restore Snapshot")
    await clickLabel("Subscriptions")
    await expectTimeline(
      "restored order",
      (text) => text.includes(pending) && !text.includes(shipped)
    )
    assert.deepEqual(store.getState(), initial)
  } else if (process.argv.includes("--network")) {
    await checkNetwork()
  } else if (process.argv.includes("--filters")) {
    await checkFilters()
  } else {
    await clickToolbarButton("Clear")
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
  }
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

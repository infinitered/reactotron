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
import { android, runMobile } from "./mobile.smoke.mjs"
import {
  createSmokeClient,
  captureWindow,
  clickToolbarButton,
  closeWindow,
  devtools,
  evaluate,
  isRunning,
  launch,
  sendCustomCommand,
  stopApp,
  waitFor,
} from "./desktop-driver.mjs"

const require = createRequire(import.meta.url)
const { reactotronRedux } = require("../lib/reactotron-redux")
const dist = path.resolve("apps/reactotron-app/dist")
const id = randomUUID().slice(0, 8)
const mobile = android || process.argv.includes("--ios")
const platform = android ? "android" : "ios"
const scenario = process.argv.includes("--network")
  ? "network"
  : process.argv.includes("--debugging")
    ? "debugging"
    : "startup"
const run = mobile ? `${platform}-${scenario}-${id}` : id
const output = path.resolve("node_modules/.cache/timeline-smoke", run)
const serverPort = await getRandomPort()
const clientName = `Timeline-${id}`
const client = createSmokeClient(clientName, serverPort)
const initial = { order: { status: `pending-${id}` } }
const shipped = `shipped-${id}`
const store = process.argv.includes("--state")
  ? createStore(
      (state = initial, action) =>
        action.type === "ship" ? { order: { status: shipped } } : state,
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

async function readWindowText() {
  const text = await evaluate("document.body.innerText")
  if (text !== history.at(-1)) history.push(text)
  return text
}

/** @param {string} what @param {(text: string) => boolean} matches */
function expectWindowText(what, matches) {
  return waitFor(what, async () => {
    const text = await readWindowText()
    return matches(text) && text
  })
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

async function checkCommands() {
  const { ArgType } = require("../lib/reactotron-core-client")
  const command = `ship-${id}`
  const checkpoint = `checkpoint-${id}`
  const expected = { order: `order-${id}`, address: "42 Main St, Apt #3" }
  const calls = []
  /** @param {unknown} value */
  function record(value) {
    calls.push(value)
    history.push(`Received custom command: ${JSON.stringify(value)}`)
  }

  await evaluate("location.hash = '#/customCommands'")
  await expectWindowText("empty commands", (text) => text.includes("No Custom Commands"))
  client.onCustomCommand({
    command,
    args: Object.keys(expected).map((name) => ({ name, type: ArgType.String })),
    handler: record,
  })
  client.onCustomCommand({ command: checkpoint, handler: () => record(checkpoint) })
  await expectWindowText(
    "registered commands",
    (text) => text.includes(command) && text.includes(checkpoint)
  )
  for (const [name, text] of Object.entries(expected)) {
    await evaluate(`document.querySelector('input[placeholder="${name}"]').focus()`)
    await devtools("Input.insertText", { text })
  }
  await sendCustomCommand(command)
  await sendCustomCommand(checkpoint)
  await waitFor("command checkpoint", async () => calls.includes(checkpoint))
  assert.deepEqual(calls, [expected, checkpoint])
}

/** @param {(flow: string) => Promise<void>} runFlow */
async function checkStartup(runFlow) {
  /** @param {string} phase */
  async function checkReport(phase) {
    await runFlow(phase)
    await expectWindowText(
      `${phase} connection`,
      (text) => text.includes("CONNECTION\nexample-app") && text.includes("example-app |")
    )
    await runFlow("report")
    const text = await expectWindowText(
      phase,
      (text) => text.includes("example-app |") && text.includes("This is a console.debug()")
    )
    const reports = text.match(/Hello from Reactotron! \d+/g) ?? []
    assert.equal(reports.length, 1, phase)
    return reports[0]
  }

  const startup = await checkReport("startup")
  await clickToolbarButton("Clear")
  await expectWindowText("cleared Timeline", (text) => text.includes("No Activity"))
  if (!android) await runMobileCommand("Show Dev Menu")
  assert.notEqual(await checkReport("reload"), startup, "Reload reused the startup marker")
}

/** @param {string} title */
async function runMobileCommand(title) {
  await evaluate("location.hash = '#/customCommands'")
  await expectWindowText(title, (text) => text.includes(title))
  await sendCustomCommand(title)
  await evaluate("location.hash = '#/timeline'")
}

const snapshotRows = `document.querySelectorAll('[data-tip="Restore Snapshot"]')`

async function addSnapshot() {
  await expectWindowText("empty snapshots", (text) => text.includes("No Snapshots"))
  await clickToolbarButton("Add Snapshot")
}

/** @param {(flow: string) => Promise<void>} runFlow */
async function checkDebugging(runFlow) {
  await runFlow("debug")
  await expectWindowText("storage mutation", (text) =>
    text.includes(`ASYNC STORAGE\nsetItem: singleSet-${serverPort}`)
  )
  await evaluate("location.hash = '#/state/snapshots'")
  await addSnapshot()
  await runMobileCommand("Go Back")
  await expectWindowText("snapshot checkpoint", (text) => text.includes("DEBUG\nGoing back"))
  await evaluate("location.hash = '#/state/snapshots'")
  await waitFor("saved snapshots", () => evaluate(`${snapshotRows}.length >= 2`))
  await evaluate(`${snapshotRows}.forEach(button => button.parentElement.click())`)
  await expectWindowText(
    "expanded snapshots",
    (text) => text.includes("size:140") && text.includes("size:80")
  )
  const snapshots = await evaluate(
    `Array.from(${snapshotRows}, button => button.parentElement.nextElementSibling.innerText)`
  )
  assert.equal(snapshots.length, 2)
  assert.match(
    snapshots.find((text) => text.includes("redactionTest")),
    /size:80\b/
  )
  assert.match(
    snapshots.find((text) => !text.includes("redactionTest")),
    /size:140\b/
  )

  await evaluate("location.hash = '#/timeline'")
  await runFlow("error")
  await expectWindowText("controlled error", (text) =>
    text.includes(`ERROR\nError: Boom goes the error message. ${serverPort}`)
  )
}

async function checkNetwork() {
  const requests = []
  const server = createServer((request, response) => {
    requests.push(request.url)
    response.writeHead(202, { "x-trace-id": `trace-${id}` })
    response.end(`accepted-${request.headers["x-request-id"]}`)
  })
  server.listen(0, "127.0.0.1")
  try {
    await once(server, "listening")
    const address = server.address()
    assert(address && typeof address !== "string")
    const endpoint = `http://127.0.0.1:${address.port}/orders/${id}`
    if (mobile) {
      const queries = [
        ["valid", "greeting=hello+world%21", "greeting\nhello world!"],
        ["malformed", "broken=%E0%A4", "broken\n%E0%A4"],
      ]
      const cases = ["fetch", "xhr"].flatMap((transport) =>
        queries.map(([name, query, params]) => {
          const key = `${transport}-${name}`
          const url = new URL(`${endpoint}/${key}?${query}`)
          return { transport, key, params, url, preview: `GET ${url.origin}${url.pathname}` }
        })
      )
      await runMobile(
        serverPort,
        output,
        readWindowText,
        async (runFlow) => {
          await runFlow("network")
          await expectWindowText("four responses in the app and Timeline", (text) =>
            cases.every(
              ({ key, transport, preview }) =>
                text.includes(`DEBUG\n${transport} 202: accepted-${key}`) && text.includes(preview)
            )
          )
          await runFlow("checkpoint")
          const text = await expectWindowText("responsive app", (text) =>
            text.includes("This is a console.debug()")
          )
          assert.deepEqual(
            requests.sort(),
            cases.map(({ url }) => url.pathname + url.search).sort()
          )
          for (const { key, url, params, preview } of cases) {
            assert.equal(text.split(preview).length - 1, 1, key)
            await checkExchange(url, key, params)
          }
        },
        endpoint
      )
      return
    }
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
    const timeline = await expectWindowText("network row", (text) => text.includes(preview))
    assert.equal(timeline.split("API RESPONSE").length - 1, 1)
    await checkExchange(url, `request-${id}`, `region\nwest-${id}`)
  } finally {
    server.close()
    server.closeAllConnections()
  }
}

/** @param {URL} url @param {string} requestId @param {string} params */
async function checkExchange(url, requestId, params) {
  const preview = `GET ${url.origin}${url.pathname}`
  await clickLabel(preview)
  await expectWindowText("expanded network status", (text) =>
    text.includes(`${url.href}\nStatus Code\n202\n`)
  )
  for (const [tab, expectedText] of [
    ["Request Headers", `x-request-id\n${requestId}`],
    ["Request Params", params],
    ["Response Headers", `x-trace-id\ntrace-${id}`],
    ["Response", `accepted-${requestId}`],
  ]) {
    await clickLabel(tab)
    await expectWindowText(tab, (text) => text.includes(`\n${expectedText}\n`))
  }
  await evaluate(`[...document.querySelectorAll("div")].find(el =>
    el.innerText === ${JSON.stringify(url.href)}).parentElement.previousElementSibling.click()`)
  await expectWindowText("collapsed network row", (text) => text.includes(preview))
}

async function checkFilters() {
  const first = Object.values(markers)
  const second = [`other-debug-${id}`, `other-custom-${id}`]
  const allMarkers = [...first, ...second]
  /** @param {string} what @param {string[]} visible */
  function expectRows(what, visible) {
    return expectWindowText(what, (text) => {
      const lines = text.split("\n")
      return allMarkers.every((marker) => lines.includes(marker) === visible.includes(marker))
    })
  }

  const otherName = `Other-${id}`
  const other = createSmokeClient(otherName, serverPort)
  try {
    other.connect()
    const footer = `port ${serverPort} | 2 connections`
    await expectWindowText("both connections", (text) => text.includes(footer))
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
    await expectWindowText("filter dialog", (text) => text.includes("Check all"))
    await clickLabel("Log")
    await expectRows("hidden logs", [markers.display])
    await clickLabel("Check all")
    await keyDown("Escape")
    await expectWindowText("closed filter dialog", (text) => !text.includes("Check all"))
    await expectRows("reset filters", first)

    await clickLabel(footer)
    await expectWindowText("client selector", (text) => text.includes(otherName))
    await clickLabel(otherName)
    await expectRows("second client", second)
    await clickLabel(clientName)
    await expectRows("first client again", first)
  } finally {
    other.close()
  }
}

/** @param {string} name */
function createProfile(name) {
  const profile = path.join(temp, name)
  fs.mkdirSync(profile)
  fs.writeFileSync(path.join(profile, "config.json"), JSON.stringify({ serverPort }))
  return profile
}

/** @param {string} profile */
async function launchTimeline(profile, log = "reactotron.log") {
  await launch({
    executable: require("electron"),
    profile,
    log: path.join(output, log),
    serverPort,
    debugPort: await getRandomPort(),
    extraArgs: [
      path.join(temp, "main.js"),
      ...(process.platform === "linux" && process.env.CI ? ["--no-sandbox"] : []),
    ],
  })
  await waitFor("Timeline navigation", () => evaluate("location.hash = '#/timeline'"))
  await expectWindowText("initial status", (text) => text.includes("Waiting for connection"))
}

async function seedTimeline() {
  client.connect()
  await expectWindowText("connected status", (text) => text.includes(`${clientName} |`))

  client.log(markers.log)
  client.warn(markers.warning)
  client.error(markers.error, [])
  client.display({ name: "CUSTOM", preview: markers.display, value: id })
  return expectWindowText(
    "all four Timeline entries",
    (text) =>
      text.includes(`DEBUG\n${markers.log}`) &&
      text.includes(`WARNING\n${markers.warning}`) &&
      text.includes(`ERROR\n${markers.error}`) &&
      text.includes(`CUSTOM\n${markers.display}`)
  )
}

/** @param {string} profile @param {string} log */
async function restartTimeline(profile, log) {
  client.close()
  await closeWindow()
  await launchTimeline(profile, log)
  return seedTimeline()
}

async function checkScenario() {
  const profile = createProfile("profile")
  await launchTimeline(profile)
  if (mobile) {
    if (scenario === "network") return checkNetwork()
    return runMobile(
      serverPort,
      output,
      readWindowText,
      scenario === "debugging" ? checkDebugging : checkStartup
    )
  }

  const timeline = await seedTimeline()
  if (process.argv.includes("--preferences")) {
    const preference = 'localStorage.getItem("ReactotronTimelineReversedOrder")'
    /** @param {string} text */
    const oldestFirst = (text) =>
      text.includes(markers.log) && text.indexOf(markers.log) < text.indexOf(markers.display)
    assert(!oldestFirst(timeline))
    await clickToolbarButton("Reverse Order")
    await expectWindowText("oldest entry first", oldestFirst)
    assert.equal(await evaluate(preference), "reversed")
    const restarted = await restartTimeline(profile, "restart.log")
    assert.equal(await evaluate(preference), "reversed")
    assert(oldestFirst(restarted))
    const fresh = await restartTimeline(createProfile("fresh"), "fresh.log")
    assert.equal(await evaluate(preference), null)
    assert(!oldestFirst(fresh))
  } else if (store) {
    await evaluate("location.hash = '#/state/subscriptions'")
    await expectWindowText("empty subscriptions", (text) => text.includes("No Subscriptions"))
    await clickToolbarButton("Add")
    await waitFor("subscription input", () => evaluate("document.activeElement.matches('input')"))
    await devtools("Input.insertText", { text: "order.status" })
    await keyDown("Enter")
    const pendingRow = `\norder.status\n${initial.order.status}\n`
    const shippedRow = `\norder.status\n${shipped}\n`
    await expectWindowText("initial state", (text) => text.includes(pendingRow))
    await clickLabel("Snapshots")
    await addSnapshot()
    const snapshotReady = () => evaluate(`${snapshotRows}.length === 1`)
    await waitFor("saved snapshot", snapshotReady)

    await clickLabel("Subscriptions")
    await expectWindowText("subscribed order", (text) => text.includes(pendingRow))
    store.dispatch({ type: "ship" })
    assert.equal(store.getState().order.status, shipped)
    await expectWindowText(
      "shipped order",
      (text) => text.includes(shippedRow) && !text.includes(pendingRow)
    )

    await clickLabel("Snapshots")
    await waitFor("snapshot to restore", snapshotReady)
    await clickToolbarButton("Restore Snapshot")
    await clickLabel("Subscriptions")
    await expectWindowText(
      "restored order",
      (text) => text.includes(pendingRow) && !text.includes(shippedRow)
    )
    assert.deepEqual(store.getState(), initial)
  } else if (process.argv.includes("--commands")) {
    await checkCommands()
  } else if (process.argv.includes("--network")) {
    await checkNetwork()
  } else if (process.argv.includes("--filters")) {
    await checkFilters()
  } else {
    await clickToolbarButton("Clear")
    client.log(`fresh-${id}`)
    const cleared = await expectWindowText("fresh log after clearing", (text) =>
      text.includes(`DEBUG\nfresh-${id}`)
    )
    for (const marker of Object.values(markers)) {
      assert(!cleared.includes(marker), `Clear left the ${marker} entry on the Timeline`)
    }
    client.close()
    await expectWindowText(
      "disconnected status",
      (text) => text.includes("Waiting for connection") && text.includes("No Activity")
    )
  }
}

const started = Date.now()
const temp = fs.mkdtempSync(path.join(dist, "smoke-"))
try {
  fs.mkdirSync(output, { recursive: true })
  process.once("exit", () => {
    const duration = `Timeline smoke test ${run}: ${Date.now() - started} ms`
    console.log(duration)
    if (mobile) fs.writeFileSync(path.join(output, "duration.log"), duration + "\n")
  })
  // electron-builder puts both bundles beside each other so main.js can load index.html.
  for (const bundle of ["main", "renderer"]) {
    fs.cpSync(path.join(dist, bundle), temp, { recursive: true })
  }
  await checkScenario()
} catch (error) {
  console.error("Smoke test failed. Artifacts:", output, error)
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
}

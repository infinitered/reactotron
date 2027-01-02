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
  devtools,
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

/** @param {string} tip */
function clickToolbarButton(tip) {
  return evaluate(`document.querySelector('[data-tip="${tip}"]').click()`)
}

const keyCodes = { Backspace: 8, Escape: 27 }
/** @param {keyof typeof keyCodes} key */
function keyDown(key) {
  return devtools("Input.dispatchKeyEvent", {
    type: "keyDown",
    key,
    windowsVirtualKeyCode: keyCodes[key],
  })
}

/** @param {string} label */
async function clickLabel(label) {
  await evaluate(`[...document.querySelectorAll("span, div")].find(el =>
    el.innerText === ${JSON.stringify(label)}).click()`)
}

async function checkNetwork() {
  const path = `/orders/${id}`
  const url = `https://example.com${path}`
  client.send("api.response", {
    request: {
      method: "GET",
      url,
      data: null,
      headers: { "x-request-id": `request-${id}` },
      params: { region: `west-${id}` },
    },
    response: {
      status: 202,
      headers: { "x-trace-id": `trace-${id}` },
      body: `accepted-${id}`,
    },
    duration: 42,
  })
  const preview = `GET ${path}`
  await expectTimeline("network row", (text) => text.includes(preview))
  await clickLabel(preview)
  await expectTimeline(
    "expanded network status",
    (text) => text.includes(url) && /Status Code\D+202\b/.test(text)
  )
  for (const [tab, ...details] of [
    ["Request Headers", "x-request-id", `request-${id}`],
    ["Request Params", "region", `west-${id}`],
    ["Response Headers", "x-trace-id", `trace-${id}`],
    ["Response", `accepted-${id}`],
  ]) {
    await clickLabel(tab)
    await expectTimeline(tab, (text) => details.every((detail) => text.includes(detail)))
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

  if (process.argv.includes("--network")) {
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

// @ts-check
import { execFileSync, spawn } from "node:child_process"
import { once } from "node:events"
import fs from "node:fs"
import { createRequire } from "node:module"
import net from "node:net"
import path from "node:path"
import { setTimeout as sleep } from "node:timers/promises"

const require = createRequire(import.meta.url)
const DEFAULT_DEBUG_PORT = 9315
let devtoolsPort = DEFAULT_DEBUG_PORT
let interrupted = false
const interrupt = () => {
  interrupted = true
}
process.once("SIGINT", interrupt)
process.once("SIGTERM", interrupt)
const WAIT_TIMEOUT = 60 * 1000
const REQUEST_TIMEOUT = 10 * 1000

/** @param {number} port */
async function isListening(port) {
  const socket = net.connect({ port, host: "localhost" })
  try {
    await once(socket, "connect", { signal: AbortSignal.timeout(REQUEST_TIMEOUT) })
    return true
  } catch {
    return false
  } finally {
    socket.destroy()
  }
}

/** @type {import("node:child_process").ChildProcess | undefined} */
let app

const exitReason = () => app?.exitCode ?? app?.signalCode

/** @param {string} what @param {unknown} [cause] */
export function assertRunning(what, cause) {
  if (interrupted) throw new Error(`Interrupted while waiting for ${what}`)
  const reason = exitReason()
  if (reason == null) return
  throw new Error(`Reactotron exited (${reason}) while waiting for ${what}`, { cause })
}

/**
 * Repeats the check until it returns something truthy, and returns that. Fails if the app exits.
 * Each check must limit its own time, because the deadline only applies between checks.
 * @template T @param {string} what @param {() => Promise<T>} check
 */
export async function waitFor(what, check, timeout = WAIT_TIMEOUT) {
  const deadline = Date.now() + timeout
  let cause
  while (Date.now() < deadline) {
    let result
    try {
      result = await check()
    } catch (error) {
      cause = error
    }
    // After the check, so that a check that passes also means that the app is still running
    assertRunning(what, cause)
    if (result) return result
    await sleep(500)
  }
  throw new Error(`Timed out waiting for ${what}`, { cause })
}

/**
 * Sends one command to the app's window over the DevTools protocol.
 * @param {string} method @param {object} params
 */
export async function devtools(method, params) {
  const response = await fetch(`http://localhost:${devtoolsPort}/json`, {
    signal: AbortSignal.timeout(REQUEST_TIMEOUT),
  })
  const targets = await response.json()
  const page = targets.find((target) => target.type === "page")
  if (!page) throw new Error("The app has no window")
  const socket = new WebSocket(page.webSocketDebuggerUrl)
  let timeout
  try {
    return await new Promise((resolve, reject) => {
      timeout = setTimeout(() => reject(new Error(`${method} got no reply`)), REQUEST_TIMEOUT)
      socket.onerror = () => reject(new Error("Could not connect to the DevTools protocol"))
      socket.onopen = () => socket.send(JSON.stringify({ id: 1, method, params }))
      socket.onmessage = ({ data }) => {
        const { id, error, result } = JSON.parse(data)
        if (id !== 1) return
        if (error) reject(new Error(`${method}: ${error.message}`))
        else resolve(result)
      }
    })
  } finally {
    clearTimeout(timeout)
    socket.close()
  }
}

/** @param {string} expression */
export async function evaluate(expression) {
  const { result, exceptionDetails } = await devtools("Runtime.evaluate", {
    expression,
    returnByValue: true,
  })
  if (exceptionDetails) throw new Error(result.description ?? exceptionDetails.text)
  return result.value
}

/** @param {string} file */
export async function captureWindow(file) {
  const { data } = await devtools("Page.captureScreenshot", { format: "png" })
  fs.writeFileSync(file, data, "base64")
  return true
}

/** @param {number} serverPort */
export async function checkPorts(serverPort, debugPort = DEFAULT_DEBUG_PORT) {
  for (const port of [serverPort, debugPort]) {
    if (await isListening(port)) throw new Error(`Port ${port} is taken. Quit Reactotron first.`)
  }
}

/** @param {string} name @param {number} port */
export function createSmokeClient(name, port) {
  const core = require("../lib/reactotron-core-client")
  const client = core.createClient({
    name,
    port,
    createSocket: (/** @type {string} */ url) => new WebSocket(url),
  })
  core.assertHasLoggerPlugin(client)
  return client
}

export function isRunning() {
  return Boolean(app?.pid) && exitReason() == null
}

/** @param {{executable: string, profile: string, log: string, serverPort: number, debugPort?: number, extraArgs?: string[]}} options */
export async function launch({
  executable,
  profile,
  log,
  serverPort,
  debugPort = DEFAULT_DEBUG_PORT,
  extraArgs = [],
}) {
  await checkPorts(serverPort, debugPort)
  devtoolsPort = debugPort
  console.log(`Launching ${executable}`)
  const appLog = fs.openSync(log, "w")
  const args = [
    ...extraArgs,
    `--remote-debugging-port=${devtoolsPort}`,
    `--user-data-dir=${profile}`, // keeps a developer's own settings out
    "--disable-backgrounding-occluded-windows", // a covered window never answers a screenshot request
  ]
  app = spawn(executable, args, {
    detached: process.platform !== "win32", // its own process group, so that stopApp gets all of it
    stdio: ["ignore", appLog, appLog],
  })
  fs.closeSync(appLog)
  await once(app, "spawn")
  await waitFor(`a listener on port ${serverPort}`, () => isListening(serverPort))
}

export async function closeWindow() {
  await devtools("Page.close", {})
  if (app && isRunning()) await once(app, "exit", { signal: AbortSignal.timeout(REQUEST_TIMEOUT) })
}

export async function stopApp() {
  if (!app?.pid || exitReason() != null) return
  const exited = once(app, "exit")
  if (process.platform === "win32")
    execFileSync("taskkill", ["/pid", `${app.pid}`, "/T", "/F"], { timeout: REQUEST_TIMEOUT })
  else process.kill(-app.pid)
  await Promise.race([exited, sleep(REQUEST_TIMEOUT, undefined, { ref: false })])
  if (exitReason() == null && process.platform !== "win32") {
    process.kill(-app.pid, "SIGKILL")
    await exited
  }
}

/** @param {string} tip */
export function clickToolbarButton(tip) {
  return evaluate(`document.querySelector('[data-tip="${tip}"]').click()`)
}

/** @param {string} title */
export function sendCustomCommand(title) {
  return evaluate(`[...document.querySelectorAll("div")].find(el =>
    el.innerText === ${JSON.stringify(title)}).parentElement.querySelector("button").click()`)
}

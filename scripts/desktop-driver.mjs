// @ts-check
import { execFileSync, spawn } from "node:child_process"
import { once } from "node:events"
import fs from "node:fs"
import net from "node:net"
import path from "node:path"
import { setTimeout as sleep } from "node:timers/promises"

export const SERVER_PORT = 9090
const DEVTOOLS_PORT = 9315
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

const hasExited = () => app?.exitCode != null || Boolean(app?.signalCode)

/** @param {string} what @param {unknown} [cause] */
export function assertRunning(what, cause) {
  if (!hasExited()) return
  const reason = app?.exitCode ?? app?.signalCode
  throw new Error(`Reactotron exited (${reason}) while waiting for ${what}`, { cause })
}

/**
 * Repeats the check until it returns something truthy, and returns that. Fails if the app exits.
 * Each check must limit its own time, because the deadline only applies between checks.
 * @template T @param {string} what @param {() => Promise<T>} check
 */
export async function waitFor(what, check) {
  const deadline = Date.now() + WAIT_TIMEOUT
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
async function devtools(method, params) {
  const response = await fetch(`http://localhost:${DEVTOOLS_PORT}/json`, {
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

export async function checkPorts() {
  for (const port of [SERVER_PORT, DEVTOOLS_PORT]) {
    if (await isListening(port)) throw new Error(`Port ${port} is taken. Quit Reactotron first.`)
  }
}

/** @param {string} executable @param {string} profile @param {string} log @param {string[]} extraArgs */
export async function launch(executable, profile, log, extraArgs = []) {
  console.log(`Launching ${executable}`)
  const appLog = fs.openSync(log, "w")
  const args = [
    ...extraArgs,
    `--remote-debugging-port=${DEVTOOLS_PORT}`,
    `--user-data-dir=${profile}`, // keeps a developer's own settings out
    "--disable-backgrounding-occluded-windows", // a covered window never answers a screenshot request
  ]
  app = spawn(executable, args, {
    detached: process.platform !== "win32", // its own process group, so that stopApp gets all of it
    stdio: ["ignore", appLog, appLog],
  })
  fs.closeSync(appLog)
  await once(app, "spawn")
  await waitFor(`a listener on port ${SERVER_PORT}`, () => isListening(SERVER_PORT))
}

export async function stopApp() {
  if (!app?.pid || hasExited()) return
  const exited = once(app, "exit")
  if (process.platform === "win32")
    execFileSync("taskkill", ["/pid", `${app.pid}`, "/T", "/F"], { timeout: REQUEST_TIMEOUT })
  else process.kill(-app.pid)
  await Promise.race([exited, sleep(REQUEST_TIMEOUT, undefined, { ref: false })])
  if (!hasExited() && process.platform !== "win32") {
    process.kill(-app.pid, "SIGKILL")
    await exited
  }
}

// @ts-check
/**
 * Installs a packaged desktop app, launches it, and checks that a log from a client shows up in it.
 * CircleCI runs this on the release installers before it publishes them.
 *
 *   node scripts/installer.smoke.mjs <folder> <file name ending>
 *   node scripts/installer.smoke.mjs release msi
 *
 * `.msi`, `.exe` and `.deb` really install the app, so only run those on a disposable machine.
 * A `.dmg` is copied to a temporary folder, and an `.AppImage` runs in place.
 *
 * CI runs this without installing packages. Only import Node built-ins and built workspace output.
 */
import { execFileSync, spawn } from "node:child_process"
import { randomUUID } from "node:crypto"
import { once } from "node:events"
import fs from "node:fs"
import { createRequire } from "node:module"
import net from "node:net"
import os from "node:os"
import path from "node:path"
import { setTimeout as sleep } from "node:timers/promises"
import { fileURLToPath } from "node:url"

const require = createRequire(import.meta.url)
const ROOT_DIR = path.join(path.dirname(fileURLToPath(import.meta.url)), "..")
const OUTPUT_DIR = path.join(ROOT_DIR, "node_modules", ".cache", "installer-smoke")
const SCREENSHOT = path.join(OUTPUT_DIR, "screenshot.png")
const TEMP_DIR = fs.mkdtempSync(path.join(os.tmpdir(), "installer-smoke-"))

const SERVER_PORT = 9090
const DEVTOOLS_PORT = 9315
// Below CircleCI's 10 minute limit without output, so that a hung installer still gets a screenshot
const INSTALL_TIMEOUT = 8 * 60 * 1000
const WAIT_TIMEOUT = 60 * 1000
const REQUEST_TIMEOUT = 10 * 1000

const [folder, ending] = process.argv.slice(2)
const expectedVersion =
  process.env.CIRCLE_TAG?.split("@")[1] ?? require("../apps/reactotron-app/package.json").version

/** @param {string} command @param {string[]} args */
const run = (command, args) => {
  console.log(`$ ${command} ${args.join(" ")}`)
  execFileSync(command, args, { stdio: "inherit", timeout: INSTALL_TIMEOUT })
}

// Both Windows installers are per user, and use the same folder
const windowsExecutable = () =>
  path.join(process.env.LOCALAPPDATA ?? "", "Programs", "reactotron-app", "Reactotron.exe")

/** Each one installs the file, and returns the path of the executable to launch. */
const installers = {
  /** @param {string} file */
  ".msi": (file) => {
    const log = path.join(OUTPUT_DIR, "msi.log")
    run("msiexec", ["/i", file, "/qn", "/norestart", "/l*v", log])
    return windowsExecutable()
  },
  /** @param {string} file */
  ".exe": (file) => {
    run(file, ["/S"])
    return windowsExecutable()
  },
  /** @param {string} file */
  ".deb": (file) => {
    // CI's image already has these, so the app would start there even if the package didn't ask
    const depends = execFileSync("dpkg-deb", ["-f", file, "Depends"], { encoding: "utf8" })
    for (const library of ["libgbm1", "libasound2"]) {
      if (!depends.includes(library)) throw new Error(`The .deb does not depend on ${library}`)
    }
    run("sudo", ["apt-get", "install", "-y", file])
    return "/usr/bin/reactotron-app"
  },
  /** @param {string} file */
  ".AppImage": (file) => {
    fs.chmodSync(file, 0o755)
    return file
  },
  /** @param {string} file */
  ".dmg": (file) => {
    const volume = path.join(TEMP_DIR, "volume")
    const bundle = path.join(TEMP_DIR, "Reactotron.app")
    run("hdiutil", ["attach", file, "-nobrowse", "-readonly", "-mountpoint", volume])
    try {
      run("ditto", [path.join(volume, "Reactotron.app"), bundle])
    } finally {
      run("hdiutil", ["detach", volume])
    }
    run("codesign", ["--verify", "--deep", "--strict", "--verbose=2", bundle])
    run("spctl", ["--assess", "--type", "execute", "--verbose=2", bundle])
    run("xcrun", ["stapler", "validate", bundle])
    return path.join(bundle, "Contents", "MacOS", "Reactotron")
  },
}

function findInstaller() {
  const files = fs
    .readdirSync(folder)
    .filter((file) => file.endsWith(ending) && !file.startsWith("._"))
  if (files.length !== 1) {
    throw new Error(
      `Expected one '*${ending}' file in '${folder}', found: ${files.join(", ") || "none"}`
    )
  }
  return path.resolve(folder, files[0])
}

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

/**
 * Repeats the check until it returns something truthy, and returns that. Fails if the app exits.
 * Each check must limit its own time, because the deadline only applies between checks.
 * @template T @param {string} what @param {() => Promise<T>} check
 */
async function waitFor(what, check) {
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
    if (app?.exitCode != null || app?.signalCode) {
      const reason = app.exitCode ?? app.signalCode
      throw new Error(`Reactotron exited (${reason}) while waiting for ${what}`, { cause })
    }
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
const evaluate = async (expression) =>
  (await devtools("Runtime.evaluate", { expression, returnByValue: true })).result.value

async function captureWindow() {
  const { data } = await devtools("Page.captureScreenshot", { format: "png" })
  fs.writeFileSync(SCREENSHOT, data, "base64")
  return true
}

async function captureFailure() {
  try {
    // Until the app is launched, anything on the DevTools port belongs to another program
    if (!app) throw new Error("The app was not launched")
    await captureWindow()
  } catch (error) {
    // Without a window there can still be an installer or crash dialog on the desktop
    console.warn(`Could not capture the app's window: ${error.message}`)
    if (process.platform === "linux") run("import", ["-window", "root", SCREENSHOT])
    // Only in CI, because on someone's own Mac it asks for permission and captures their desktop
    if (process.platform === "darwin" && process.env.CI) run("screencapture", ["-x", SCREENSHOT])
    if (process.platform === "win32") {
      const script = `
        Add-Type -AssemblyName System.Windows.Forms, System.Drawing
        $bounds = [System.Windows.Forms.Screen]::PrimaryScreen.Bounds
        $bitmap = New-Object System.Drawing.Bitmap $bounds.Width, $bounds.Height
        $graphics = [System.Drawing.Graphics]::FromImage($bitmap)
        $graphics.CopyFromScreen($bounds.Location, [System.Drawing.Point]::Empty, $bounds.Size)
        $bitmap.Save('${SCREENSHOT}')`
      run("powershell", ["-NoProfile", "-Command", script])
    }
  }
}

async function smokeTest() {
  const installer = findInstaller()
  for (const port of [SERVER_PORT, DEVTOOLS_PORT]) {
    if (await isListening(port)) throw new Error(`Port ${port} is taken. Quit Reactotron first.`)
  }

  const executable = installers[path.extname(installer)](installer)
  if (!fs.existsSync(executable)) throw new Error(`The installer did not create ${executable}`)

  console.log(`Launching ${executable}`)
  const appLog = fs.openSync(path.join(OUTPUT_DIR, "reactotron.log"), "w")
  const args = [
    `--remote-debugging-port=${DEVTOOLS_PORT}`,
    `--user-data-dir=${path.join(TEMP_DIR, "user-data")}`, // keeps a developer's own settings out
    "--disable-backgrounding-occluded-windows", // a covered window never answers a screenshot request
  ]
  app = spawn(executable, args, {
    detached: process.platform !== "win32", // its own process group, so that stopApp gets all of it
    stdio: ["ignore", appLog, appLog],
  })
  await once(app, "spawn")
  await waitFor(`a listener on port ${SERVER_PORT}`, () => isListening(SERVER_PORT))

  const userAgent = await waitFor("the app's window", () => evaluate("navigator.userAgent"))
  const version = userAgent.match(/reactotron(?:-app)?\/(\S+)/i)?.[1]
  if (version !== expectedVersion) {
    throw new Error(`Expected version ${expectedVersion}, got ${version} from '${userAgent}'`)
  }
  console.log(`Version ${version} is listening on port ${SERVER_PORT}`)

  const marker = `smoke-test-${randomUUID()}`
  const { createClient } = require("../lib/reactotron-core-client")
  const client = createClient({
    name: "InstallerSmokeTest",
    port: SERVER_PORT,
    createSocket: (/** @type {string} */ url) => new WebSocket(url),
  })
  client.connect()
  client.log(marker)

  let text = ""
  try {
    await waitFor(`'${marker}' on the Timeline`, async () => {
      // The app opens on the Home page, and only the Timeline shows logs
      text = await evaluate("location.hash = '#/timeline'; document.body.innerText")
      return text.includes(marker)
    })
  } finally {
    console.log(`The app shows:\n${text}`)
  }
  // The client must still be connected here, because disconnecting it clears the Timeline
  await waitFor("a screenshot", captureWindow)
  // Catches a crash right after the log or the screenshot
  await waitFor("the app to keep running", () => sleep(2000, true))
}

async function stopApp() {
  if (!app?.pid || app.exitCode !== null || app.signalCode) return
  const exited = once(app, "exit")
  if (process.platform === "win32") run("taskkill", ["/pid", `${app.pid}`, "/T", "/F"])
  else process.kill(-app.pid)
  await Promise.race([exited, sleep(10 * 1000)])
}

async function removeTempDir() {
  // The app's helper processes can hold on to its files for a moment after it exits
  fs.rmSync(TEMP_DIR, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 })
}

fs.rmSync(OUTPUT_DIR, { recursive: true, force: true })
fs.mkdirSync(OUTPUT_DIR, { recursive: true })

let exitCode = 0
try {
  await smokeTest()
  console.log("Installer smoke test passed")
} catch (error) {
  console.error(error)
  exitCode = 1
  await captureFailure().catch((error) => console.warn(error))
}

for (const cleanup of [stopApp, removeTempDir]) {
  await cleanup().catch((error) => console.warn(error))
}
process.exit(exitCode)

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
import { execFileSync } from "node:child_process"
import { randomUUID } from "node:crypto"
import fs from "node:fs"
import { createRequire } from "node:module"
import os from "node:os"
import path from "node:path"
import { setTimeout as sleep } from "node:timers/promises"
import { fileURLToPath } from "node:url"

import {
  SERVER_PORT,
  assertRunning,
  captureWindow,
  checkPorts,
  evaluate,
  launch,
  stopApp,
  waitFor,
} from "./desktop-driver.mjs"

let launched = false
const require = createRequire(import.meta.url)
const ROOT_DIR = path.join(path.dirname(fileURLToPath(import.meta.url)), "..")
const OUTPUT_DIR = path.join(ROOT_DIR, "node_modules", ".cache", "installer-smoke")
const SCREENSHOT = path.join(OUTPUT_DIR, "screenshot.png")
const TEMP_DIR = fs.mkdtempSync(path.join(os.tmpdir(), "installer-smoke-"))

// Below CircleCI's 10 minute limit without output, so that a hung installer still gets a screenshot
const INSTALL_TIMEOUT = 8 * 60 * 1000
const [folder, ending] = process.argv.slice(2)
const expectedVersion =
  process.env.CIRCLE_TAG?.split("@")[1] ?? require("../apps/reactotron-app/package.json").version

/** @param {string} command @param {string[]} args */
const run = (command, args) => {
  console.log(`$ ${command} ${args.join(" ")}`)
  execFileSync(command, args, { stdio: "inherit", timeout: INSTALL_TIMEOUT })
}

// Both Windows installers are per user, and use the same folder
const WINDOWS_EXECUTABLE = path.join(
  process.env.LOCALAPPDATA ?? "",
  "Programs",
  "reactotron-app",
  "Reactotron.exe"
)

/**
 * Each one installs the file, and returns the path of the executable to launch.
 * @type {Record<string, (file: string) => string>}
 */
const installers = {
  ".msi": (file) => {
    const log = path.join(OUTPUT_DIR, "msi.log")
    run("msiexec", ["/i", file, "/qn", "/norestart", "/l*v", log])
    return WINDOWS_EXECUTABLE
  },
  ".exe": (file) => {
    run(file, ["/S"])
    return WINDOWS_EXECUTABLE
  },
  ".deb": (file) => {
    // CI's image already has these, so the app would start there even if the package didn't ask
    const depends = execFileSync("dpkg-deb", ["-f", file, "Depends"], { encoding: "utf8" })
    for (const library of ["libgbm1", "libasound2"]) {
      if (!depends.includes(library)) throw new Error(`The .deb does not depend on ${library}`)
    }
    run("sudo", ["apt-get", "install", "-y", file])
    return "/usr/bin/reactotron-app"
  },
  ".AppImage": (file) => {
    fs.chmodSync(file, 0o755)
    return file
  },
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

function captureDesktop() {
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

async function captureFailure() {
  // Until the app is launched, anything on the DevTools port belongs to another program
  if (launched) {
    try {
      return await captureWindow(SCREENSHOT)
    } catch (error) {
      console.warn(`Could not capture the app's window: ${error.message}`)
    }
  }
  // Without a window there can still be an installer or crash dialog on the desktop
  captureDesktop()
}

async function smokeTest() {
  const installer = findInstaller()
  await checkPorts()
  const executable = installers[path.extname(installer)](installer)
  if (!fs.existsSync(executable)) throw new Error(`The installer did not create ${executable}`)

  launched = true
  await launch(
    executable,
    path.join(TEMP_DIR, "user-data"),
    path.join(OUTPUT_DIR, "reactotron.log")
  )

  const userAgent = await waitFor("the app's window", () => evaluate("navigator.userAgent"))
  const version = userAgent.match(/reactotron(?:-app)?\/(\S+)/i)?.[1]
  if (version !== expectedVersion) {
    throw new Error(`Expected version ${expectedVersion}, got ${version} from '${userAgent}'`)
  }
  console.log(`Version ${version} is listening on port ${SERVER_PORT}`)

  const marker = `smoke-test-${randomUUID()}`
  const core = require("../lib/reactotron-core-client")
  const client = core.createClient({
    name: "InstallerSmokeTest",
    port: SERVER_PORT,
    createSocket: (/** @type {string} */ url) => new WebSocket(url),
  })
  core.assertHasLoggerPlugin(client)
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
  await waitFor("a screenshot", () => captureWindow(SCREENSHOT))
  // Catches a crash right after the log or the screenshot
  await sleep(2000)
  assertRunning("the app to keep running")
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

await stopApp().catch((error) => console.warn(error))
try {
  // The app's helper processes can hold on to its files for a moment after it exits
  fs.rmSync(TEMP_DIR, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 })
} catch (error) {
  console.warn(error)
}
process.exit(exitCode)

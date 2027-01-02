// @ts-check
import assert from "node:assert/strict"
import { execFileSync, spawn, spawnSync } from "node:child_process"
import fs from "node:fs"
import path from "node:path"
import { getRandomPort } from "get-port-please"
import { clickToolbarButton, evaluate, sendCustomCommand, waitFor } from "./desktop-driver.mjs"

/**
 * @param {number} serverPort
 * @param {string} output
 * @param {(what: string, matches: (text: string) => boolean) => Promise<string>} expectWindowText
 */
export async function checkIOS(serverPort, output, expectWindowText) {
  const app = process.env.IOS_APP
  assert(app, "Set IOS_APP to the example app's Debug simulator .app")
  const cwd = path.resolve("apps/example-app")
  const port = String(await getRandomPort())
  const listener = () => {
    const { status, stdout } = spawnSync("lsof", ["-nP", "-t", `-iTCP:${port}`, "-sTCP:LISTEN"], {
      encoding: "utf8",
      timeout: 5000,
    })
    return status === 1 ? "" : stdout.trim()
  }
  /** @param {string[]} args */
  const sim = (...args) =>
    execFileSync("xcrun", ["simctl", ...args], { encoding: "utf8", timeout: 90000 }).trim()
  assert.equal(listener(), "")
  const log = fs.openSync(path.join(output, "metro.log"), "w")
  const metro = spawn(
    process.execPath,
    ["../../node_modules/expo/bin/cli", "start", "--localhost", "--port", port],
    {
      cwd,
      env: { ...process.env, CI: "1", EXPO_PUBLIC_REACTOTRON_PORT: String(serverPort) },
      stdio: ["ignore", log, log],
    }
  )
  fs.closeSync(log)
  let device
  try {
    device = sim("create", "Reactotron smoke", "iPhone 16")
    sim("boot", device)
    sim("install", device, app)
    await waitFor("Metro", async () => {
      if (listener() !== String(metro.pid)) return false
      const directory = execFileSync("lsof", ["-a", "-p", String(metro.pid), "-d", "cwd", "-Fn"], {
        encoding: "utf8",
        timeout: 5000,
      })
      assert(directory.includes(`n${cwd}\n`))
      return true
    })
    let previous
    for (const phase of ["startup", "reload"]) {
      if (phase === "reload") {
        await clickToolbarButton("Clear")
        await expectWindowText("cleared Timeline", (text) => text.includes("No Activity"))
        await evaluate("location.hash = '#/customCommands'")
        await expectWindowText("dev menu command", (text) => text.includes("Show Dev Menu"))
        await sendCustomCommand("Show Dev Menu")
        await evaluate("location.hash = '#/timeline'")
      }
      execFileSync(
        "maestro",
        [
          "--device",
          device,
          "test",
          "--debug-output",
          output,
          "-e",
          `METRO_PORT=${port}`,
          `.maestro/${phase}.yaml`,
        ],
        { cwd, stdio: "inherit", timeout: 150000, killSignal: "SIGKILL" }
      )
      const text = await expectWindowText(
        phase,
        (text) => text.includes("example-app |") && text.includes("This is a console.debug()")
      )
      const reports = text.match(/Hello from Reactotron! \d+/g) ?? []
      assert.equal(reports.length, 1, phase)
      assert.notEqual(reports[0], previous, "Reload reused the startup marker")
      previous = reports[0]
    }
  } catch (error) {
    if (!device) throw error
    await expectWindowText("failure history", () => true).catch(console.warn)
    try {
      sim("io", device, "screenshot", path.join(output, "ios.png"))
    } catch (captureError) {
      console.warn(captureError)
    }
    throw error
  } finally {
    metro.kill()
    if (device) sim("delete", device)
  }
}

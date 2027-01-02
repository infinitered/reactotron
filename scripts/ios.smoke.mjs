// @ts-check
import assert from "node:assert/strict"
import { execFile, execFileSync, spawn, spawnSync } from "node:child_process"
import { once } from "node:events"
import fs from "node:fs"
import path from "node:path"
import { promisify } from "node:util"
import { getRandomPort } from "get-port-please"
import { clickToolbarButton, evaluate, sendCustomCommand, waitFor } from "./desktop-driver.mjs"

/**
 * @param {number} reactotronPort
 * @param {string} output
 * @param {(what: string, matches: (text: string) => boolean) => Promise<string>} expectWindowText
 * @param {() => Promise<string>} readWindowText
 * @param {{endpoint: string, verify: (runFlow: (flow: string) => Promise<void>) => Promise<void>}} [network]
 */
export async function checkIOS(reactotronPort, output, expectWindowText, readWindowText, network) {
  const app = process.env.IOS_APP
  assert(app, "Set IOS_APP to the example app's Debug simulator .app")
  const cwd = path.resolve("apps/example-app")
  const metroPort = String(await getRandomPort())
  const listener = () => {
    const { status, stdout } = spawnSync(
      "lsof",
      ["-nP", "-t", `-iTCP:${metroPort}`, "-sTCP:LISTEN"],
      {
        encoding: "utf8",
        timeout: 5000,
      }
    )
    return status === 1 ? "" : stdout.trim()
  }
  /** @param {string[]} args */
  const sim = (...args) =>
    execFileSync("xcrun", ["simctl", ...args], { encoding: "utf8", timeout: 90000 }).trim()
  assert.equal(listener(), "")
  const log = fs.openSync(path.join(output, "metro.log"), "w")
  const metro = spawn(
    process.execPath,
    ["../../node_modules/expo/bin/cli", "start", "--localhost", "--port", metroPort],
    {
      cwd,
      env: {
        ...process.env,
        CI: "1",
        EXPO_PUBLIC_REACTOTRON_PORT: String(reactotronPort),
        EXPO_PUBLIC_NETWORK_URL: network?.endpoint,
      },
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
    /** @param {string} flow */
    const runFlow = async (flow) => {
      let pending
      const capture = setInterval(() => {
        pending ??= readWindowText()
          .catch(console.warn)
          .finally(() => {
            pending = undefined
          })
      }, 1000)
      try {
        await promisify(execFile)(
          "maestro",
          [
            "--device",
            device,
            "test",
            "--debug-output",
            output,
            "-e",
            `METRO_PORT=${metroPort}`,
            `.maestro/${flow}.yaml`,
          ],
          { cwd, timeout: 150000, killSignal: "SIGKILL" }
        )
      } finally {
        clearInterval(capture)
      }
    }
    if (network) {
      await runFlow("network")
      await network.verify(runFlow)
      return
    }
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
    await evaluate("location.hash = '#/customCommands'")
    await expectWindowText("dev menu command", (text) => text.includes("Show Dev Menu"))
    await sendCustomCommand("Show Dev Menu")
    await evaluate("location.hash = '#/timeline'")
    assert.notEqual(await checkReport("reload"), startup, "Reload reused the startup marker")
  } catch (error) {
    if (!device) throw error
    await readWindowText().catch(console.warn)
    try {
      sim("io", device, "screenshot", path.join(output, "ios.png"))
    } catch (captureError) {
      console.warn(captureError)
    }
    throw error
  } finally {
    try {
      if (metro.exitCode === null && metro.signalCode === null) {
        const exited = once(metro, "exit")
        metro.kill()
        const force = setTimeout(() => metro.kill("SIGKILL"), 5000)
        await exited
        clearTimeout(force)
      }
    } finally {
      if (device) sim("delete", device)
    }
  }
}

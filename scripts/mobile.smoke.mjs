// @ts-check
import assert from "node:assert/strict"
import { execFile, execFileSync, spawn, spawnSync } from "node:child_process"
import { once } from "node:events"
import fs from "node:fs"
import path from "node:path"
import { promisify } from "node:util"
import { checkPort, getRandomPort } from "get-port-please"
import { waitFor } from "./desktop-driver.mjs"

export const android = process.argv.includes("--android")

async function availableConsolePort() {
  const devices = execFileSync("adb", ["devices"], { encoding: "utf8", timeout: 10000 })
  // ADB discovers emulators on odd ports immediately after their even console ports.
  for (let port = 5554; port <= 5584; port += 2) {
    if (devices.includes(`emulator-${port}`)) continue
    if ((await checkPort(port, "127.0.0.1")) && (await checkPort(port + 1, "127.0.0.1"))) {
      return String(port)
    }
  }
  throw new Error("No free Android emulator port pair")
}

/** @param {string} name @param {string} output @param {string} consolePort */
function startEmulator(name, output, consolePort) {
  const abi = process.arch === "arm64" ? "arm64-v8a" : "x86_64"
  const image = `system-images;android-35;google_apis;${abi}`
  execFileSync("avdmanager", ["create", "avd", "-n", name, "-k", image, "-d", "pixel_7"], {
    input: "no\n",
    timeout: 60000,
  })
  const log = fs.openSync(path.join(output, "emulator.log"), "w")
  const emulator = spawn(
    "emulator",
    [
      "-avd",
      name,
      "-port",
      consolePort,
      "-no-window",
      "-no-audio",
      "-no-snapshot",
      "-gpu",
      "swiftshader_indirect",
    ],
    { stdio: ["ignore", log, log] }
  )
  fs.closeSync(log)
  return emulator
}

/** @param {import("node:child_process").ChildProcess} child */
async function stop(child) {
  if (!child.pid || child.exitCode !== null || child.signalCode !== null) return
  const exited = once(child, "exit")
  child.kill()
  const force = setTimeout(() => child.kill("SIGKILL"), 10000)
  await exited
  clearTimeout(force)
}

/**
 * @param {number} reactotronPort
 * @param {string} output
 * @param {() => Promise<string>} readWindowText
 * @param {(runFlow: (flow: string) => Promise<void>) => Promise<void>} scenario
 * @param {string} [networkUrl]
 */
export async function runMobile(reactotronPort, output, readWindowText, scenario, networkUrl) {
  const app = android
    ? "apps/example-app/android/app/build/outputs/apk/debug/app-debug.apk"
    : process.env.IOS_APP
  assert(app, "Set IOS_APP to the example app's Debug simulator .app")
  const cwd = path.resolve("apps/example-app")
  const metroPort = String(await getRandomPort())
  const consolePort = android ? await availableConsolePort() : ""
  const serial = `emulator-${consolePort}`
  /** @param {string[]} args */
  const adb = (...args) =>
    execFileSync("adb", ["-s", serial, ...args], { encoding: "utf8", timeout: 30000 }).trim()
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
        EXPO_PUBLIC_NETWORK_URL: networkUrl,
      },
      stdio: ["ignore", log, log],
    }
  )
  fs.closeSync(log)
  let device
  let emulator
  const name = `reactotron-${metroPort}`
  try {
    if (android) {
      emulator = startEmulator(name, output, consolePort)
      await once(emulator, "spawn")
      adb("wait-for-device")
      assert.equal(adb("emu", "avd", "name").split("\n")[0].trim(), name)
      device = serial
      await waitFor(
        "Android boot",
        async () => adb("shell", "getprop", "sys.boot_completed") === "1",
        5 * 60 * 1000 // a cold boot on CI can take over two minutes
      )
      for (const scale of [
        "window_animation_scale",
        "transition_animation_scale",
        "animator_duration_scale",
      ]) {
        adb("shell", "settings", "put", "global", scale, "0")
      }
      // Keep Maestro's end-of-flow logcat dump small so ADB retains the reverse tunnels.
      adb("shell", "setprop", "log.tag", "S")
      adb("shell", "setprop", "log.tag.ReactNative", "V")
      adb("shell", "setprop", "log.tag.ReactNativeJS", "V")
      adb("install", app)
      const ports = [metroPort, String(reactotronPort)]
      if (networkUrl) ports.push(new URL(networkUrl).port)
      for (const port of ports) adb("reverse", `tcp:${port}`, `tcp:${port}`)
      execFileSync(
        "adb",
        [
          "-s",
          serial,
          "shell",
          "run-as com.exampleapp sh -c 'mkdir -p shared_prefs && cat > shared_prefs/com.exampleapp_preferences.xml'",
        ],
        {
          input: `<map><string name="debug_http_host">localhost:${metroPort}</string></map>`,
          timeout: 10000,
        }
      )
    } else {
      device = sim("create", "Reactotron smoke", "iPhone 16")
      sim("boot", device)
      sim("install", device, app)
    }
    await waitFor("Metro", async () => {
      if (listener() !== String(metro.pid)) return false
      const directory = execFileSync("lsof", ["-a", "-p", String(metro.pid), "-d", "cwd", "-Fn"], {
        encoding: "utf8",
        timeout: 5000,
      })
      assert(directory.includes(`n${cwd}\n`))
      return true
    })
    if (android) adb("shell", "am", "start", "-n", "com.exampleapp/.MainActivity")
    /** @param {string} flow */
    const runFlow = async (flow) => {
      if (android && flow === "reload") adb("shell", "input", "keyevent", "82")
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
    await scenario(runFlow)
  } catch (error) {
    if (!device) throw error
    await readWindowText().catch(console.warn)
    try {
      if (android) {
        fs.writeFileSync(
          path.join(output, "android.png"),
          execFileSync("adb", ["-s", device, "exec-out", "screencap", "-p"], {
            timeout: 10000,
            maxBuffer: 10000000,
          })
        )
      } else sim("io", device, "screenshot", path.join(output, "ios.png"))
    } catch (captureError) {
      console.warn(captureError)
    }
    throw error
  } finally {
    try {
      await stop(metro)
    } finally {
      if (emulator) {
        await stop(emulator)
        execFileSync("avdmanager", ["delete", "avd", "-n", name], { timeout: 30000 })
      } else if (device) sim("delete", device)
    }
  }
}

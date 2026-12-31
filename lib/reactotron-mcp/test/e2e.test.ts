/**
 * App -> relay -> MCP server -> MCP client, over real sockets. The app is the
 * real client library with the Redux plugin and a real store, so nothing here
 * hand-writes the wire protocol (except AsyncStorage, which needs React Native).
 * The MMKV plugin is real too, over an in-memory stand-in for the native storage.
 */
import { Client as McpClient } from "@modelcontextprotocol/sdk/client/index.js"
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js"
import { getPort } from "get-port-please"
import { createClient } from "reactotron-core-client"
import { createServer } from "reactotron-core-server"
import mmkvPlugin from "reactotron-react-native-mmkv"
import { reactotronRedux } from "reactotron-redux"
import { createStore } from "redux"
import WebSocket from "ws"
import { createMcpServer } from "../src/mcp-server"

const PIN = "PIN-9911"
const PASSWORD = "hunter2-do-not-leak"
const NEW_PIN = "PIN-2204"
const NEW_PASSWORD = "correct-horse-do-not-leak"
const API_KEY = "sk-e2e000000000000000000000"

const initialState = {
  counter: 0,
  user: { name: "Ada", password: PASSWORD },
  vault: { pin: PIN },
}

function reducer(state = initialState, action: { type: string }) {
  switch (action.type) {
    case "increment":
      return { ...state, counter: state.counter + 1 }
    case "rotateSecrets":
      return { ...state, user: { ...state.user, password: NEW_PASSWORD }, vault: { pin: NEW_PIN } }
    case "storeMap":
      return {
        ...state,
        lookup: new Map([["password", PASSWORD], ["pin", PIN], ["name", "Ada"]]),
      }
    default:
      return state
  }
}

let relay: ReturnType<typeof createServer>
let mcp: ReturnType<typeof createMcpServer>
let mcpClient: McpClient
let app: any
let relayPort: number
let received: string[]
let storage: ReturnType<typeof createStorage>

function createStorage() {
  const values = new Map<string, string>()
  const listeners = new Set<(key: string) => void>()
  const changed = (key: string) => listeners.forEach((listener) => listener(key))
  return {
    set(key: string, value: string) {
      values.set(key, value)
      changed(key)
    },
    delete(key: string) {
      values.delete(key)
      changed(key)
    },
    getString: (key: string) => values.get(key),
    addOnValueChangedListener(listener: (key: string) => void) {
      listeners.add(listener)
      return { remove: () => listeners.delete(listener) }
    },
  }
}

async function until(condition: () => boolean) {
  const deadline = Date.now() + 3000
  while (!condition()) {
    if (Date.now() > deadline) throw new Error("Timed out waiting for the app")
    await new Promise((r) => setTimeout(r, 10))
  }
}

const receivedCount = (type: string) => received.filter((t) => t === type).length

async function callTool(name: string, args: Record<string, unknown> = {}) {
  const result: any = await mcpClient.callTool({ name, arguments: args })
  return JSON.parse(result.content[0].text)
}

async function readResource(path: string): Promise<string> {
  const result: any = await mcpClient.readResource({ uri: `reactotron://${path}` })
  return result.contents[0].text
}

async function connectApp(mcpRedaction?: any) {
  storage = createStorage()
  app = createClient({
    name: "E2EApp",
    port: relayPort,
    // Closing a socket that never connected emits an error, which would crash Jest.
    createSocket: (url: string) => new WebSocket(url).on("error", () => {}) as any,
    getClientId: async () => "e2e-app",
    mcpRedaction,
  })
    .use(reactotronRedux() as any)
    .use(mmkvPlugin({ storage: storage as any }) as any)
  createStore(reducer, app.createEnhancer())
  app.connect()
  await until(() => relay.connections.length === 1)
}

async function disconnectApp() {
  app.close()
  await until(() => relay.connections.length === 0)
}

beforeEach(async () => {
  relayPort = await getPort({ random: true })
  const mcpPort = await getPort({ random: true })

  relay = createServer({ port: relayPort })
  received = []
  relay.on("command", (command: any) => received.push(command.type))
  relay.start()

  mcp = createMcpServer(relay)
  await mcp.start(mcpPort)

  await connectApp({ additionalRules: { statePathPatterns: ["vault.*", "lookup.pin"] } })

  mcpClient = new McpClient({ name: "e2e", version: "1.0.0" })
  await mcpClient.connect(
    new StreamableHTTPClientTransport(new URL(`http://127.0.0.1:${mcpPort}/mcp`))
  )
})

afterEach(async () => {
  // Setup may have failed partway. The relay's timer would then keep Jest alive.
  await mcpClient?.close()
  app?.close()
  mcp?.stop()
  relay?.stop()
})

describe("redaction of what the app sends", () => {
  test("request_state masks sensitive keys and state paths", async () => {
    const user = await callTool("request_state", { path: "user" })
    expect(user.state).toEqual({ name: "Ada", password: "[REDACTED]" })

    const vault = await callTool("request_state", { path: "vault" })
    expect(vault.state).toEqual({ pin: "[REDACTED]" })

    const pin = await callTool("request_state", { path: "vault.pin" })
    expect(pin.state).toBe("[REDACTED]")
  })

  test("a sensitive value requested by its exact path is masked", async () => {
    const password = await callTool("request_state", { path: "user.password" })
    expect(password.state).toBe("[REDACTED]")

    for (const path of ["state/current", "timeline", "timeline/state.values.response"]) {
      expect(await readResource(path)).not.toContain(PASSWORD)
    }
  })

  test.each(["user.password", "user.*"])("a subscription to %s is masked", async (path) => {
    await callTool("subscribe_state", { path })
    await until(() => receivedCount("state.values.change") > 0)

    for (const resource of ["state/subscriptions", "timeline/state.values.change"]) {
      const text = await readResource(resource)
      expect(text).toContain("[REDACTED]")
      expect(text).not.toContain(PASSWORD)
    }
  })

  test("request_state without a path returns the whole state, masked", async () => {
    const result = await callTool("request_state")
    expect(result.state).toEqual({
      counter: 0,
      user: { name: "Ada", password: "[REDACTED]" },
      vault: { pin: "[REDACTED]" },
    })
  })

  test("whole state sent as a keys reply by older Redux plugins is masked", async () => {
    // They answer a values request that has no path this way.
    app.stateKeysResponse(null, initialState)
    await until(() => receivedCount("state.keys.response") > 0)

    for (const path of ["timeline", "timeline/state.keys.response"]) {
      const text = await readResource(path)
      expect(text).toContain("[REDACTED]")
      expect(text).not.toContain(PIN)
      expect(text).not.toContain(PASSWORD)
    }
  })

  test("request_state_keys ignores whole state sent as a keys reply", async () => {
    const { stateKeysResponse } = app
    app.stateKeysResponse = (path: string | null, keys: string[]) => {
      stateKeysResponse(null, initialState)
      stateKeysResponse(path, keys)
    }

    const result = await callTool("request_state_keys")
    expect(result.keys).toEqual(["counter", "user", "vault"])
  })

  test("state backups are masked by state path", async () => {
    relay.send("state.backup.request", {})
    await until(() => receivedCount("state.backup.response") > 0)

    for (const path of ["timeline", "timeline/state.backup.response"]) {
      const text = await readResource(path)
      expect(text).toContain("[REDACTED]")
      expect(text).not.toContain(PIN)
    }
  })

  test("state diffs on Redux actions are masked", async () => {
    await callTool("dispatch_action", { actionType: "rotateSecrets" })

    const text = await readResource("timeline/state.action.complete")
    expect(text).toContain('"path":["user","password"]')
    for (const secret of [PASSWORD, PIN, NEW_PASSWORD, NEW_PIN]) {
      expect(text).not.toContain(secret)
    }
  })

  test("a Map in Redux state is masked by its keys", async () => {
    await callTool("dispatch_action", { actionType: "storeMap" })
    const lookup = await callTool("request_state", { path: "lookup" })
    expect(lookup.state).toEqual([
      ["password", "[REDACTED]"],
      ["pin", "[REDACTED]"],
      ["name", "Ada"],
    ])

    await callTool("subscribe_state", { path: "lookup" })
    await until(() => receivedCount("state.values.change") > 0)

    for (const path of [
      "state/current",
      "state/subscriptions",
      "timeline/state.values.response",
      "timeline/state.action.complete",
    ]) {
      const text = await readResource(path)
      expect(text).toContain('["password","[REDACTED]"]')
      expect(text).not.toContain(PASSWORD)
      expect(text).not.toContain(PIN)
    }
  })

  test("the state reply stays masked in the timeline resources", async () => {
    await callTool("request_state", { path: "vault" })

    // Each resource shows something different, so prove the reply is in each one.
    for (const [path, expected] of [
      ["state/current", "[REDACTED]"],
      ["timeline", "path: vault"],
      ["timeline/state.values.response", "[REDACTED]"],
    ]) {
      const text = await readResource(path)
      expect(text).toContain(expected)
      expect(text).not.toContain(PIN)
    }
  })

  test("subscribed state changes are masked by state path", async () => {
    await callTool("subscribe_state", { path: "vault" })
    await until(() => receivedCount("state.values.change") > 0)

    for (const path of ["state/subscriptions", "timeline/state.values.change"]) {
      const text = await readResource(path)
      expect(text).toContain("[REDACTED]")
      expect(text).not.toContain(PIN)
    }
  })

  test("AsyncStorage values under a sensitive storage key are masked", async () => {
    app.send("asyncStorage.mutation", {
      action: "setItem",
      data: { key: "@auth/password", value: PASSWORD },
    })
    await until(() => receivedCount("asyncStorage.mutation") > 0)

    for (const path of ["asyncstorage", "timeline", "timeline/asyncStorage.mutation"]) {
      const text = await readResource(path)
      expect(text).toContain("@auth/password")
      expect(text).not.toContain(PASSWORD)
    }
  })

  test.each([
    ["a sensitive storage key", "authToken", PASSWORD, "[REDACTED]"],
    [
      "JSON under another key",
      "profile",
      `{"user":"Ada","password":"${PASSWORD}"}`,
      '{"user":"Ada","password":"[REDACTED]"}',
    ],
    ["truncated JSON", "draft", `{"password":"${PASSWORD}"`, "[REDACTED]"],
    ["a token under another key", "note", `key ${API_KEY}`, "key [REDACTED]"],
    ["nothing secret", "theme", "dark", "dark"],
  ])("an MMKV write with %s is masked", async (_, key, value, shown) => {
    storage.set(key, value)
    await until(() => receivedCount("display") > 0)

    for (const path of ["timeline", "timeline/display"]) {
      const text = await readResource(path)
      expect(text).not.toContain(PASSWORD)
      expect(text).not.toContain(API_KEY)
    }

    const [event] = JSON.parse(await readResource("timeline/display")).events
    expect(event.payload.value).toEqual({ key, value: shown })
    expect(event.payload.preview).toBe(`Set "${key}" to ${shown}`)
  })

  test("an MMKV delete under a sensitive storage key still reads as a change", async () => {
    storage.set("authToken", PASSWORD)
    storage.delete("authToken")
    await until(() => receivedCount("display") > 1)

    const text = await readResource("timeline/display")
    expect(text).not.toContain(PASSWORD)
    expect(text).toContain("authToken")
  })

  test("custom commands list their args, with secrets masked", async () => {
    app.onCustomCommand({
      command: "login",
      handler: () => {},
      description: `Signs in with ${API_KEY}`,
      args: [{ name: "email", type: "string" }],
    })
    await until(() => receivedCount("customCommand.register") > 0)

    const result = await callTool("list_custom_commands")
    expect(result.commands[0].args).toEqual([{ name: "email", type: "string" }])
    expect(result.commands[0].description).toBe("Signs in with [REDACTED]")
  })
})

describe("an app's own rules and its buffered events", () => {
  const EVENT_RESOURCES = [
    "state/current",
    "state/subscriptions",
    "network/log",
    "benchmarks",
    "asyncstorage",
    "timeline",
    "timeline/state.values.response",
    "timeline/state.values.change",
    "timeline/api.response",
    "timeline/benchmark.report",
    "timeline/asyncStorage.mutation",
    "timeline/log",
  ]

  async function bufferSecrets() {
    await callTool("request_state", { path: "vault" })
    await callTool("subscribe_state", { path: "vault" })
    app.apiResponse({ url: "/", data: { pin: PIN } }, { status: 200, body: { pin: PIN } }, 1)
    app.send("benchmark.report", { title: "Startup", steps: [{ pin: PIN }] })
    app.send("asyncStorage.mutation", { action: "setItem", data: { key: "pin", value: PIN } })
    app.log({ pin: PIN })
    await until(() => receivedCount("log") > 0 && receivedCount("state.values.change") > 0)
    // Otherwise the relay renews it on reconnect, and the new connection sends the value itself.
    await callTool("unsubscribe_state", { path: "vault" })
  }

  async function expectMasked() {
    for (const path of EVENT_RESOURCES) {
      expect([path, await readResource(path)]).toEqual([path, expect.not.stringContaining(PIN)])
    }
  }

  beforeEach(async () => {
    await disconnectApp()
    received.length = 0
    await connectApp({
      additionalRules: { sensitiveKeys: ["pin"], statePathPatterns: ["vault.*"] },
    })
    await bufferSecrets()
  })

  test("still apply after the app disconnects", async () => {
    await disconnectApp()
    await expectMasked()
  })

  test.each([
    ["no rules", undefined],
    ["weaker rules", { additionalRules: { sensitiveKeys: ["other"] } }],
  ])("still apply after the app reconnects with %s", async (_, mcpRedaction) => {
    await disconnectApp()
    await connectApp(mcpRedaction)
    await expectMasked()

    // The new connection's own events follow its own rules.
    app.log({ pin: "new-connection" })
    await until(() => receivedCount("log") > 1)
    expect(await readResource("timeline/log")).toContain("new-connection")
  })

  test("a rule added on reconnect covers earlier events, also once the app is gone", async () => {
    app.log({ badge: "badge-7" })
    await until(() => receivedCount("log") > 1)
    await disconnectApp()
    await connectApp({ additionalRules: { sensitiveKeys: ["badge"] } })
    expect(await readResource("timeline/log")).not.toContain("badge-7")

    await disconnectApp()
    expect(await readResource("timeline/log")).not.toContain("badge-7")
    await expectMasked()
  })

  test("follow the current server settings after a disconnect", async () => {
    await disconnectApp()
    await connectApp({ disableRedaction: true })
    app.log({ password: PASSWORD })
    await until(() => receivedCount("log") > 1)
    await disconnectApp()

    expect(await readResource("timeline/log")).not.toContain(PASSWORD)
    mcp.updateRedactionConfig({ allowClientDisable: true })
    expect(await readResource("timeline/log")).toContain(PASSWORD)
    await expectMasked()
    mcp.updateRedactionConfig({ allowClientDisable: false })
    expect(await readResource("timeline/log")).not.toContain(PASSWORD)
  })
})

describe("secrets in strings the app sends", () => {
  test("app patterns with the same group name keep default and custom tokens masked", async () => {
    await disconnectApp()
    await connectApp({
      additionalRules: { valuePatterns: ["(?<id>PIN-\\d+)", "(?<id>badge-\\d+)"] },
    })
    app.log(`seen ${API_KEY} ${PIN} badge-7`)
    await until(() => receivedCount("log") > 0)

    const log = JSON.parse(await readResource("timeline/log")).events[0].payload.message
    expect(log).toBe("seen [REDACTED] [REDACTED] [REDACTED]")
  })

  test.each([
    ["an encoded query parameter name", `https://x.test/cb?access%5Ftoken=${PASSWORD}&a=1`],
    ["an encoded form field name", `a=1&%70assword=${PASSWORD}`],
    ["a URL fragment", `https://x.test/cb#access_token=${PASSWORD}&a=1`],
    ["a URL fragment after a query", `https://x.test/cb?a=1#access_token=${PASSWORD}`],
    ["a large form", `password=${PASSWORD}&pad=${"x".repeat(9000)}`],
    ["a large JSON body", `{"password":"${PASSWORD}","pad":"${"x".repeat(1_000_000)}"}`],
  ])("%s is masked", async (_, text) => {
    app.apiResponse({ url: text, data: text }, { status: 200, body: text }, 1)
    app.log(text)
    await until(() => receivedCount("log") > 0)

    for (const path of ["network/log", "timeline", "timeline/api.response", "timeline/log"]) {
      const resource = await readResource(path)
      expect(resource).toContain("[REDACTED]")
      expect(resource).not.toContain(PASSWORD)
    }
  })
})

describe("malformed redaction rules from the app", () => {
  test("are skipped, and the valid rules still apply", async () => {
    await disconnectApp()
    const rules = {
      sensitiveKeys: [null, { a: 1 }, "pin", 42],
      statePathPatterns: [null, ["x"], "vault.*"],
      valuePatterns: [null, {}, "badge-[0-9]+"],
    }
    await connectApp({ additionalRules: rules, removeRules: rules })
    app.log({ pin: PIN, 42: PIN, password: PASSWORD, note: "badge-7", name: "Ada" })
    await until(() => receivedCount("log") > 0)
    const mask = "[REDACTED]"

    const log = JSON.parse(await readResource("timeline/log")).events[0].payload.message
    expect(log).toEqual({ pin: mask, 42: mask, password: mask, note: mask, name: "Ada" })
    expect((await callTool("request_state", { path: "vault" })).state).toEqual({ pin: mask })

    mcp.updateRedactionConfig({ allowClientRemoveRules: true })
    expect(await readResource("timeline/log")).not.toContain(PIN)
  })
})

test("state data with a malformed path is masked, and reads still work", async () => {
  const path = ["vault", { toString: 1, valueOf: 1 }]
  app.send("state.action.complete", { name: "set", diff: [{ path, value: PIN, oldValue: PIN }] })
  app.send("state.values.response", { path, value: PIN })
  await until(() => receivedCount("state.values.response") > 0)

  for (const resource of [
    "state/current",
    "timeline",
    "timeline/state.action.complete",
    "timeline/state.values.response",
  ]) {
    const text = await readResource(resource)
    expect(text).toContain('"_meta"')
    expect(text).not.toContain(PIN)
  }
})

describe("tool replies", () => {
  test("concurrent state requests each get their own path's value", async () => {
    const [counter, user] = await Promise.all([
      callTool("request_state", { path: "counter" }),
      callTool("request_state", { path: "user" }),
    ])

    expect(counter.state).toBe(0)
    expect(user.state.name).toBe("Ada")
  })

  test("still see replies once the 500-event buffer is full", async () => {
    for (let i = 0; i < 500; i++) app.log(`event ${i}`)
    await until(() => receivedCount("log") === 500)

    const dispatched = await callTool("dispatch_action", { actionType: "increment" })
    expect(dispatched.confirmed).toBe(true)

    const state = await callTool("request_state", { path: "counter" })
    expect(state.state).toBe(1)

    const keys = await callTool("request_state_keys", { path: "user" })
    expect(keys.keys).toEqual(["name", "password"])
  })
})

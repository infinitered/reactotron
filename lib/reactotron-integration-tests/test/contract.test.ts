/** What an app sends must be what the desktop app receives. */
import { cleanUp, connect, createApp, startRelay, until } from "./harness"

afterEach(cleanUp)

async function setUp(options?: Record<string, unknown>) {
  const server = await startRelay()
  const app = createApp(server.port, options)
  await connect(app, server.relay)

  async function roundTrip(value: unknown) {
    const before = server.received("display").length
    app.send("display", { name: "value", value: { value } })
    await until(() => server.received("display").length > before)
    return server.received("display")[before].payload.value.value
  }

  return { ...server, app, roundTrip }
}

test.each([
  ["null", null],
  ["undefined", undefined],
  ["false", false],
  ["true", true],
  ["zero", 0],
  ["an empty string", ""],
  ["Infinity", Infinity],
  ["-Infinity", -Infinity],
  ["nested falsy values", { list: [null, 0, false, "", undefined] }],
])("%s arrives unchanged", async (_name, value) => {
  const { roundTrip } = await setUp()
  expect(await roundTrip(value)).toStrictEqual(value)
})

test.each([
  ["a BigInt", BigInt("9007199254740993"), "9007199254740993"],
  ["a Map", new Map([["key", 0]]), [["key", 0]]],
  ["a Set", new Set([null, "a"]), [null, "a"]],
  ["an anonymous function", [() => {}], ["fn()"]],
  [
    "a named function",
    function save() {
      return true
    },
    " save() ",
  ],
])("%s arrives in its readable form", async (_name, value, expected) => {
  const { roundTrip } = await setUp()
  expect(await roundTrip(value)).toStrictEqual(expected)
})

test("the server learns who connected", async () => {
  const { relay } = await setUp({ client: { platform: "ios" } })

  expect(relay.connections).toEqual([
    expect.objectContaining({
      name: "IntegrationApp",
      platform: "ios",
      clientId: "integration-app",
    }),
  ])
})

test("an app without an ID is given one", async () => {
  const setClientId = jest.fn()
  const { relay } = await setUp({ getClientId: async () => "", setClientId })

  await until(() => setClientId.mock.calls.length === 1)
  expect(setClientId).toHaveBeenCalledWith((relay.connections[0] as any).clientId)
})

test("a custom command registers, runs with its arguments, and unregisters", async () => {
  const { app, relay, received } = await setUp()
  const handler = jest.fn()

  const unregister = app.onCustomCommand({
    command: "greet",
    handler,
    args: [{ name: "who", type: "string" }],
  })
  await until(() => received("customCommand.register").length === 1)
  expect(relay.customCommands.get("integration-app")).toEqual([
    expect.objectContaining({ command: "greet" }),
  ])

  relay.sendCustomMessage({ command: "greet", args: { who: "Ada" } }, "integration-app")
  await until(() => handler.mock.calls.length === 1)
  expect(handler).toHaveBeenCalledWith({ who: "Ada" })

  unregister()
  await until(() => received("customCommand.unregister").length === 1)
  expect(relay.customCommands.get("integration-app")).toEqual([])
})

test("a command aimed at one app doesn't reach the others", async () => {
  const { relay, port } = await startRelay()
  const handlers = [jest.fn(), jest.fn()]
  for (const [index, handler] of handlers.entries()) {
    const app = createApp(port, { getClientId: async () => `app-${index}` })
    app.onCustomCommand("ping", handler)
    await connect(app, relay)
  }

  relay.sendCustomMessage("ping", "app-1")
  await until(() => handlers[1].mock.calls.length === 1)
  relay.sendCustomMessage("ping", "app-0")
  await until(() => handlers[0].mock.calls.length === 1)

  expect(handlers[1]).toHaveBeenCalledTimes(1)
})

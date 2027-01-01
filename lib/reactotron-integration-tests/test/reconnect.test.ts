/** Restarts and reloads must not lose or duplicate anything. */
import { reactotronRedux } from "reactotron-redux"
import { createStore } from "redux"

import { cleanUp, connect, createApp, startRelay, until, type Relay } from "./harness"

afterEach(cleanUp)

const initialState = { counter: 0, user: { name: "Ada", age: 36 } }

function reducer(state = initialState, action: { type: string }) {
  if (action.type === "increment") return { ...state, counter: state.counter + 1 }
  return state
}

function createReduxApp(port: number) {
  const app = createApp(port).use(reactotronRedux())
  const store = createStore(reducer, app.createEnhancer())
  return { app, store }
}

/** Waits until everything sent before this call has reached both ends. */
async function settle(app: any, server: Awaited<ReturnType<typeof startRelay>>) {
  const handled = jest.fn()
  app.onCustomCommand("settle", handled)
  server.relay.sendCustomMessage("settle")
  await until(() => handled.mock.calls.length > 0)

  const before = server.received("benchmark.report").length
  app.send("benchmark.report", { title: "settle", steps: [] })
  await until(() => server.received("benchmark.report").length > before)
}

const messages = (commands: any[]) => commands.map((command) => command.payload.message)

async function appDisconnected(relay: Relay) {
  await until(() => relay.connections.length === 0)
}

describe("each log arrives exactly once", () => {
  test("when the app logs before the server is up", async () => {
    const { relay, port, received } = await startRelay()
    const app = createApp(port)
    app.log("early")

    await connect(app, relay)
    app.log("late")

    await until(() => received("log").length === 2)
    expect(messages(received("log"))).toEqual(["early", "late"])
  })

  test("after the desktop app restarts", async () => {
    const first = await startRelay()
    const onDisconnect = jest.fn()
    const app = createApp(first.port, { onDisconnect })
    await connect(app, first.relay)
    app.log("before")
    await until(() => first.received("log").length === 1)

    first.relay.stop()
    await until(() => onDisconnect.mock.calls.length === 1)
    app.log("while down")

    const second = await startRelay(first.port)
    await connect(app, second.relay)
    app.log("after")

    await until(() => second.received("log").length === 2)
    await settle(app, second)
    expect(messages(second.received("log"))).toEqual(["while down", "after"])
  })

  test("after the app reloads with the same client ID", async () => {
    const server = await startRelay()
    const old = createApp(server.port)
    old.onCustomCommand("reset", () => {})
    await connect(old, server.relay)
    old.close()
    await appDisconnected(server.relay)

    const reloaded = createApp(server.port)
    reloaded.onCustomCommand("reset", () => {})
    await connect(reloaded, server.relay)
    reloaded.log("reloaded")

    await settle(reloaded, server)
    expect(messages(server.received("log"))).toEqual(["reloaded"])
    expect(server.relay.connections).toHaveLength(1)
    expect(
      server.relay.customCommands.get("integration-app").filter((c) => c.command === "reset")
    ).toHaveLength(1)
  })

  test("when the app calls connect twice", async () => {
    const server = await startRelay()
    const app = createApp(server.port)
    await connect(app, server.relay)
    app.connect()
    await until(() => server.received("client.intro").length === 2)

    app.log("once")

    await settle(app, server)
    expect(messages(server.received("log"))).toEqual(["once"])
    expect(server.relay.connections).toHaveLength(1)
  })
})

test("two reconnects preserve one command invocation and one Redux report per trigger", async () => {
  const server = await startRelay()
  const { relay } = server
  const { app, store } = createReduxApp(server.port)
  const reset = jest.fn()
  app.onCustomCommand("reset", reset)
  async function connectAndWaitForResetRegistration() {
    await connect(app, relay)
    await until(
      () => relay.customCommands.get("integration-app")?.some((c) => c.command === "reset") === true
    )
  }

  await connectAndWaitForResetRegistration()
  for (let i = 0; i < 2; i++) {
    app.close()
    await appDisconnected(relay)
    await connectAndWaitForResetRegistration()
  }

  relay.sendCustomMessage("reset")
  store.dispatch({ type: "increment" })
  await settle(app, server)
  expect(reset).toHaveBeenCalledTimes(1)
  expect(server.received("state.action.complete").map((c) => c.payload.action)).toEqual([
    { type: "increment" },
  ])
})

describe("state subscriptions", () => {
  async function setUp() {
    const server = await startRelay()
    const { app, store } = createReduxApp(server.port)
    await connect(app, server.relay)

    async function reload() {
      app.close()
      await appDisconnected(server.relay)
      const next = createReduxApp(server.port)
      await connect(next.app, server.relay)
      return next
    }

    /** The paths reported for one dispatched action. */
    async function changedPaths(target = { app, store }) {
      await settle(target.app, server)
      const before = server.received("state.values.change").length
      target.store.dispatch({ type: "increment" })
      await settle(target.app, server)
      return server
        .received("state.values.change")
        .slice(before)
        .flatMap((command) => command.payload.changes.map((change: any) => change.path))
        .sort()
    }

    return { ...server, app, store, reload, changedPaths }
  }

  // What the desktop app sends when you edit the subscription list.
  const subscribe = (relay: Relay, paths: string[]) =>
    relay.send("state.values.subscribe", { paths })

  test.each([
    ["a path", ["counter"], ["counter"]],
    ["a wildcard", ["user.*"], ["user.age", "user.name"]],
  ])("%s survives a reload", async (_name, paths, expected) => {
    const { relay, reload, changedPaths } = await setUp()
    subscribe(relay, paths)

    expect(await changedPaths()).toEqual(expected)
    expect(await changedPaths(await reload())).toEqual(expected)
    expect(relay.subscriptions).toEqual(paths)
  })

  test("a removed path stays removed after a reload", async () => {
    const { relay, reload, changedPaths } = await setUp()
    subscribe(relay, ["counter", "user.name"])
    subscribe(relay, ["user.name"])

    expect(await changedPaths(await reload())).toEqual(["user.name"])
  })

  test("cleared subscriptions stay cleared after a reload", async () => {
    const { relay, reload, changedPaths } = await setUp()
    subscribe(relay, ["counter"])
    await changedPaths()
    subscribe(relay, [])

    expect(await changedPaths(await reload())).toEqual([])
  })

  describe("with two apps", () => {
    async function setUpTwo() {
      const server = await startRelay()
      const start = async (id: string) => {
        const next = createReduxApp(server.port)
        next.app.options.getClientId = async () => id
        await connect(next.app, server.relay)
        return next
      }
      /** The paths one app reports for a dispatched action. */
      const reported = async ({ app, store }: ReturnType<typeof createReduxApp>) => {
        await settle(app, server)
        const before = server.received("state.values.change").length
        store.dispatch({ type: "increment" })
        await settle(app, server)
        return server
          .received("state.values.change")
          .slice(before)
          .flatMap((command) => command.payload.changes.map((change: any) => change.path))
          .sort()
      }
      const first = await start("first")
      const second = await start("second")
      const clearFirst = () => server.relay.send("state.values.subscribe", { paths: [] }, "first")
      return { ...server, start, reported, first, second, clearFirst }
    }

    test("one app's list doesn't replace another's when something connects", async () => {
      const { relay, start, reported, first, second, clearFirst } = await setUpTwo()
      subscribe(relay, ["counter"])
      clearFirst()

      await start("third")

      expect(await reported(second)).toEqual(["counter"])
      first.app.close()
      await until(() => relay.connections.length === 2)
      expect(await reported(await start("first"))).toEqual([])
    })

    test("an app we haven't seen gets the list for all apps, not another app's", async () => {
      const { relay, start, reported, clearFirst } = await setUpTwo()
      subscribe(relay, ["counter"])
      clearFirst()

      expect(await reported(await start("third"))).toEqual(["counter"])
    })

    test("subscribing and unsubscribing for all apps keeps each app's own paths", async () => {
      const { relay, reported, first, second, clearFirst } = await setUpTwo()
      subscribe(relay, ["counter"])
      clearFirst()

      relay.stateValuesSubscribe("user.name")
      expect(await reported(first)).toEqual(["user.name"])
      expect(await reported(second)).toEqual(["counter", "user.name"])

      relay.stateValuesUnsubscribe("counter")
      expect(await reported(first)).toEqual(["user.name"])
      expect(await reported(second)).toEqual(["user.name"])
    })
  })

  // The desktop app wraps `send` to track what each app is subscribed to.
  test("subscribe and unsubscribe go through `send`", async () => {
    const { relay, changedPaths } = await setUp()
    await changedPaths()
    const send = jest.spyOn(relay, "send")

    relay.stateValuesSubscribe("user.*")
    relay.stateValuesUnsubscribe("user.*")

    expect(send.mock.calls.filter(([type]) => type === "state.values.subscribe")).toEqual([
      ["state.values.subscribe", { paths: ["user.*"] }, expect.any(String)],
      ["state.values.subscribe", { paths: [] }, expect.any(String)],
    ])
  })

  test("a `*` sent by the desktop app can be unsubscribed", async () => {
    const { relay, changedPaths } = await setUp()
    subscribe(relay, ["*"])
    expect(await changedPaths()).not.toEqual([])

    relay.stateValuesUnsubscribe("*")

    expect(await changedPaths()).toEqual([])
  })

  test.each(["user.*", "*"])("unsubscribing from %s stops the changes", async (path) => {
    const { relay, changedPaths } = await setUp()
    relay.stateValuesSubscribe(path)
    expect(await changedPaths()).not.toEqual([])

    relay.stateValuesUnsubscribe(path)

    expect(await changedPaths()).toEqual([])
  })
})

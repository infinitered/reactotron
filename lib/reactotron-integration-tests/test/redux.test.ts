import { reactotronRedux } from "reactotron-redux"
import { createStore } from "redux"
import { cleanUp, connect, createApp, startRelay, until } from "./harness"

afterEach(cleanUp)

async function setUp() {
  const { relay, received, port } = await startRelay()

  async function connectStore(clientId: string, count: number) {
    const app = createApp(port, { getClientId: async () => clientId })
    app.use(reactotronRedux())
    const initial = { counter: { count } }
    const store = createStore(
      (state: typeof initial = initial, action) =>
        action.type === "increment" ? { counter: { count: state.counter.count + 1 } } : state,
      app.createEnhancer()
    )
    await connect(app, relay)
    return store
  }

  const first = await connectStore("first", 1)
  const second = await connectStore("second", 10)

  async function snapshot(clientId: string) {
    const responses = () => received("state.backup.response").filter((c) => c.clientId === clientId)
    const before = responses().length
    relay.send("state.backup.request", {}, clientId)
    await until(() => responses().length > before)
    return responses()[before].payload.state
  }

  return { relay, received, first, second, snapshot }
}

test("remote dispatch and snapshot restore affect only the selected Redux store", async () => {
  const { relay, received, first, second, snapshot } = await setUp()
  const untouched = jest.fn()
  second.subscribe(untouched)
  const saved = await snapshot("first")
  expect(saved).toEqual({ counter: { count: 1 } })

  const action = { type: "increment" }
  relay.send("state.action.dispatch", { action }, "first")
  expect(await snapshot("first")).toEqual({ counter: { count: 2 } })
  expect(received("state.action.complete")).toMatchObject([
    { clientId: "first", payload: { action } },
  ])

  relay.send("state.restore.request", { state: saved }, "first")
  expect(await snapshot("first")).toEqual(saved)
  expect(first.getState()).toEqual(saved)
  expect(await snapshot("second")).toEqual({ counter: { count: 10 } })
  expect(received("state.backup.response").map((command) => command.clientId)).toEqual([
    "first",
    "first",
    "first",
    "second",
  ])
  expect(untouched).not.toHaveBeenCalled()
})

test("unsubscribing one client keeps the same nested path live on the other", async () => {
  const { relay, received, snapshot } = await setUp()
  const path = "counter.count"
  const changes = (id: string) =>
    received("state.values.change")
      .filter((command) => command.clientId === id)
      .flatMap((command) => command.payload.changes)

  for (const id of ["first", "second"]) {
    relay.send("state.values.subscribe", { paths: [path] }, id)
  }
  await until(() => changes("first").length > 0 && changes("second").length > 0)
  expect(changes("first")).toMatchObject([{ path, value: 1 }])
  expect(changes("second")).toMatchObject([{ path, value: 10 }])

  async function incrementBoth() {
    for (const id of ["first", "second"]) {
      relay.send("state.action.dispatch", { action: { type: "increment" } }, id)
    }
    return Promise.all([snapshot("first"), snapshot("second")])
  }

  await incrementBoth()
  const firstUpdates = [
    { path, value: 1 },
    { path, value: 2 },
  ]
  const secondUpdates = [
    { path, value: 10 },
    { path, value: 11 },
  ]
  expect(changes("first")).toMatchObject(firstUpdates)
  expect(changes("second")).toMatchObject(secondUpdates)

  relay.send("state.values.subscribe", { paths: [] }, "first")
  expect(await incrementBoth()).toEqual([{ counter: { count: 3 } }, { counter: { count: 12 } }])
  expect(changes("first")).toMatchObject(firstUpdates)
  expect(changes("second")).toMatchObject([...secondUpdates, { path, value: 12 }])
})

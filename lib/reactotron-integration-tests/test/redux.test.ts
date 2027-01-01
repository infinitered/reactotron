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
  const onSecondStoreDispatch = jest.fn()
  second.subscribe(onSecondStoreDispatch)
  first.dispatch({ type: "increment" })
  const saved = await snapshot("first")
  expect(saved).toEqual({ counter: { count: 2 } })

  const action = { type: "increment", source: "remote" }
  relay.send("state.action.dispatch", { action }, "first")
  expect(await snapshot("first")).toEqual({ counter: { count: 3 } })
  expect(first.getState()).toEqual({ counter: { count: 3 } })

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
  const increments = received("state.action.complete").filter(
    (command) => command.payload.action.type === "increment"
  )
  expect(increments).toMatchObject([
    { clientId: "first", payload: { action: { type: "increment" } } },
    { clientId: "first", payload: { action } },
  ])
  expect(onSecondStoreDispatch).not.toHaveBeenCalled()
})

test("unsubscribing one client keeps the same nested path live on the other", async () => {
  const { relay, received, snapshot } = await setUp()
  const path = "counter.count"
  const clients = ["first", "second"]
  const updates = (id: string) =>
    received("state.values.change").filter((command) => command.clientId === id)
  const update = (value: number) => ({ payload: { changes: [{ path, value }] } })

  relay.send("state.values.subscribe", { paths: [path] }, "first")
  await Promise.all(clients.map(snapshot))
  expect(updates("first")).toMatchObject([update(1)])
  expect(updates("second")).toEqual([])

  relay.send("state.values.subscribe", { paths: [path] }, "second")
  await snapshot("second")
  expect(updates("second")).toMatchObject([update(10)])

  async function incrementBothAndSnapshot() {
    for (const id of clients) {
      relay.send("state.action.dispatch", { action: { type: "increment" } }, id)
    }
    return Promise.all(clients.map(snapshot))
  }

  await incrementBothAndSnapshot()
  expect(updates("first")).toMatchObject([update(1), update(2)])
  expect(updates("second")).toMatchObject([update(10), update(11)])

  const before = received("state.values.change").length
  relay.send("state.values.subscribe", { paths: [] }, "first")
  expect(await incrementBothAndSnapshot()).toEqual([
    { counter: { count: 3 } },
    { counter: { count: 12 } },
  ])
  expect(received("state.values.change").slice(before)).toMatchObject([
    { clientId: "second", ...update(12) },
  ])
})

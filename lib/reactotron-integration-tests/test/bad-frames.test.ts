/** One bad message must not break a connection or the server. */
import { cleanUp, createSocket, startRelay, until } from "./harness"

afterEach(cleanUp)

const intro = JSON.stringify({ type: "client.intro", payload: { name: "App", clientId: "app" } })
const log = JSON.stringify({ type: "log", payload: { message: "still here" } })

test.each([
  ["invalid JSON", "{not json"],
  ["JSON that isn't a command", "null"],
  ["a second intro on the same socket", intro],
  ["an intro without a payload", JSON.stringify({ type: "client.intro" })],
])("%s", async (_name, frame) => {
  jest.spyOn(console, "log").mockImplementation(() => {})
  const { relay, port, received } = await startRelay()
  const socket = createSocket(`ws://localhost:${port}`)
  await new Promise((resolve) => socket.once("open", resolve))
  socket.send(intro)
  await until(() => relay.connections.length === 1)

  socket.send(frame)
  socket.send(log)

  await until(() => received("log").length === 1)
  socket.close()
  await until(() => relay.connections.length === 0)
})

// The desktop app's Subscriptions page reads `payload.changes` while rendering.
test.each([
  ["no payload", undefined],
  ["no list of changes", { changes: "counter" }],
  ["a change that isn't an object", { changes: [null] }],
])("state changes with %s aren't passed on", async (_name, payload) => {
  const { relay, port, received } = await startRelay()
  const socket = createSocket(`ws://localhost:${port}`)
  await new Promise((resolve) => socket.once("open", resolve))
  socket.send(intro)
  await until(() => relay.connections.length === 1)

  socket.send(JSON.stringify({ type: "state.values.change", payload }))
  socket.send(log)

  await until(() => received("log").length === 1)
  expect(received("state.values.change")).toEqual([])
})

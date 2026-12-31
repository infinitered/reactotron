import { getPort } from "get-port-please"
import { createServer } from "../src/reactotron-core-server"
import WebSocket from "ws"

const mock = { type: "client.intro", payload: {} }
let port: number
let server: ReturnType<typeof createServer>

beforeEach(async () => {
  port = await getPort({ random: true })
  server = createServer({ port })
})

afterEach(() => {
  server.stop()
})

test("keeps track of connections", (done) => {
  // when we get a command
  server.on("command", () => {
    expect(server.connections.length).toBe(1)
    server.send("hi", {})
    server.stop()
  })

  server.start()
  expect(server.connections.length).toBe(0)

  // setup the client
  const client = new WebSocket(`ws://localhost:${port}`)
  client.on("open", () => client.send(JSON.stringify(mock)))
  client.on("close", () => done())
  client.on("message", () => client.close())
})

test("replaces the connection but keeps the old socket open when a clientId connects again", async () => {
  const connect = async () => {
    const socket = new WebSocket(`ws://localhost:${port}`)
    await new Promise((resolve) => socket.on("open", resolve))
    const established = new Promise<{ id: number }>((resolve) =>
      server.on("connectionEstablished", resolve as any)
    )
    socket.send(
      JSON.stringify({
        type: "client.intro",
        payload: { clientId: "same-client", replaysCustomCommands: true },
      })
    )
    return { socket, id: (await established).id }
  }

  const onDisconnect = jest.fn()
  server.on("disconnect", onDisconnect)
  server.start()

  const first = await connect()
  const registered = new Promise((resolve) => server.on("command", resolve as any))
  first.socket.send(
    JSON.stringify({ type: "customCommand.register", payload: { id: first.id, command: "old" } })
  )
  await registered
  expect(server.customCommands.get("same-client")).toHaveLength(1)
  const second = await connect()
  try {
    expect(server.customCommands.has("same-client")).toBe(false)
    // A deferred close of the old socket used to throw here, 500ms after the second intro
    await new Promise((resolve) => setTimeout(resolve, 700))
    expect(first.socket.readyState).toBe(WebSocket.OPEN)
    expect(second.socket.readyState).toBe(WebSocket.OPEN)
    expect(server.wss.clients.size).toBe(2)
    expect(server.connections.map(({ id }) => id)).toEqual([second.id])
    expect(server.partialConnections).toEqual([])

    // Both sockets still reach the server, and the server still reaches both sockets
    for (const { socket, id } of [first, second]) {
      const received = new Promise((resolve) => server.on("command", resolve as any))
      socket.send(
        JSON.stringify({ type: "customCommand.register", payload: { id, command: "go" } })
      )
      expect(await received).toMatchObject({ clientId: "same-client", connectionId: id })
    }
    expect(server.customCommands.get("same-client")).toHaveLength(2)

    const messages = [first, second].map(
      ({ socket }) =>
        new Promise((resolve) =>
          socket.on("message", (data) => resolve(JSON.parse(data.toString())))
        )
    )
    server.sendCustomMessage("go", "same-client")
    expect(await Promise.all(messages)).toEqual([
      { type: "custom", payload: "go" },
      { type: "custom", payload: "go" },
    ])

    expect(onDisconnect).not.toHaveBeenCalled()
  } finally {
    first.socket.terminate()
    second.socket.terminate()
  }
})

test("keeps custom commands when a client that doesn't replay them connects again", async () => {
  const connect = async () => {
    const socket = new WebSocket(`ws://localhost:${port}`)
    await new Promise((resolve) => socket.on("open", resolve))
    const established = new Promise<{ id: number }>((resolve) =>
      server.on("connectionEstablished", resolve as any)
    )
    socket.send(JSON.stringify({ type: "client.intro", payload: { clientId: "same-client" } }))
    return { socket, id: (await established).id }
  }

  server.start()

  const first = await connect()
  const registered = new Promise((resolve) => server.on("command", resolve as any))
  first.socket.send(
    JSON.stringify({ type: "customCommand.register", payload: { id: 1, command: "reload" } })
  )
  await registered
  const second = await connect()
  try {
    expect(first.socket.readyState).toBe(WebSocket.OPEN)
    expect(server.connections.map(({ id }) => id)).toEqual([second.id])
    expect(server.customCommands.get("same-client")).toMatchObject([
      { id: 1, command: "reload", connectionId: first.id },
    ])
  } finally {
    first.socket.terminate()
    second.socket.terminate()
  }
})

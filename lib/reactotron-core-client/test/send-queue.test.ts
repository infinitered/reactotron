import { createClient } from "../src/reactotron-core-client"

const MB = 1000 * 1000

/** A socket that we open and close by hand. */
class FakeSocket {
  onopen!: () => void
  onclose!: () => void
  sent: string[] = []

  send(data: string) {
    this.sent.push(data)
  }

  get messages() {
    return this.sent.map((data) => JSON.parse(data))
  }

  async open() {
    this.onopen()
    // the client asks for its id before it says hello
    await new Promise((resolve) => setImmediate(resolve))
  }
}

afterEach(() => {
  jest.restoreAllMocks()
})

const setup = () => {
  const sockets: FakeSocket[] = []
  const client = createClient({
    createSocket: () => {
      sockets.push(new FakeSocket())
      return sockets[sockets.length - 1] as any
    },
  }) as any
  client.connect()
  return { client, sockets }
}

const log = (client: any, id: number, size: number) =>
  client.send("log", { level: "debug", message: { id, text: "x".repeat(size) } })

const loggedIds = (socket: FakeSocket) =>
  socket.messages
    .filter((m) => m.type === "log" && m.payload.message.id)
    .map((m) => m.payload.message.id)

const warnings = (socket: FakeSocket) =>
  socket.messages.filter((m) => m.type === "log" && m.payload.level === "warn")

test("sends what was queued in order, after the intro", async () => {
  const { client, sockets } = setup()
  log(client, 1, 10)
  log(client, 2, 10)
  await sockets[0].open()
  log(client, 3, 10)

  expect(sockets[0].messages[0].type).toBe("client.intro")
  expect(sockets[0].messages[0].payload.replaysCustomCommands).toBe(true)
  expect(loggedIds(sockets[0])).toEqual([1, 2, 3])
  expect(warnings(sockets[0])).toEqual([])
  expect(client.sendQueue).toEqual([])
  expect(client.sendQueueSize).toBe(0)
})

test("the queue stops growing and drops the oldest messages", async () => {
  const { client, sockets } = setup()
  for (let id = 1; id <= 50; id++) {
    log(client, id, MB)
    const size = client.sendQueue.reduce((sum, data) => sum + data.length, 0)
    expect(size).toBeLessThanOrEqual(5 * MB)
    expect(client.sendQueueSize).toBe(size)
  }
  await sockets[0].open()

  const ids = loggedIds(sockets[0])
  expect(ids.length).toBeGreaterThanOrEqual(4)
  expect(ids).toEqual(Array.from({ length: ids.length }, (_, i) => 51 - ids.length + i))

  // it says so once, before the messages that are left
  expect(warnings(sockets[0])).toHaveLength(1)
  expect(sockets[0].messages[1].payload.message).toContain(`Dropped ${50 - ids.length} messages`)
})

test("limits the queue again after a disconnect", async () => {
  const { client, sockets } = setup()
  for (let id = 1; id <= 20; id++) log(client, id, MB)
  await sockets[0].open()
  sockets[0].onclose()

  log(client, 21, 10)
  client.connect()
  await sockets[1].open()
  expect(loggedIds(sockets[1])).toEqual([21])
  expect(warnings(sockets[1])).toEqual([])

  sockets[1].onclose()
  for (let id = 1; id <= 20; id++) log(client, id, MB)
  expect(client.sendQueueSize).toBeLessThanOrEqual(5 * MB)
})

test("keeps custom commands", async () => {
  const { client, sockets } = setup()
  client.onCustomCommand({ command: "first", handler: () => {} })
  const unregister = client.onCustomCommand({ command: "second", handler: () => {} })
  unregister()
  expect(client.sendQueue).toEqual([])
  for (let id = 1; id <= 20; id++) log(client, id, MB)
  await sockets[0].open()

  const commands = sockets[0].messages.filter((m) => m.type.startsWith("customCommand."))
  expect(commands.map((m) => [m.type, m.payload.command])).toEqual([
    ["customCommand.register", "first"],
  ])
  sockets[0].onclose()
  client.connect()
  await sockets[1].open()
  expect(sockets[1].messages.map((m) => m.type)).toEqual(["client.intro", "customCommand.register"])
})

test("drops an oversized message without evicting earlier logs", async () => {
  const { client, sockets } = setup()
  log(client, 1, 10)
  log(client, 2, 6 * MB)
  expect(client.sendQueueSize).toBeLessThanOrEqual(5 * MB)
  await sockets[0].open()

  expect(loggedIds(sockets[0])).toEqual([1])
  expect(warnings(sockets[0])[0].payload.message).toContain("Dropped 1 message.")
})

test("retries the warning if the socket fails after the intro", async () => {
  const { client, sockets } = setup()
  jest.spyOn(console, "log").mockImplementation(() => {})
  log(client, 1, 6 * MB)
  log(client, 2, 10)
  sockets[0].send = (data) => {
    if (JSON.parse(data).type !== "client.intro") throw new Error("Socket closed")
  }
  await sockets[0].open()
  client.connect()
  await sockets[1].open()
  expect(warnings(sockets[1])).toHaveLength(1)
  expect(loggedIds(sockets[1])).toEqual([2])
})

test("retries only the unsent messages after a partial flush", async () => {
  const { client, sockets } = setup()
  jest.spyOn(console, "log").mockImplementation(() => {})
  for (let id = 1; id <= 3; id++) log(client, id, 10)
  const socket = sockets[0]
  socket.send = (data) => {
    if (socket.sent.length === 2) throw new Error("Socket closed")
    socket.sent.push(data)
  }
  await socket.open()
  expect(loggedIds(socket)).toEqual([1])
  expect(client.sendQueueSize).toBe(client.sendQueue.join("").length)
  log(client, 4, 10)
  client.connect()
  await sockets[1].open()
  expect(loggedIds(sockets[1])).toEqual([2, 3, 4])
  expect(client.sendQueueSize).toBe(0)
})

test("keeps the queue if the socket was replaced before the intro", async () => {
  const { client, sockets } = setup()
  jest.spyOn(console, "log").mockImplementation(() => {})
  for (let id = 1; id <= 12; id++) log(client, id, MB)
  const queuedIds = client.sendQueue.map((data: string) => JSON.parse(data).payload.message.id)

  // the client connects again while the first socket is opening, so it talks to one that isn't open
  const opening = sockets[0].open()
  client.connect()
  sockets[1].send = () => {
    throw new Error("INVALID_STATE_ERR")
  }
  await opening
  expect(sockets[0].sent).toEqual([])

  delete (sockets[1] as any).send
  await sockets[1].open()
  const [intro, ...rest] = sockets[1].messages.map((m) => m.payload)
  expect(intro.name).toBe("reactotron-core-client")
  expect(rest[0].level).toBe("warn")
  expect(loggedIds(sockets[1])).toEqual(queuedIds)
  expect(loggedIds(sockets[1]).pop()).toBe(12)
})

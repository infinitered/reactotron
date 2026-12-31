import { once } from "events"
import { getPort } from "get-port-please"
import { MMKV } from "react-native-mmkv"
import { createClient } from "reactotron-core-client"
import { createServer } from "reactotron-core-server"
import WebSocket from "ws"
import mmkvPlugin from "../src"

jest.mock("react-native", () => ({}), { virtual: true })

it("delivers each MMKV change once across a Reactotron reconnect", async () => {
  const storage = new MMKV()
  const port = await getPort({ random: true })
  const server = createServer({ port })
  const values: unknown[] = []
  server.on("command", ({ type, payload }) => {
    if (type === "display" && payload.name === "MMKV") values.push(payload.value)
  })
  let socket: WebSocket
  const client = createClient({
    port,
    createSocket: (url: string) => {
      socket = new WebSocket(url)
      return socket
    },
    getClientId: async () => "mmkv-test",
  }).use(mmkvPlugin({ storage, ignore: ["ignored"] }))

  function serverEvent(event: "connectionEstablished" | "disconnect") {
    return new Promise<void>((resolve) => {
      function done() {
        server.off(event, done)
        resolve()
      }
      server.on(event, done)
    })
  }

  async function disconnect() {
    const closed = Promise.all([once(socket, "close"), serverEvent("disconnect")])
    client.close()
    await closed
  }

  server.start()
  try {
    client.connect()
    await serverEvent("connectionEstablished")
    storage.set("count", 0)
    await disconnect()
    storage.set("offline", true)
    client.connect()
    await serverEvent("connectionEstablished")
    storage.set("enabled", false)
    storage.set("ignored", "hidden")
    storage.set("blob", new Uint8Array(3))
    storage.delete("count")
    await disconnect()

    expect(values).toStrictEqual([
      { key: "count", value: 0 },
      { key: "enabled", value: false },
      { key: "blob", value: "<Uint8Array (3 bytes)>" },
      { key: "count", deleted: true },
    ])
  } finally {
    client.close()
    server.stop()
  }
})

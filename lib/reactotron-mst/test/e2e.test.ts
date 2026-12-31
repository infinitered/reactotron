import { on, once } from "node:events"
import { createClient } from "reactotron-core-client"
import { WebSocketServer } from "ws"
import { mst } from "../src"
import { createTestCompany } from "./fixtures"

it("reports nested actions over WebSocket after malformed dispatches and a failed restore", async () => {
  const host = "127.0.0.1"
  const server = new WebSocketServer({ host, port: 0 })
  await once(server, "listening")
  const { port } = server.address() as import("node:net").AddressInfo
  let socket!: WebSocket
  const client = createClient({
    host,
    port,
    createSocket: (url: string) => (socket = new WebSocket(url)),
  }).use(mst())

  try {
    const company = createTestCompany()
    client.trackMstNode(company)
    const connected = once(server, "connection")
    client.connect()

    // Capture errors at the app boundary so the failed restore can propagate.
    const errors: unknown[] = []
    const handle = socket.onmessage!
    socket.onmessage = (event) => {
      try {
        handle.call(socket, event)
      } catch (error) {
        errors.push(error)
      }
    }

    const [peer] = await connected
    const messages = on(peer, "message", { signal: AbortSignal.timeout(3000) })
    const send = (type: string, payload: unknown) => peer.send(JSON.stringify({ type, payload }))
    const setAge = (age: number) => ({ name: "setAge", path: "/owner", args: [age] })
    for (const action of [null, [null], [setAge(99), null]]) {
      send("state.action.dispatch", { action })
    }
    send("state.restore.request", { state: { owner: { age: "invalid" } } })
    const actions = [setAge(42), setAge(900)]
    send("state.action.dispatch", { action: actions })
    send("state.backup.request", {})

    const reported = []
    for await (const [data] of messages) {
      const { type, payload } = JSON.parse(data.toString())
      if (type === "state.action.complete") reported.push(payload.action)
      if (type === "state.backup.response") {
        expect(payload.state.owner.age).toBe(900)
        break
      }
    }
    expect(errors).toHaveLength(1)
    expect(String(errors[0])).toContain("/owner/age")
    expect(reported).toEqual(actions)
  } finally {
    client.close()
    server.close()
  }
})

/**
 * The real client library talking to the real server over a real socket, so nothing here
 * hand-writes the wire protocol.
 */
import { getPort } from "get-port-please"
import { createClient } from "reactotron-core-client"
import { createServer } from "reactotron-core-server"
import WebSocket from "ws"

export type Relay = ReturnType<typeof createServer>

const relays: Relay[] = []
const apps: any[] = []
const sockets: WebSocket[] = []

export async function until(condition: () => boolean) {
  const deadline = Date.now() + 3000
  while (!condition()) {
    if (Date.now() > deadline) throw new Error("Timed out")
    await new Promise((resolve) => setTimeout(resolve, 10))
  }
}

export async function startRelay(port?: number) {
  const relay = createServer({ port: port ?? (await getPort({ random: true })) })
  const commands: any[] = []
  relay.on("command", ((command: any) => commands.push(command)) as any)
  relay.start()
  relays.push(relay)

  const received = (type: string, clientId?: string) =>
    commands.filter(
      (command) =>
        command.type === type && (clientId === undefined || command.clientId === clientId)
    )
  return { relay, commands, received, port: relay.options.port }
}

export function createSocket(url: string) {
  // Closing a socket that never connected emits an error, which would crash Jest.
  const socket = new WebSocket(url).on("error", () => {})
  sockets.push(socket)
  return socket
}

export function createApp(port: number, options: Record<string, unknown> = {}) {
  const app: any = createClient({
    name: "IntegrationApp",
    port,
    createSocket: createSocket as any,
    getClientId: async () => "integration-app",
    ...options,
  })
  apps.push(app)
  return app
}

export async function connect(app: any, relay: Relay) {
  const before = relay.connections.length
  app.connect()
  await until(() => relay.connections.length > before)
}

export function cleanUp() {
  apps.splice(0).forEach((app) => app.close())
  // `connect()` can be called twice, which leaves a socket that `close()` doesn't know about.
  sockets.splice(0).forEach((socket) => socket.terminate())
  relays.splice(0).forEach((relay) => relay.started && relay.stop())
}

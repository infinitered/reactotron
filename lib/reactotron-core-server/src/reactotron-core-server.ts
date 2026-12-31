import { find, propEq, without, reject, equals, mergeRight, includes } from "ramda"
import {
  createServer as createHttpsServer,
  type Server as HttpsServer,
  type ServerOptions as HttpsServerOptions,
} from "https"
import type {
  ServerEventMap,
  ServerOptions,
  PartialConnection,
  CommandEvent,
  WebSocketEvent,
  PfxServerOptions,
  WssServerOptions,
  ServerEventKey,
  Command,
  CustomCommandRegisterPayload,
} from "reactotron-core-contract"
import WebSocket, { WebSocketServer, type RawData } from "ws"
import mitt from "mitt"
import validate from "./validation"
import { repair } from "./repair-serialization"
import { readFileSync } from "fs"

type ClientSocket = WebSocket & Pick<Command, "clientId">

/**
 * The default server options.
 */
const DEFAULTS: ServerOptions = {
  port: 9090,
}

function createGuid() {
  function s4() {
    return Math.floor((1 + Math.random()) * 0x10000)
      .toString(16)
      .substring(1)
  }
  return s4() + s4() + "-" + s4() + "-" + s4() + "-" + s4() + "-" + s4() + s4() + s4()
}

function isPfxServerOptions(wssOptions: WssServerOptions): wssOptions is PfxServerOptions {
  return !!(wssOptions as PfxServerOptions).pathToPfx
}

function buildHttpsServerOptions(wssOptions: WssServerOptions): HttpsServerOptions {
  if (!wssOptions) {
    return undefined
  }
  if (isPfxServerOptions(wssOptions)) {
    return {
      pfx: readFileSync(wssOptions.pathToPfx),
      passphrase: wssOptions.passphrase,
    }
  }
  if (!wssOptions.pathToCert) {
    return undefined
  }
  return {
    cert: readFileSync(wssOptions.pathToCert),
    key: wssOptions.pathToKey ? readFileSync(wssOptions.pathToKey) : undefined,
    passphrase: wssOptions.passphrase,
  }
}

/**
 * The Reactotron server.
 */
export default class Server {
  /**
   * An event emitter which fires events from connected clients.
   */
  emitter = mitt<ServerEventMap>()

  /**
   * Additional server configuration.
   */
  options: ServerOptions = mergeRight({}, DEFAULTS)

  /**
   * A unique id which is assigned to each inbound message.
   */
  messageId = 0

  /**
   * A unique id which is assigned to each inbound connection.
   */
  connectionId = 0

  /**
   * The subscribed state paths for all apps. Apps we haven't seen get this.
   */
  subscriptions: string[] = []

  /**
   * The subscribed state paths per clientId, which each app gets back when it reconnects.
   */
  clientSubscriptions = new Map<string, string[]>()

  /**
   * Registered custom commands per clientId.
   */
  customCommands = new Map<string, (CustomCommandRegisterPayload & { connectionId: number })[]>()

  /**
   * Clients who are in the process of connecting but haven't yet handshaked.
   */
  partialConnections: PartialConnection[] = []

  /**
   * The web socket.
   */
  wss: WebSocketServer

  /**
   * The HTTPS server behind the web socket. Only set when TLS is configured.
   */
  httpsServer?: HttpsServer

  /**
   * Holds the currently connected clients.
   */
  connections = []

  /**
   * Have we started the server?
   */
  started = false

  /**
   * Keep alive interval to be running while the server is up.
   */
  keepAlive: ReturnType<typeof setInterval>

  /**
   * Set the configuration options.
   */
  configure(options: ServerOptions = DEFAULTS) {
    // options get merged & validated before getting set
    const newOptions = mergeRight(this.options, options)
    validate(newOptions)
    this.options = newOptions
    return this
  }

  /**
   * Listens to an event.
   */
  on(event: ServerEventKey, handler: CommandEvent | WebSocketEvent) {
    this.emitter.on(event, handler)
  }

  /**
   * Turns off an event listener
   */
  off(type: ServerEventKey, handler: CommandEvent | WebSocketEvent) {
    this.emitter.off(type, handler)
  }

  /**
   * Starts the server
   */
  start = () => {
    const { port } = this.options
    const httpsServerOptions = buildHttpsServerOptions(this.options.wss)

    if (!httpsServerOptions) {
      this.wss = new WebSocketServer({ port })
    } else {
      this.httpsServer = createHttpsServer(httpsServerOptions)
      this.wss = new WebSocketServer({ server: this.httpsServer })
      this.httpsServer.listen(port)
    }

    this.wss.on("error", (error) => {
      if (error.message.includes("EADDRINUSE")) {
        this.emitter.emit("portUnavailable", port)
      } else {
        console.error(error)
      }
    })

    if (this.keepAlive) {
      clearInterval(this.keepAlive)
    }

    // In the future we should bake this in more and use it to clean up dropped connections
    this.keepAlive = setInterval(() => {
      this.wss.clients.forEach((ws) => {
        ws.ping(() => {
          // noop
        })
      })
    }, 30000)

    // register events
    this.wss.on("connection", (socket: ClientSocket, request) => {
      const thisConnectionId = this.connectionId++

      // a wild client appears
      const partialConnection: PartialConnection = {
        id: thisConnectionId,
        address: request.socket.remoteAddress,
        socket,
      }

      // tuck them away in a "almost connected status"
      this.partialConnections.push(partialConnection)

      // trigger onConnect
      this.emitter.emit("connect", partialConnection)

      socket.on("error", (error) => console.log("ERR", error))

      // when this client disconnects
      socket.on("close", () => {
        // remove them from the list partial list
        this.partialConnections = this.partialConnections.filter((c) => c.id !== thisConnectionId)

        // remove them from the main connections list
        const severingConnection = find(propEq("id", thisConnectionId), this.connections)
        if (severingConnection) {
          this.connections = reject(propEq("id", severingConnection.id), this.connections)
          this.customCommands.delete(severingConnection.clientId)
          this.emitter.emit("disconnect", severingConnection)
        }
      })

      const extractOrCreateDate = (dateString?: string) => {
        if (!dateString) return new Date()
        try {
          return new Date(Date.parse(dateString))
        } catch {
          return new Date()
        }
      }

      // when we receive a command from the client
      socket.on("message", (incoming: RawData) => {
        // A bad frame must not stop the messages after it, or take down the host process.
        try {
          const message = JSON.parse(incoming.toString())
          repair(message)
          const { type, important, payload, deltaTime = 0, diff } = message

          // the desktop app renders these, so one without a list of changes would crash it
          if (type === "state.values.change") {
            const changes = payload?.changes
            if (!Array.isArray(changes) || !changes.every((c) => c && typeof c === "object")) return
          }

          this.messageId++

          const fullCommand: Command = {
            type,
            important,
            payload,
            diff,
            connectionId: thisConnectionId,
            messageId: this.messageId,
            date: extractOrCreateDate(message.date),
            deltaTime,
            clientId: socket.clientId,
          }

          // for client intros
          if (type === "client.intro") {
            // add their address in
            fullCommand.payload.address = partialConnection.address

            // remove them from the partial connections list
            this.partialConnections = this.partialConnections.filter(
              (c) => c.id !== thisConnectionId
            )

            let connectionClientId = message.payload.clientId

            if (!connectionClientId) {
              connectionClientId = createGuid()

              socket.send(
                JSON.stringify({
                  type: "setClientId",
                  payload: connectionClientId,
                })
              )
            } else {
              // Check if we already have this connection
              const currentWssConnections = Array.from(this.wss.clients)
              const currentClientConnections = currentWssConnections.filter(
                (c: ClientSocket) => c.clientId === connectionClientId
              )

              // Leave the old socket open. Closing it silences a client that called `connect()` twice,
              // and loops forever in apps that reconnect from `onDisconnect`.
              for (let i = 0; i < currentClientConnections.length; i++) {
                const severingConnection = find(
                  propEq("clientId", connectionClientId),
                  this.connections
                )
                if (severingConnection) {
                  if (payload.replaysCustomCommands === true) {
                    this.customCommands.delete(connectionClientId)
                  }
                  this.connections = reject(
                    propEq("clientId", severingConnection.clientId),
                    this.connections
                  )
                }
              }
            }

            socket.clientId = connectionClientId
            fullCommand.clientId = connectionClientId

            // bestow the payload onto the connection
            const connection = mergeRight(payload, {
              id: thisConnectionId,
              address: partialConnection.address,
              clientId: fullCommand.clientId,
              diff,
            })

            // then trigger the connection
            this.connections.push(connection)
            this.emitter.emit("connectionEstablished", connection)

            // send this app its subscriptions, now that we know which one it is
            const paths = this.clientSubscriptions.get(connectionClientId) ?? this.subscriptions
            this.clientSubscriptions.set(connectionClientId, paths)
            this.send("state.values.subscribe", { paths }, connectionClientId)
          }

          // track custom command registrations
          if (type === "customCommand.register" && fullCommand.clientId) {
            const list = this.customCommands.get(fullCommand.clientId) ?? []
            list.push({
              id: payload.id,
              connectionId: thisConnectionId,
              command: payload.command,
              title: payload.title,
              description: payload.description,
              args: payload.args,
            })
            this.customCommands.set(fullCommand.clientId, list)
          }
          if (type === "customCommand.unregister" && fullCommand.clientId) {
            const list = this.customCommands.get(fullCommand.clientId) ?? []
            this.customCommands.set(
              fullCommand.clientId,
              list.filter((c) => c.id !== payload.id)
            )
          }

          // assign a name to the backups since the client doesn't pass one.  without it, we have to
          // call extendObservable instead of a standard assignment, which is very confusing.
          if (type === "state.backup.response") {
            fullCommand.payload.name = null
          }

          this.emitter.emit("command", fullCommand)
        } catch (error) {
          console.log("ERR", error)
        }
      })
    })

    // trigger the start message
    this.emitter.emit("start")

    this.started = true

    return this
  }

  /**
   * Stops the server
   */
  stop() {
    // ws stops listening on `close()`, but leaves the sockets it already accepted open
    this.wss.clients.forEach((client) => client.terminate())

    if (this.keepAlive) {
      clearInterval(this.keepAlive)
    }

    this.wss.close()
    // ws only closes HTTP servers that it created itself
    this.httpsServer?.close()

    // trigger the stop message
    this.emitter.emit("stop")
    this.started = false

    return this
  }

  /**
   * Sends a command to the client
   */
  send = (type, payload, clientId?) => {
    // Remember what was asked for, so apps get the same list when they reconnect. What they report
    // back can't be used: wildcards come back expanded, and an empty list isn't reported at all.
    if (type === "state.values.subscribe" && Array.isArray(payload?.paths)) {
      this.rememberSubscriptions(payload.paths, clientId)
    }

    this.wss.clients.forEach((client: ClientSocket) => {
      if (client.readyState === WebSocket.OPEN && (!clientId || client.clientId === clientId)) {
        client.send(JSON.stringify({ type, payload }))
      }
    })
  }

  private rememberSubscriptions(requested: string[], clientId?: string) {
    // the complete state is stored as an empty path
    const paths = requested.map((path) => (path === "*" ? "" : path))

    if (clientId) {
      this.clientSubscriptions.set(clientId, paths)

      // With only one app around, its list is the list for all apps. That keeps it across reloads
      // for apps that don't save their client ID.
      const hasOtherApps = Array.from(this.wss.clients).some(
        (client: ClientSocket) =>
          client.readyState === WebSocket.OPEN && client.clientId && client.clientId !== clientId
      )
      if (!hasOtherApps) this.subscriptions = paths
    } else {
      this.subscriptions = paths
      Array.from(this.clientSubscriptions.keys()).forEach((id) =>
        this.clientSubscriptions.set(id, paths)
      )
    }
  }

  /**
   * Changes the list for all apps and each app's own list, then sends each app its list.
   */
  private changeSubscriptions(change: (paths: string[]) => string[]) {
    this.subscriptions = change(this.subscriptions)
    this.clientSubscriptions.forEach((paths, clientId) => {
      const next = change(paths)
      this.clientSubscriptions.set(clientId, next)
      this.wss.clients.forEach((client: ClientSocket) => {
        if (client.readyState === WebSocket.OPEN && client.clientId === clientId) {
          client.send(JSON.stringify({ type: "state.values.subscribe", payload: { paths: next } }))
        }
      })
    })
  }

  /**
   * Sends a list of subscribed paths to the client for state subscription.
   */
  stateValuesSendSubscriptions() {
    this.send("state.values.subscribe", { paths: this.subscriptions })
  }

  /**
   * Subscribe to a path in the client's state.
   */
  stateValuesSubscribe(path: string) {
    // monitor the complete state when * (star selector) is entered
    const stored = equals(path, "*") ? "" : path

    this.changeSubscriptions((paths) => (includes(stored, paths) ? paths : [...paths, stored]))
  }

  /**
   * Unsubscribe from this path.
   */
  stateValuesUnsubscribe(path: string) {
    // the complete state is stored as an empty path
    const stored = equals(path, "*") ? "" : path

    this.changeSubscriptions((paths) => without([stored], paths))
  }

  /**
   * Clears the subscriptions.
   */
  stateValuesClearSubscriptions() {
    this.subscriptions = []
    this.stateValuesSendSubscriptions()
  }

  /**
   * Sends a custom message to the client.
   *
   * @param {string} value The string to send
   */
  sendCustomMessage(value, clientId?) {
    this.send("custom", value, clientId)
  }
}

// convenience factory function
export const createServer = (options?: ServerOptions) => {
  const server = new Server()
  server.configure(options)
  return server
}

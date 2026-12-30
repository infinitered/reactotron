import { createServer as createHttpServer, type Server as HttpServer } from "http"
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js"
import { StreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/streamableHttp.js"
import type ReactotronServer from "reactotron-core-server"
import type { Command, McpRedactionConfig } from "reactotron-core-contract"

import { registerResources } from "./resources"
import { registerTools } from "./tools"
import {
  createRedactor,
  pruneSeenConnections,
  DEFAULT_SERVER_CONFIG,
  type McpRedactionServerConfig,
  type SeenConnection,
} from "./redaction"

export interface ReactotronMcpServer {
  start(port?: number): Promise<void>
  stop(): void
  readonly started: boolean
  readonly port: number | null
  /** Update the redaction configuration at runtime (e.g. from settings UI) */
  updateRedactionConfig(config: Partial<McpRedactionServerConfig>): void
  /** Current redaction server config */
  readonly redactionConfig: McpRedactionServerConfig
}

function stripSubscriptionCopyMetadata(command: Command): Command {
  if (command.type !== "state.values.change" || !Array.isArray(command.payload?.changes)) {
    return command
  }

  return {
    ...command,
    payload: {
      ...command.payload,
      changes: command.payload.changes.map((change: Record<string, unknown>) => {
        if (!change || typeof change !== "object") return change
        const { pathSegments: _p, iterablePaths: _i, isAddressable: _a, ...rest } = change
        return rest
      }),
    },
  }
}

export function createMcpServer(
  reactotronServer: ReactotronServer,
  redactionConfig?: Partial<McpRedactionServerConfig>
): ReactotronMcpServer {
  let serverRedactionConfig: McpRedactionServerConfig = {
    ...DEFAULT_SERVER_CONFIG,
    ...redactionConfig,
    defaults: { ...DEFAULT_SERVER_CONFIG.defaults, ...redactionConfig?.defaults },
  }
  let httpServer: HttpServer | null = null
  let started = false
  let listenPort: number | null = null

  // Command buffer — collects recent commands for resource reads
  const commandBuffer: Command[] = []
  const BUFFER_SIZE = 500
  let commandListener: ((command: Command) => void) | null = null

  const seenConnections = new Map<number, SeenConnection>()
  const prunedConfigs = new Map<string, McpRedactionConfig>()

  function rememberConnections() {
    for (const { id, clientId, mcpRedaction } of reactotronServer.connections as SeenConnection[]) {
      seenConnections.set(id, { id, clientId, mcpRedaction })
    }
  }

  function startBuffering() {
    rememberConnections()
    commandListener = (command: Command) => {
      rememberConnections()
      commandBuffer.push(stripSubscriptionCopyMetadata(command))
      if (commandBuffer.length > BUFFER_SIZE) {
        commandBuffer.shift()
        pruneSeenConnections(seenConnections, reactotronServer.connections, commandBuffer, prunedConfigs)
      }
    }
    reactotronServer.on("command", commandListener as any)
  }

  function stopBuffering() {
    if (commandListener) {
      reactotronServer.off("command", commandListener as any)
      commandListener = null
    }
    commandBuffer.length = 0
    seenConnections.clear()
    prunedConfigs.clear()
  }

  /** Create a fresh McpServer instance with all resources/tools registered */
  function createMcp(): McpServer {
    const mcp = new McpServer(
      { name: "reactotron", version: "0.1.0" },
      { capabilities: { resources: {}, tools: {} } }
    )
    const config = serverRedactionConfig
    const makeRedactor = () => {
      if (seenConnections.size > reactotronServer.connections.length) {
        pruneSeenConnections(seenConnections, reactotronServer.connections, commandBuffer, prunedConfigs)
      }
      return createRedactor(reactotronServer, config, seenConnections, prunedConfigs)
    }
    registerResources(mcp, reactotronServer, commandBuffer, makeRedactor)
    registerTools(mcp, reactotronServer, commandBuffer, makeRedactor)
    return mcp
  }

  return {
    get started() { return started },
    get port() { return listenPort },
    get redactionConfig() { return serverRedactionConfig },

    updateRedactionConfig(config: Partial<McpRedactionServerConfig>) {
      serverRedactionConfig = {
        ...serverRedactionConfig,
        ...config,
        defaults: config.defaults
          ? { ...serverRedactionConfig.defaults, ...config.defaults }
          : serverRedactionConfig.defaults,
      }
    },

    start(port = 4567) {
      if (started) return Promise.resolve()

      started = true
      listenPort = port

      startBuffering()

      httpServer = createHttpServer(async (req, res) => {
        if (req.method === "OPTIONS") {
          res.writeHead(204)
          res.end()
          return
        }

        const url = new URL(req.url ?? "/", `http://${req.headers.host}`)

        if (url.pathname === "/mcp" && req.method === "POST") {
          // Stateless: new server + transport per request
          const mcp = createMcp()
          const transport = new StreamableHTTPServerTransport({
            sessionIdGenerator: undefined,
          })

          try {
            await mcp.connect(transport)
            await transport.handleRequest(req, res)

            res.on("close", () => {
              transport.close()
              mcp.close()
            })
          } catch (err) {
            console.error("[reactotron-mcp] request handler error:", err)
            if (!res.headersSent) {
              res.writeHead(500, { "Content-Type": "application/json" })
              res.end(JSON.stringify({
                jsonrpc: "2.0",
                error: { code: -32603, message: String(err) },
                id: null,
              }))
            }
          }
        } else if (url.pathname === "/mcp") {
          res.writeHead(405, { "Content-Type": "application/json" })
          res.end(JSON.stringify({
            jsonrpc: "2.0",
            error: { code: -32000, message: "Method not allowed." },
            id: null,
          }))
        } else {
          res.writeHead(404)
          res.end("Not found")
        }
      })

      return new Promise<void>((resolve, reject) => {
        httpServer!.on("error", (err) => {
          stopBuffering()
          httpServer = null
          started = false
          listenPort = null
          reject(err)
        })

        httpServer!.listen(port, "127.0.0.1", () => {
          resolve()
        })
      })
    },

    stop() {
      if (!started) return

      stopBuffering()

      if (httpServer) {
        httpServer.close()
        httpServer = null
      }

      started = false
      listenPort = null
    },
  }
}

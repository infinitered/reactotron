import { parseArgs } from "util"
import { createServer } from "./index"
import type { WssServerOptions } from "reactotron-core-contract"

/**
 * How long connected clients get to complete the close handshake before we exit anyway.
 */
const SHUTDOWN_TIMEOUT_MS = 2000

const HELP = `
Reactotron Server CLI

Usage:
  reactotron-core-server [options]

Options:
  -p, --port <number>              Port to listen on (default: 9090)
  -h, --help                       Show this help message

TLS/WSS Options:
  --wss-pfx <path>                 Path to PFX certificate file
  --wss-cert <path>                Path to certificate file (requires --wss-key)
  --wss-key <path>                 Path to key file (requires --wss-cert)
  --wss-passphrase <passphrase>    Passphrase for the PFX or key file

Examples:
  reactotron-core-server --port 9090
  reactotron-core-server --port 9090 --wss-pfx ./server.pfx --wss-passphrase mypass
  reactotron-core-server --port 9090 --wss-cert ./cert.pem --wss-key ./key.pem
`

function parseCliArgs() {
  const { values } = parseArgs({
    options: {
      port: { type: "string", short: "p", default: "9090" },
      help: { type: "boolean", short: "h" },
      "wss-pfx": { type: "string" },
      "wss-cert": { type: "string" },
      "wss-key": { type: "string" },
      "wss-passphrase": { type: "string" },
    },
  })
  return values
}

function parsePort(value: string): number {
  const port = Number(value)
  if (!/^\d+$/.test(value) || port < 1 || port > 65535) {
    throw new Error(`Invalid port: ${value}`)
  }
  return port
}

/**
 * The server falls back to plaintext when its TLS options are incomplete, so any TLS flag
 * must produce a complete configuration or fail. This includes flags with an empty value.
 */
function buildWssOptions(values: ReturnType<typeof parseCliArgs>): WssServerOptions | undefined {
  const pathToPfx = values["wss-pfx"]
  const pathToCert = values["wss-cert"]
  const pathToKey = values["wss-key"]
  const passphrase = values["wss-passphrase"]

  const hasCertOrKey = pathToCert !== undefined || pathToKey !== undefined

  if (pathToPfx === undefined && !hasCertOrKey && passphrase === undefined) {
    return undefined
  }
  if (pathToPfx && !hasCertOrKey) {
    return { pathToPfx, passphrase }
  }
  if (pathToCert && pathToKey && pathToPfx === undefined) {
    return { pathToCert, pathToKey, passphrase }
  }
  throw new Error("TLS requires either --wss-pfx, or both --wss-cert and --wss-key")
}

function startServer(port: number, wss?: WssServerOptions) {
  const server = createServer({ port, wss })

  server.on("portUnavailable", (unavailablePort) => {
    console.error(`✗ Port ${unavailablePort} is already in use`)
  })

  server.on("connect", () => {
    console.log("→ Client connecting...")
  })

  server.on("connectionEstablished", (conn) => {
    console.log(`✓ Connection established: ${conn.name || "Unknown"} (${conn.address})`)
  })

  server.on("disconnect", (conn) => {
    console.log(`✗ Client disconnected: ${conn.name || "Unknown"}`)
  })

  server.start()

  // The server's own "start" event fires before the port is bound.
  server.wss.on("listening", () => {
    console.log(`✓ Reactotron server listening on port ${port}`)
    if (wss) {
      console.log("✓ TLS/WSS enabled")
    }
  })

  // The server has already reported the error by the time this runs.
  server.wss.on("error", () => process.exit(1))

  // npx can deliver a signal twice: once from the terminal and once forwarded by npm.
  let shuttingDown = false
  const shutdown = () => {
    if (shuttingDown) return
    shuttingDown = true

    console.log("\n→ Shutting down...")
    process.once("exit", () => console.log("✓ Reactotron server stopped"))

    server.wss.clients.forEach((client) => client.close(1001))
    server.stop()

    // The process exits by itself once every connection has closed.
    setTimeout(() => process.exit(0), SHUTDOWN_TIMEOUT_MS).unref()
  }

  process.on("SIGINT", shutdown)
  process.on("SIGTERM", shutdown)
}

export function run() {
  try {
    const values = parseCliArgs()

    if (values.help) {
      console.log(HELP)
      return
    }

    startServer(parsePort(values.port), buildWssOptions(values))
  } catch (error) {
    console.error(`✗ ${error.message}`)
    process.exit(1)
  }
}

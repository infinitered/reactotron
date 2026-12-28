import { spawn, ChildProcess } from "child_process"
import { once } from "events"
import { join } from "path"
import { getPort } from "get-port-please"
import WebSocket from "ws"
import { createTlsFixtures } from "./tls-fixtures"

const BIN_PATH = join(__dirname, "..", "bin", "reactotron-core-server.js")

jest.setTimeout(15000)

const children: ChildProcess[] = []
const clients: WebSocket[] = []

function launch(args: string[]) {
  const child = spawn(process.execPath, [BIN_PATH, ...args])
  children.push(child)

  let stdout = ""
  let stderr = ""
  child.stdout.on("data", (data) => (stdout += data))
  child.stderr.on("data", (data) => (stderr += data))

  const result = new Promise<{ stdout: string; stderr: string; exitCode: number | null }>(
    (resolve) => child.on("close", (exitCode) => resolve({ stdout, stderr, exitCode }))
  )

  const waitForOutput = (text: string) =>
    new Promise<void>((resolve, reject) => {
      const check = () => {
        if (!stdout.includes(text)) return
        child.stdout.off("data", check)
        resolve()
      }
      child.stdout.on("data", check)
      result.then(() => reject(new Error(`Exited before printing "${text}": ${stdout}${stderr}`)))
      check()
    })

  const stop = (signal: NodeJS.Signals = "SIGTERM") => {
    child.kill(signal)
    return result
  }

  return { result, waitForOutput, stop }
}

async function launchServer(args: string[] = []) {
  const port = await getPort({ random: true })
  const cli = launch(["--port", `${port}`, ...args])
  await cli.waitForOutput(`✓ Reactotron server listening on port ${port}`)
  return { ...cli, port }
}

async function connect(url: string, options?: WebSocket.ClientOptions) {
  const client = new WebSocket(url, options)
  clients.push(client)
  await once(client, "open")
  client.send(JSON.stringify({ type: "client.intro", payload: { name: "Test App" } }))
  return client
}

afterEach(() => {
  clients.splice(0).forEach((client) => client.terminate())
  children.splice(0).forEach((child) => child.kill("SIGKILL"))
})

describe("CLI bin", () => {
  it.each(["--help", "-h"])("displays help text with %s", async (flag) => {
    const { exitCode, stdout } = await launch([flag]).result

    expect(exitCode).toBe(0)
    expect(stdout).toContain("Usage:")
    expect(stdout).toContain("--port")
    expect(stdout).toContain("TLS/WSS Options")
  })

  describe("server start", () => {
    it("uses port 9090 by default", async () => {
      const cli = launch([])
      // A running Reactotron app may already hold the default port
      await Promise.race([cli.waitForOutput("listening on port 9090"), cli.result]).catch(() => {})
      const { stdout, stderr } = await cli.stop()

      expect(stdout + stderr).toMatch(/listening on port 9090|Port 9090 is already in use/)
    })

    it("accepts the -p shorthand", async () => {
      const port = await getPort({ random: true })
      const cli = launch(["-p", `${port}`])

      await cli.waitForOutput(`listening on port ${port}`)
    })

    it("logs client connections", async () => {
      const cli = await launchServer()
      const client = await connect(`ws://localhost:${cli.port}`)
      await cli.waitForOutput("✓ Connection established: Test App")

      client.close()
      await cli.waitForOutput("✗ Client disconnected: Test App")
    })
  })

  describe("shutdown", () => {
    it.each(["SIGINT", "SIGTERM"] as const)("closes connected clients on %s", async (signal) => {
      const cli = await launchServer()
      const client = await connect(`ws://localhost:${cli.port}`)
      await cli.waitForOutput("✓ Connection established: Test App")

      const clientClosed = once(client, "close")
      const { exitCode, stdout } = await cli.stop(signal)

      expect((await clientClosed)[0]).toBe(1001)
      expect(exitCode).toBe(0)
      expect(stdout).toContain("→ Shutting down...")
      expect(stdout).toContain("✗ Client disconnected: Test App")
      expect(stdout).toContain("✓ Reactotron server stopped")
    })

    it("exits when a client never completes the close handshake", async () => {
      const cli = await launchServer()
      const client = await connect(`ws://localhost:${cli.port}`)
      await cli.waitForOutput("✓ Connection established: Test App")
      client.pause()

      const { exitCode, stdout } = await cli.stop()

      expect(exitCode).toBe(0)
      expect(stdout).toContain("✓ Reactotron server stopped")
    })
  })

  describe("error handling", () => {
    it.each(["invalid", "9090abc", "9090.5", "0", "65536", ""])(
      "rejects the port %p",
      async (port) => {
        const { exitCode, stdout, stderr } = await launch(["--port", port]).result

        expect(exitCode).toBe(1)
        expect(stderr).toContain(`Invalid port: ${port}`)
        expect(stdout).toBe("")
      }
    )

    it.each(["--port", "--wss-pfx", "--unknown-flag"])("rejects a bare %s", async (flag) => {
      const { exitCode, stderr } = await launch([flag]).result

      expect(exitCode).toBe(1)
      expect(stderr).toContain(flag)
    })
  })

  describe("TLS/WSS options", () => {
    let tls: ReturnType<typeof createTlsFixtures>

    beforeAll(() => {
      tls = createTlsFixtures()
    })

    afterAll(() => {
      tls.cleanup()
    })

    it.each([
      ["a certificate and key", () => ["--wss-cert", tls.cert, "--wss-key", tls.key]],
      [
        "a certificate and encrypted key",
        () => [
          ...["--wss-cert", tls.cert, "--wss-key", tls.encryptedKey],
          ...["--wss-passphrase", tls.passphrase],
        ],
      ],
      ["a PFX file", () => ["--wss-pfx", tls.pfx, "--wss-passphrase", tls.passphrase]],
    ])("serves wss with %s", async (_name, getArgs) => {
      const cli = await launchServer(getArgs())
      await connect(`wss://localhost:${cli.port}`, { ca: tls.ca })
      await cli.waitForOutput("✓ Connection established: Test App")

      const { exitCode, stdout } = await cli.stop()

      expect(stdout).toContain("✓ TLS/WSS enabled")
      expect(exitCode).toBe(0)
    })

    it.each([
      ["only a key", ["--wss-key", "key.pem"]],
      ["only a certificate", ["--wss-cert", "cert.pem"]],
      ["only a passphrase", ["--wss-passphrase", "secret"]],
      ["an empty path", ["--wss-pfx", ""]],
      ["both a PFX file and a key", ["--wss-pfx", "server.pfx", "--wss-key", "key.pem"]],
    ])("refuses to start with %s", async (_name, args) => {
      const { exitCode, stdout, stderr } = await launch(args).result

      expect(exitCode).toBe(1)
      expect(stderr).toContain("TLS requires either --wss-pfx, or both --wss-cert and --wss-key")
      expect(stdout).toBe("")
    })

    it("reports an unreadable certificate", async () => {
      const { exitCode, stdout, stderr } = await launch(["--wss-pfx", "./missing.pfx"]).result

      expect(exitCode).toBe(1)
      expect(stderr).toContain("missing.pfx")
      expect(stdout).toBe("")
    })

    it.each([
      ["ws", () => []],
      ["wss", () => ["--wss-cert", tls.cert, "--wss-key", tls.key]],
    ])("reports an unavailable %s port without claiming to listen", async (_name, getArgs) => {
      const { port } = await launchServer()
      const { exitCode, stdout, stderr } = await launch(["--port", `${port}`, ...getArgs()]).result

      expect(exitCode).toBe(1)
      expect(stderr).toBe(`✗ Port ${port} is already in use\n`)
      expect(stdout).toBe("")
    })
  })
})

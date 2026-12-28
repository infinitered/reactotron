import { once } from "events"
import { getPort } from "get-port-please"
import { createServer as createTcpServer } from "net"
import { createServer } from "../src/reactotron-core-server"
import { createTlsFixtures } from "./tls-fixtures"

let tls: ReturnType<typeof createTlsFixtures>

beforeAll(() => {
  tls = createTlsFixtures()
})

afterAll(() => {
  tls.cleanup()
})

test("stop releases the TLS port", async () => {
  const port = await getPort({ random: true })
  const server = createServer({ port, wss: { pathToCert: tls.cert, pathToKey: tls.key } })
  server.start()
  await once(server.wss, "listening")

  const closed = once(server.httpsServer, "close")
  server.stop()
  await closed

  const next = createTcpServer().listen(port)
  await once(next, "listening")
  next.close()
})

test("emits portUnavailable when the TLS port is in use", async () => {
  const blocker = createTcpServer().listen(0)
  await once(blocker, "listening")
  const { port } = blocker.address() as { port: number }
  const server = createServer({ port, wss: { pathToCert: tls.cert, pathToKey: tls.key } })

  try {
    const unavailablePort = new Promise((resolve) => server.on("portUnavailable", resolve))
    server.start()
    expect(await unavailablePort).toBe(port)
  } finally {
    server.stop()
    blocker.close()
  }
})

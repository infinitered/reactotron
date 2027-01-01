import { once } from "node:events"
import { createServer } from "node:http"
import { AddressInfo } from "node:net"
import { FetchInterceptor } from "../../reactotron-react-native/dist/commonjs/fetch-interceptor"
import networking from "../../reactotron-react-native/dist/commonjs/plugins/networking"
import { cleanUp, connect, createApp, startRelay, until } from "./harness"

jest.mock("../../reactotron-react-native/dist/commonjs/xhr-interceptor", () => ({
  XHRInterceptor: {
    setSendCallback: jest.fn(),
    setResponseCallback: jest.fn(),
    enableInterception: jest.fn(),
  },
}))

const originalFetch = globalThis.fetch

afterEach(() => {
  FetchInterceptor.disableInterception()
  jest.clearAllMocks()
  cleanUp()
  expect(globalThis.fetch).toBe(originalFetch)
})

test.each(["red boots", "blue shoes"])("reports the HTTP exchange for %s", async (query) => {
  const { port, relay, received, commands } = await startRelay()
  const app = createApp(port)
  app.use(networking({ fetch }))
  await connect(app, relay)

  const server = createServer((request, response) => {
    response.writeHead(201, { "content-type": "application/json", "x-result": "created" })
    response.end(JSON.stringify({ id: request.headers["x-request-id"] }))
  })
  server.listen(0, "127.0.0.1")
  try {
    await once(server, "listening")
    const { port: httpPort } = server.address() as AddressInfo
    const url = `http://127.0.0.1:${httpPort}/search?q=${encodeURIComponent(query)}`
    const response = await fetch(url, {
      method: "POST",
      headers: { "x-request-id": query },
      signal: AbortSignal.timeout(2000),
    })
    expect(await response.json()).toEqual({ id: query })

    await until(() => received("api.response").length > 0)
    expect(received("api.response")).toMatchObject([
      {
        payload: {
          request: {
            method: "POST",
            url,
            params: { q: query },
            headers: { "x-request-id": query },
          },
          response: { status: 201, headers: { "x-result": "created" }, body: { id: query } },
        },
      },
    ])
  } catch (error) {
    console.error("Relay commands for", query, commands)
    throw error
  } finally {
    server.close()
    server.closeAllConnections()
    await once(server, "close")
  }
})

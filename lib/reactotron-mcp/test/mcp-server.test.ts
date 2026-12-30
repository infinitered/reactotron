import { getPort } from "get-port-please"
import { createServer } from "reactotron-core-server"
import { createMcpServer } from "../src/mcp-server"
import WebSocket from "ws"
import http from "http"

// Helper: make an MCP JSON-RPC request
function mcpRequest(
  port: number,
  body: object
): Promise<{ status: number; body: string }> {
  return new Promise((resolve, reject) => {
    const data = JSON.stringify(body)
    const req = http.request(
      {
        hostname: "localhost",
        port,
        path: "/mcp",
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Accept: "application/json, text/event-stream",
          "Content-Length": Buffer.byteLength(data),
        },
      },
      (res) => {
        let body = ""
        res.on("data", (chunk) => (body += chunk))
        res.on("end", () => resolve({ status: res.statusCode!, body }))
      }
    )
    req.on("error", reject)
    req.write(data)
    req.end()
  })
}

// Helper: parse SSE response to get the JSON-RPC result
function parseSSE(body: string): any {
  const dataLine = body.split("\n").find((l) => l.startsWith("data: "))
  if (!dataLine) return null
  return JSON.parse(dataLine.replace("data: ", ""))
}

// Helper: connect a mock app to the relay
function connectMockApp(
  relayPort: number,
  appName = "TestApp"
): Promise<WebSocket> {
  return new Promise((resolve) => {
    const ws = new WebSocket(`ws://localhost:${relayPort}`)
    ws.on("open", () => {
      ws.send(
        JSON.stringify({
          type: "client.intro",
          payload: {
            name: appName,
            platform: "ios",
            platformVersion: "17.0",
            clientId: `${appName}-ios-test`,
          },
        })
      )
      // Give the relay time to process
      setTimeout(() => resolve(ws), 100)
    })
  })
}

let relayPort: number
let mcpPort: number
let relay: ReturnType<typeof createServer>
let mcp: ReturnType<typeof createMcpServer>

beforeEach(async () => {
  relayPort = await getPort({ random: true })
  mcpPort = await getPort({ random: true })
  relay = createServer({ port: relayPort })
  relay.start()
  mcp = createMcpServer(relay)
  mcp.start(mcpPort)
  // Wait for both servers to be ready
  await new Promise((r) => setTimeout(r, 200))
})

afterEach(() => {
  mcp.stop()
  relay.stop()
})

describe("MCP server lifecycle", () => {
  test("starts and reports as started", () => {
    expect(mcp.started).toBe(true)
    expect(mcp.port).toBe(mcpPort)
  })

  test("stops cleanly", () => {
    mcp.stop()
    expect(mcp.started).toBe(false)
    expect(mcp.port).toBe(null)
  })

  test("responds to MCP initialize", async () => {
    const res = await mcpRequest(mcpPort, {
      jsonrpc: "2.0",
      method: "initialize",
      id: 1,
      params: {
        protocolVersion: "2025-03-26",
        capabilities: {},
        clientInfo: { name: "test", version: "1.0.0" },
      },
    })
    expect(res.status).toBe(200)
    const result = parseSSE(res.body)
    expect(result.result.serverInfo.name).toBe("reactotron")
  })

  test("rejects non-POST methods", async () => {
    const res = await new Promise<{ status: number }>((resolve, reject) => {
      const req = http.request(
        { hostname: "localhost", port: mcpPort, path: "/mcp", method: "GET" },
        (res) => {
          res.resume()
          res.on("end", () => resolve({ status: res.statusCode! }))
        }
      )
      req.on("error", reject)
      req.end()
    })
    expect(res.status).toBe(405)
  })

  test("returns 404 for unknown paths", async () => {
    const res = await new Promise<{ status: number }>((resolve, reject) => {
      const req = http.request(
        { hostname: "localhost", port: mcpPort, path: "/unknown", method: "POST" },
        (res) => {
          res.resume()
          res.on("end", () => resolve({ status: res.statusCode! }))
        }
      )
      req.on("error", reject)
      req.end()
    })
    expect(res.status).toBe(404)
  })
})

describe("resources", () => {
  test("lists resources", async () => {
    const res = await mcpRequest(mcpPort, {
      jsonrpc: "2.0",
      method: "resources/list",
      id: 2,
      params: {},
    })
    const result = parseSSE(res.body)
    const names = result.result.resources.map((r: any) => r.name)
    expect(names).toContain("timeline")
    expect(names).toContain("apps")
    expect(names).toContain("state")
    expect(names).toContain("network")
    expect(names).toContain("benchmarks")
    expect(names).toContain("subscriptions")
    expect(names).toContain("asyncstorage")
  })

  test("reads apps resource with no connections", async () => {
    const res = await mcpRequest(mcpPort, {
      jsonrpc: "2.0",
      method: "resources/read",
      id: 3,
      params: { uri: "reactotron://apps" },
    })
    const result = parseSSE(res.body)
    const data = JSON.parse(result.result.contents[0].text)
    expect(data._meta.connection).toBe("no_apps_connected")
    expect(data.apps).toEqual([])
  })

  test("reads apps resource with a connected app", async () => {
    const app = await connectMockApp(relayPort)
    try {
      const res = await mcpRequest(mcpPort, {
        jsonrpc: "2.0",
        method: "resources/read",
        id: 4,
        params: { uri: "reactotron://apps" },
      })
      const result = parseSSE(res.body)
      const data = JSON.parse(result.result.contents[0].text)
      expect(data._meta.connection).toBe("single_app")
      expect(data.apps.length).toBe(1)
      expect(data.apps[0].name).toBe("TestApp")
    } finally {
      app.close()
    }
  })

  test("reads timeline with buffered events", async () => {
    const app = await connectMockApp(relayPort)
    try {
      // Send a log event from the mock app
      app.send(JSON.stringify({ type: "log", payload: { message: "hello" } }))
      await new Promise((r) => setTimeout(r, 100))

      const res = await mcpRequest(mcpPort, {
        jsonrpc: "2.0",
        method: "resources/read",
        id: 5,
        params: { uri: "reactotron://timeline" },
      })
      const result = parseSSE(res.body)
      const data = JSON.parse(result.result.contents[0].text)
      // Should have client.intro + log events
      expect(data.events.length).toBeGreaterThanOrEqual(2)
      const logEvent = data.events.find((e: any) => e.type === "log")
      expect(logEvent).toBeDefined()
      // Timeline events are now summarized — payload is replaced with payloadPreview
      expect(logEvent.payloadPreview).toContain("hello")
    } finally {
      app.close()
    }
  })

  test("reads empty state", async () => {
    const res = await mcpRequest(mcpPort, {
      jsonrpc: "2.0",
      method: "resources/read",
      id: 6,
      params: { uri: "reactotron://state/current" },
    })
    const result = parseSSE(res.body)
    const data = JSON.parse(result.result.contents[0].text)
    expect(data.state.status).toBe("no_state_received")
  })

  test("reads asyncstorage mutations", async () => {
    const app = await connectMockApp(relayPort)
    try {
      app.send(
        JSON.stringify({
          type: "asyncStorage.mutation",
          payload: { action: "setItem", data: { key: "token", value: "abc123" } },
        })
      )
      await new Promise((r) => setTimeout(r, 100))

      const res = await mcpRequest(mcpPort, {
        jsonrpc: "2.0",
        method: "resources/read",
        id: 7,
        params: { uri: "reactotron://asyncstorage" },
      })
      const result = parseSSE(res.body)
      const data = JSON.parse(result.result.contents[0].text)
      expect(data.mutations.length).toBe(1)
      expect(data.mutations[0].action).toBe("setItem")
      expect(data.mutations[0].data.key).toBe("token")
    } finally {
      app.close()
    }
  })

  test("strips Copy Path metadata from state.values.change so iterablePaths cannot leak redacted keys", async () => {
    const app = await connectMockApp(relayPort)
    try {
      app.send(
        JSON.stringify({
          type: "state.values.change",
          payload: {
            changes: [
              {
                path: "auth",
                pathSegments: ["auth"],
                iterablePaths: [["password", "recoveryCodes"]],
                isAddressable: true,
                value: { password: { recoveryCodes: ["secret-1"] }, username: "alice" },
              },
            ],
          },
        })
      )
      await new Promise((r) => setTimeout(r, 100))

      const subRes = await mcpRequest(mcpPort, {
        jsonrpc: "2.0",
        method: "resources/read",
        id: 8,
        params: { uri: "reactotron://state/subscriptions" },
      })
      const subText = parseSSE(subRes.body).result.contents[0].text
      expect(subText).not.toContain("recoveryCodes")
      expect(subText).not.toContain("iterablePaths")
      expect(subText).not.toContain("pathSegments")
      expect(subText).not.toContain("isAddressable")

      const timelineRes = await mcpRequest(mcpPort, {
        jsonrpc: "2.0",
        method: "resources/read",
        id: 9,
        params: { uri: "reactotron://timeline/state.values.change" },
      })
      const timelineText = parseSSE(timelineRes.body).result.contents[0].text
      expect(timelineText).not.toContain("recoveryCodes")
      expect(timelineText).not.toContain("iterablePaths")
      expect(timelineText).not.toContain("pathSegments")
      expect(timelineText).not.toContain("isAddressable")
    } finally {
      app.close()
    }
  })
})

describe("tools", () => {
  test("lists tools", async () => {
    const res = await mcpRequest(mcpPort, {
      jsonrpc: "2.0",
      method: "tools/list",
      id: 10,
      params: {},
    })
    const result = parseSSE(res.body)
    const names = result.result.tools.map((t: any) => t.name)
    expect(names).toContain("dispatch_action")
    expect(names).toContain("request_state")
    expect(names).toContain("request_state_keys")
    expect(names).toContain("swap_state")
    expect(names).toContain("send_custom_command")
    expect(names).toContain("list_custom_commands")
    expect(names).toContain("show_overlay")
    expect(names).toContain("clear_timeline")
    expect(names).toContain("subscribe_state")
    expect(names).toContain("unsubscribe_state")
  })

  test("send_custom_command errors with no apps connected", async () => {
    const res = await mcpRequest(mcpPort, {
      jsonrpc: "2.0",
      method: "tools/call",
      id: 11,
      params: { name: "send_custom_command", arguments: { command: "test" } },
    })
    const result = parseSSE(res.body)
    const data = JSON.parse(result.result.content[0].text)
    expect(data.status).toBe("error")
    expect(data.message).toContain("No apps connected")
  })

  test("send_custom_command sends to connected app", async () => {
    const app = await connectMockApp(relayPort)
    try {
      const received: any[] = []
      app.on("message", (msg) => {
        const parsed = JSON.parse(msg.toString())
        if (parsed.type === "custom") received.push(parsed)
      })

      const res = await mcpRequest(mcpPort, {
        jsonrpc: "2.0",
        method: "tools/call",
        id: 12,
        params: { name: "send_custom_command", arguments: { command: "ping" } },
      })
      const result = parseSSE(res.body)
      const data = JSON.parse(result.result.content[0].text)
      expect(data.status).toBe("sent")
      expect(data.command).toBe("ping")

      await new Promise((r) => setTimeout(r, 100))
      expect(received.length).toBe(1)
      expect(received[0].payload.command).toBe("ping")
    } finally {
      app.close()
    }
  })

  test("list_custom_commands returns registered commands", async () => {
    const app = await connectMockApp(relayPort)
    try {
      app.send(
        JSON.stringify({
          type: "customCommand.register",
          payload: { id: 1, command: "reload", title: "Reload App" },
        })
      )
      await new Promise((r) => setTimeout(r, 100))

      const res = await mcpRequest(mcpPort, {
        jsonrpc: "2.0",
        method: "tools/call",
        id: 13,
        params: { name: "list_custom_commands", arguments: {} },
      })
      const result = parseSSE(res.body)
      const data = JSON.parse(result.result.content[0].text)
      expect(data.status).toBe("success")
      expect(data.commands.length).toBe(1)
      expect(data.commands[0].command).toBe("reload")
    } finally {
      app.close()
    }
  })

  test("list_custom_commands returns commands registered before MCP started", async () => {
    // Stop MCP server, connect app and register commands, then restart MCP
    mcp.stop()

    const app = await connectMockApp(relayPort)
    try {
      app.send(
        JSON.stringify({
          type: "customCommand.register",
          payload: { id: 1, command: "navigateTo", title: "Navigate To Screen" },
        })
      )
      app.send(
        JSON.stringify({
          type: "customCommand.register",
          payload: { id: 2, command: "resetStore", title: "Reset Root Store" },
        })
      )
      await new Promise((r) => setTimeout(r, 100))

      // Now start MCP — commands were registered before it was listening
      const newMcpPort = await getPort({ random: true })
      mcp = createMcpServer(relay)
      await mcp.start(newMcpPort)
      await new Promise((r) => setTimeout(r, 200))

      const res = await mcpRequest(newMcpPort, {
        jsonrpc: "2.0",
        method: "tools/call",
        id: 30,
        params: { name: "list_custom_commands", arguments: {} },
      })
      const result = parseSSE(res.body)
      const data = JSON.parse(result.result.content[0].text)
      expect(data.status).toBe("success")
      expect(data.commands.length).toBe(2)
      expect(data.commands.map((c: any) => c.command)).toEqual(["navigateTo", "resetStore"])
    } finally {
      app.close()
    }
  })

  test("clear_timeline clears the buffer", async () => {
    const app = await connectMockApp(relayPort)
    try {
      app.send(JSON.stringify({ type: "log", payload: { message: "test" } }))
      await new Promise((r) => setTimeout(r, 100))

      const res = await mcpRequest(mcpPort, {
        jsonrpc: "2.0",
        method: "tools/call",
        id: 14,
        params: { name: "clear_timeline", arguments: {} },
      })
      const result = parseSSE(res.body)
      const data = JSON.parse(result.result.content[0].text)
      expect(data.status).toBe("cleared")
      expect(data.eventsRemoved).toBeGreaterThan(0)

      // Verify timeline is now empty
      const timelineRes = await mcpRequest(mcpPort, {
        jsonrpc: "2.0",
        method: "resources/read",
        id: 15,
        params: { uri: "reactotron://timeline" },
      })
      const timelineResult = parseSSE(timelineRes.body)
      const timelineData = JSON.parse(timelineResult.result.contents[0].text)
      expect(timelineData.events.length).toBe(0)
    } finally {
      app.close()
    }
  })

  test("request_state returns no_response when app has no state plugin", async () => {
    const app = await connectMockApp(relayPort)
    try {
      const res = await mcpRequest(mcpPort, {
        jsonrpc: "2.0",
        method: "tools/call",
        id: 16,
        params: { name: "request_state", arguments: {} },
      })
      const result = parseSSE(res.body)
      const data = JSON.parse(result.result.content[0].text)
      expect(data.status).toBe("no_response")
    } finally {
      app.close()
    }
  }, 10000)

  test("dispatch_action sends to connected app", async () => {
    const app = await connectMockApp(relayPort)
    try {
      const received: any[] = []
      app.on("message", (msg) => {
        const parsed = JSON.parse(msg.toString())
        if (parsed.type === "state.action.dispatch") received.push(parsed)
      })

      const res = await mcpRequest(mcpPort, {
        jsonrpc: "2.0",
        method: "tools/call",
        id: 17,
        params: {
          name: "dispatch_action",
          arguments: { actionType: "INCREMENT", actionPayload: { amount: 1 } },
        },
      })
      const result = parseSSE(res.body)
      const data = JSON.parse(result.result.content[0].text)
      expect(data.status).toBe("dispatched")

      await new Promise((r) => setTimeout(r, 100))
      expect(received.length).toBe(1)
    } finally {
      app.close()
    }
  }, 10000)

  test("subscribe_state adds a subscription", async () => {
    const res = await mcpRequest(mcpPort, {
      jsonrpc: "2.0",
      method: "tools/call",
      id: 18,
      params: { name: "subscribe_state", arguments: { path: "user.name" } },
    })
    const result = parseSSE(res.body)
    const data = JSON.parse(result.result.content[0].text)
    expect(data.status).toBe("subscribed")
    expect(data.path).toBe("user.name")
    expect(data.activeSubscriptions).toContain("user.name")
  })

  test("unsubscribe_state removes a subscription", async () => {
    // Subscribe first
    await mcpRequest(mcpPort, {
      jsonrpc: "2.0",
      method: "tools/call",
      id: 19,
      params: { name: "subscribe_state", arguments: { path: "user.name" } },
    })

    const res = await mcpRequest(mcpPort, {
      jsonrpc: "2.0",
      method: "tools/call",
      id: 20,
      params: { name: "unsubscribe_state", arguments: { path: "user.name" } },
    })
    const result = parseSSE(res.body)
    const data = JSON.parse(result.result.content[0].text)
    expect(data.status).toBe("unsubscribed")
    expect(data.activeSubscriptions).not.toContain("user.name")
  })

  test("request_state_keys returns no_response when app has no state plugin", async () => {
    const app = await connectMockApp(relayPort)
    try {
      const res = await mcpRequest(mcpPort, {
        jsonrpc: "2.0",
        method: "tools/call",
        id: 21,
        params: { name: "request_state_keys", arguments: { path: "" } },
      })
      const result = parseSSE(res.body)
      const data = JSON.parse(result.result.content[0].text)
      expect(data.status).toBe("no_response")
    } finally {
      app.close()
    }
  })
})

describe("timeline summarization", () => {
  test("timeline events have payloadPreview instead of full payload", async () => {
    const app = await connectMockApp(relayPort)
    try {
      app.send(JSON.stringify({
        type: "api.response",
        payload: {
          duration: 100,
          request: { method: "GET", url: "/api/users", data: null, headers: {}, params: {} },
          response: { status: 200, body: "x".repeat(10_000), headers: {} },
        },
      }))
      await new Promise((r) => setTimeout(r, 100))

      const res = await mcpRequest(mcpPort, {
        jsonrpc: "2.0",
        method: "resources/read",
        id: 30,
        params: { uri: "reactotron://timeline" },
      })
      const result = parseSSE(res.body)
      const data = JSON.parse(result.result.contents[0].text)
      const apiEvent = data.events.find((e: any) => e.type === "api.response")
      expect(apiEvent).toBeDefined()
      expect(apiEvent.payloadPreview).toBe("GET /api/users -> 200 (100ms)")
      // Full payload should NOT be present
      expect(apiEvent.payload).toBeUndefined()
    } finally {
      app.close()
    }
  })

  test("network resource returns summarized entries with truncated bodies", async () => {
    const app = await connectMockApp(relayPort)
    try {
      app.send(JSON.stringify({
        type: "api.response",
        payload: {
          duration: 50,
          request: { method: "POST", url: "/api/data", data: { key: "value" }, headers: {}, params: {} },
          response: { status: 201, body: "y".repeat(10_000), headers: {} },
        },
      }))
      await new Promise((r) => setTimeout(r, 100))

      const res = await mcpRequest(mcpPort, {
        jsonrpc: "2.0",
        method: "resources/read",
        id: 31,
        params: { uri: "reactotron://network/log" },
      })
      const result = parseSSE(res.body)
      const data = JSON.parse(result.result.contents[0].text)
      expect(data.entries.length).toBeGreaterThanOrEqual(1)
      const entry = data.entries.find((e: any) => e.request.url === "/api/data")
      expect(entry).toBeDefined()
      expect(entry.request.method).toBe("POST")
      expect(entry.response.status).toBe(201)
      expect(entry.duration).toBe(50)
      // Body should be truncated
      expect(entry.response.body.length).toBeLessThanOrEqual(503)
    } finally {
      app.close()
    }
  })

  test("timeline_by_type resource template returns filtered events with full payloads", async () => {
    const app = await connectMockApp(relayPort)
    try {
      app.send(JSON.stringify({ type: "log", payload: { message: "test log" } }))
      app.send(JSON.stringify({
        type: "api.response",
        payload: {
          duration: 50,
          request: { method: "GET", url: "/api/test", data: null, headers: {}, params: {} },
          response: { status: 200, body: "ok", headers: {} },
        },
      }))
      await new Promise((r) => setTimeout(r, 100))

      const res = await mcpRequest(mcpPort, {
        jsonrpc: "2.0",
        method: "resources/read",
        id: 32,
        params: { uri: "reactotron://timeline/log" },
      })
      const result = parseSSE(res.body)
      const data = JSON.parse(result.result.contents[0].text)
      expect(data.type).toBe("log")
      // Should only have log events (plus possibly other log events from connection)
      expect(data.events.every((e: any) => e.type === "log")).toBe(true)
      // Should have full payload, not just preview
      const logEvent = data.events.find((e: any) => e.payload?.message === "test log")
      expect(logEvent).toBeDefined()
    } finally {
      app.close()
    }
  })
})

describe("redaction of truncated previews", () => {
  const secrets = {
    password: "fake-password",
    access_token: "fake-token",
    padding: "x".repeat(800),
  }

  async function readResource(uri: string, command: object): Promise<string> {
    const app = await connectMockApp(relayPort)
    try {
      app.send(JSON.stringify(command))
      await new Promise((r) => setTimeout(r, 150))
      const res = await mcpRequest(mcpPort, {
        jsonrpc: "2.0",
        method: "resources/read",
        id: 1,
        params: { uri },
      })
      return parseSSE(res.body).result.contents[0].text
    } finally {
      app.close()
    }
  }

  test.each([
    ["object", secrets],
    ["JSON string", JSON.stringify(secrets)],
  ])("redacts long %s bodies in the network log", async (_, body) => {
    const text = await readResource("reactotron://network/log", {
      type: "api.response",
      payload: {
        request: { method: "POST", url: "https://example.com/login", data: body },
        response: { status: 200, body },
      },
    })

    expect(text).toContain("[REDACTED]")
    expect(text).not.toContain("fake-password")
    expect(text).not.toContain("fake-token")
  })

  test.each([
    ["long object", secrets],
    ["short object", { password: "fake-password" }],
    ["long JSON string", JSON.stringify(secrets)],
  ])("redacts %s log messages in the timeline", async (_, message) => {
    const text = await readResource("reactotron://timeline", {
      type: "log",
      payload: { level: "debug", message },
    })

    expect(text).toContain("[REDACTED]")
    expect(text).not.toContain("fake-password")
    expect(text).not.toContain("fake-token")
  })

  test("redacts long payloads of other command types in the timeline", async () => {
    const text = await readResource("reactotron://timeline", {
      type: "display",
      payload: secrets,
    })

    expect(text).toContain("[REDACTED]")
    expect(text).not.toContain("fake-password")
    expect(text).not.toContain("fake-token")
  })
})

describe("large response truncation", () => {
  test("request_state truncates oversized state with guidance message", async () => {
    const app = await connectMockApp(relayPort)
    try {
      // Mock app replies to state.values.request with a huge state tree
      app.on("message", (msg) => {
        const parsed = JSON.parse(msg.toString())
        if (parsed.type === "state.values.request") {
          // Build a state tree that exceeds MAX_RESPONSE_CHARS (800K)
          const bigState: Record<string, any> = {}
          for (let i = 0; i < 2000; i++) {
            bigState[`key_${i}`] = {
              id: i,
              data: "x".repeat(500),
              nested: { a: { b: { c: `value-${i}` } } },
            }
          }
          app.send(JSON.stringify({
            type: "state.values.response",
            payload: { path: "", value: bigState, valid: true },
          }))
        }
      })

      const res = await mcpRequest(mcpPort, {
        jsonrpc: "2.0",
        method: "tools/call",
        id: 40,
        params: { name: "request_state", arguments: {} },
      })
      const result = parseSSE(res.body)
      const text = result.result.content[0].text

      // Should be truncated to MAX_RESPONSE_CHARS (800K)
      expect(text.length).toBeLessThanOrEqual(800_000)
      // Should contain the truncation guidance message
      expect(text).toContain("[TRUNCATED")
      expect(text).toContain("request_state")
      expect(text).toContain("path")
    } finally {
      app.close()
    }
  }, 10000)

  test("state resource truncates oversized cached state with guidance message", async () => {
    const app = await connectMockApp(relayPort)
    try {
      // Inject a huge state.values.response directly into the buffer
      const bigState: Record<string, any> = {}
      for (let i = 0; i < 2000; i++) {
        bigState[`key_${i}`] = { data: "y".repeat(500) }
      }
      app.send(JSON.stringify({
        type: "state.values.response",
        payload: { path: "", value: bigState, valid: true },
      }))
      await new Promise((r) => setTimeout(r, 100))

      const res = await mcpRequest(mcpPort, {
        jsonrpc: "2.0",
        method: "resources/read",
        id: 41,
        params: { uri: "reactotron://state/current" },
      })
      const result = parseSSE(res.body)
      const text = result.result.contents[0].text

      expect(text.length).toBeLessThanOrEqual(800_000)
      expect(text).toContain("[TRUNCATED")
      expect(text).toContain("request_state")
    } finally {
      app.close()
    }
  })
})

describe("per-client redaction across multiple connected apps", () => {
  function connectAppWithConfig(
    port: number,
    name: string,
    mcpRedaction: any
  ): Promise<WebSocket> {
    return new Promise((resolve) => {
      const ws = new WebSocket(`ws://localhost:${port}`)
      ws.on("open", () => {
        ws.send(
          JSON.stringify({
            type: "client.intro",
            payload: {
              name,
              platform: "ios",
              platformVersion: "17.0",
              clientId: `${name}-ios-test`,
              mcpRedaction,
            },
          })
        )
        setTimeout(() => resolve(ws), 100)
      })
    })
  }

  test("each app's events are redacted with its own additionalRules", async () => {
    // App A redacts "fooSecret"; App B redacts "barSecret". Each emits a log
    // containing both keys. Verify cross-app rules don't leak: app A's log
    // should still show "barSecret" (only fooSecret redacted), and vice versa.
    const appA = await connectAppWithConfig(relayPort, "AppA", {
      additionalRules: { sensitiveKeys: ["fooSecret"] },
    })
    const appB = await connectAppWithConfig(relayPort, "AppB", {
      additionalRules: { sensitiveKeys: ["barSecret"] },
    })

    try {
      const sensitivePayload = { fooSecret: "leak-foo", barSecret: "leak-bar", note: "hi" }
      appA.send(JSON.stringify({ type: "log", payload: sensitivePayload }))
      appB.send(JSON.stringify({ type: "log", payload: sensitivePayload }))
      await new Promise((r) => setTimeout(r, 150))

      const res = await mcpRequest(mcpPort, {
        jsonrpc: "2.0",
        method: "resources/read",
        id: 100,
        params: { uri: "reactotron://timeline/log" },
      })
      const result = parseSSE(res.body)
      const data = JSON.parse(result.result.contents[0].text)

      const appAEvent = data.events.find((e: any) => e.clientId === "AppA-ios-test")
      const appBEvent = data.events.find((e: any) => e.clientId === "AppB-ios-test")
      expect(appAEvent).toBeDefined()
      expect(appBEvent).toBeDefined()

      // App A: fooSecret redacted (its own rule), barSecret leaks through (not its rule)
      expect(appAEvent.payload.fooSecret).toBe("[REDACTED]")
      expect(appAEvent.payload.barSecret).toBe("leak-bar")

      // App B: opposite
      expect(appBEvent.payload.fooSecret).toBe("leak-foo")
      expect(appBEvent.payload.barSecret).toBe("[REDACTED]")
    } finally {
      appA.close()
      appB.close()
    }
  })

  test("server defaults still apply per-event in multi-app mode", async () => {
    // Without any per-client overrides, both apps' password fields must redact.
    const appA = await connectMockApp(relayPort, "DefaultAppA")
    const appB = await connectMockApp(relayPort, "DefaultAppB")

    try {
      appA.send(JSON.stringify({ type: "log", payload: { password: "pw-a", name: "alice" } }))
      appB.send(JSON.stringify({ type: "log", payload: { password: "pw-b", name: "bob" } }))
      await new Promise((r) => setTimeout(r, 150))

      const res = await mcpRequest(mcpPort, {
        jsonrpc: "2.0",
        method: "resources/read",
        id: 101,
        params: { uri: "reactotron://timeline/log" },
      })
      const result = parseSSE(res.body)
      const data = JSON.parse(result.result.contents[0].text)

      const events = data.events.filter((e: any) => e.type === "log")
      for (const ev of events) {
        expect(ev.payload.password).toBe("[REDACTED]")
      }
    } finally {
      appA.close()
      appB.close()
    }
  })

  test("redacts asyncStorage.mutation sensitive storage keys in timeline and timeline_by_type", async () => {
    const app = await connectMockApp(relayPort)
    try {
      app.send(
        JSON.stringify({
          type: "asyncStorage.mutation",
          payload: {
            action: "setItem",
            data: { key: "auth:password", value: "hunter2-secret" },
          },
        })
      )
      app.send(
        JSON.stringify({
          type: "asyncStorage.mutation",
          payload: {
            action: "multiSet",
            data: {
              pairs: [
                ["user_api_key", "plain-secret-key"],
                ["theme", "dark"],
              ],
            },
          },
        })
      )
      await new Promise((r) => setTimeout(r, 150))

      const byTypeRes = await mcpRequest(mcpPort, {
        jsonrpc: "2.0",
        method: "resources/read",
        id: 102,
        params: { uri: "reactotron://timeline/asyncStorage.mutation" },
      })
      const byTypeText = parseSSE(byTypeRes.body).result.contents[0].text
      expect(byTypeText).not.toContain("hunter2-secret")
      expect(byTypeText).not.toContain("plain-secret-key")
      const byTypeData = JSON.parse(byTypeText)
      const setItemEvent = byTypeData.events.find((e: any) => e.payload.action === "setItem")
      const multiSetEvent = byTypeData.events.find((e: any) => e.payload.action === "multiSet")
      expect(setItemEvent.payload.data.value).toBe("[REDACTED]")
      expect(multiSetEvent.payload.data.pairs[0]).toEqual(["user_api_key", "[REDACTED]"])
      expect(multiSetEvent.payload.data.pairs[1]).toEqual(["theme", "dark"])

      const timelineRes = await mcpRequest(mcpPort, {
        jsonrpc: "2.0",
        method: "resources/read",
        id: 103,
        params: { uri: "reactotron://timeline" },
      })
      const timelineText = parseSSE(timelineRes.body).result.contents[0].text
      expect(timelineText).not.toContain("hunter2-secret")
      expect(timelineText).not.toContain("plain-secret-key")
    } finally {
      app.close()
    }
  })

  test("applies statePathPatterns in timeline_by_type and state/subscriptions", async () => {
    const app = await connectAppWithConfig(relayPort, "PathApp", {
      additionalRules: { statePathPatterns: ["auth.tokens.*", "config.apiSecret"] },
    })
    try {
      app.send(
        JSON.stringify({
          type: "state.values.response",
          payload: {
            path: "auth",
            value: { tokens: { access: "secret-access-val" }, ok: true },
            valid: true,
          },
        })
      )
      app.send(
        JSON.stringify({
          type: "state.values.change",
          payload: {
            changes: [
              { path: "auth.tokens.access", value: "sub-access-val" },
              { path: "auth.tokens", value: { refresh: "sub-refresh-val" } },
              { path: "config.apiSecret", value: "sub-api-secret" },
              { path: "ui.theme", value: "dark" },
            ],
          },
        })
      )
      await new Promise((r) => setTimeout(r, 150))

      const respRes = await mcpRequest(mcpPort, {
        jsonrpc: "2.0",
        method: "resources/read",
        id: 104,
        params: { uri: "reactotron://timeline/state.values.response" },
      })
      const respText = parseSSE(respRes.body).result.contents[0].text
      expect(respText).not.toContain("secret-access-val")
      const respData = JSON.parse(respText)
      expect(respData.events[0].payload.value.tokens.access).toBe("[REDACTED]")
      expect(respData.events[0].payload.value.ok).toBe(true)

      const changeRes = await mcpRequest(mcpPort, {
        jsonrpc: "2.0",
        method: "resources/read",
        id: 105,
        params: { uri: "reactotron://timeline/state.values.change" },
      })
      const changeText = parseSSE(changeRes.body).result.contents[0].text
      expect(changeText).not.toContain("sub-access-val")
      expect(changeText).not.toContain("sub-refresh-val")
      expect(changeText).not.toContain("sub-api-secret")
      expect(changeText).toContain("dark")

      const subRes = await mcpRequest(mcpPort, {
        jsonrpc: "2.0",
        method: "resources/read",
        id: 106,
        params: { uri: "reactotron://state/subscriptions" },
      })
      const subText = parseSSE(subRes.body).result.contents[0].text
      expect(subText).not.toContain("sub-access-val")
      expect(subText).not.toContain("sub-refresh-val")
      expect(subText).not.toContain("sub-api-secret")
      expect(subText).toContain("dark")
    } finally {
      app.close()
    }
  })

  test("preserves pathSegments/iterablePaths and redacts whole-store '*' state.values.change entries", async () => {
    const app = await connectAppWithConfig(relayPort, "Pr1635App", {
      additionalRules: { statePathPatterns: ["auth.tokens.*"] },
    })
    try {
      app.send(
        JSON.stringify({
          type: "state.values.change",
          payload: {
            changes: [
              {
                path: "*",
                value: { auth: { tokens: { access: "whole-store-secret" } }, ok: true },
                pathSegments: [],
                iterablePaths: [["items"]],
              },
            ],
          },
        })
      )
      await new Promise((r) => setTimeout(r, 150))

      const subRes = await mcpRequest(mcpPort, {
        jsonrpc: "2.0",
        method: "resources/read",
        id: 107,
        params: { uri: "reactotron://state/subscriptions" },
      })
      const subText = parseSSE(subRes.body).result.contents[0].text
      expect(subText).not.toContain("whole-store-secret")
      const subData = JSON.parse(subText)
      expect(subData.changes[0].changes[0].value.auth.tokens.access).toBe("[REDACTED]")
      expect(subData.changes[0].changes[0].pathSegments).toEqual([])
      expect(subData.changes[0].changes[0].iterablePaths).toEqual([["items"]])
    } finally {
      app.close()
    }
  })
})

describe("tools with full 500-event commandBuffer", () => {
  test("dispatch_action, request_state, and request_state_keys succeed when commandBuffer is at capacity", async () => {
    const app = await connectMockApp(relayPort)
    try {
      // Respond to state & action requests from MCP
      app.on("message", (raw) => {
        const msg = JSON.parse(raw.toString())
        if (msg.type === "state.action.dispatch") {
          app.send(
            JSON.stringify({
              type: "state.action.complete",
              payload: { name: msg.payload.action.type, action: msg.payload.action, ms: 1 },
            })
          )
        } else if (msg.type === "state.values.request") {
          app.send(
            JSON.stringify({
              type: "state.values.response",
              payload: { path: msg.payload.path, value: { count: 42, password: "secret" }, valid: true },
            })
          )
        } else if (msg.type === "state.keys.request") {
          app.send(
            JSON.stringify({
              type: "state.keys.response",
              payload: { path: msg.payload.path, keys: ["count", "password"], valid: true },
            })
          )
        }
      })

      // Fill the 500-event ring buffer past capacity
      for (let i = 0; i < 505; i++) {
        app.send(JSON.stringify({ type: "log", payload: { level: "debug", message: `msg-${i}` } }))
      }
      await new Promise((r) => setTimeout(r, 300))

      const dispatchRes = await mcpRequest(mcpPort, {
        jsonrpc: "2.0",
        method: "tools/call",
        id: 201,
        params: { name: "dispatch_action", arguments: { actionType: "counter/inc" } },
      })
      const dispatchData = JSON.parse(parseSSE(dispatchRes.body).result.content[0].text)
      expect(dispatchData.confirmed).toBe(true)

      const stateRes = await mcpRequest(mcpPort, {
        jsonrpc: "2.0",
        method: "tools/call",
        id: 202,
        params: { name: "request_state", arguments: { path: "counter" } },
      })
      const stateData = JSON.parse(parseSSE(stateRes.body).result.content[0].text)
      expect(stateData.status).toBe("success")
      expect(stateData.state.count).toBe(42)
      expect(stateData.state.password).toBe("[REDACTED]")

      const keysRes = await mcpRequest(mcpPort, {
        jsonrpc: "2.0",
        method: "tools/call",
        id: 203,
        params: { name: "request_state_keys", arguments: { path: "" } },
      })
      const keysData = JSON.parse(parseSSE(keysRes.body).result.content[0].text)
      expect(keysData.status).toBe("success")
      expect(keysData.keys).toEqual(["count", "password"])
    } finally {
      app.close()
    }
  }, 10000)

  test("list_custom_commands includes registered args metadata", async () => {
    const app = await connectMockApp(relayPort)
    try {
      app.send(
        JSON.stringify({
          type: "customCommand.register",
          payload: {
            id: 1,
            command: "impersonate",
            title: "Impersonate User",
            description: "Switch active user",
            args: [{ name: "userId", type: "string", placeholder: "user-123" }],
          },
        })
      )
      await new Promise((r) => setTimeout(r, 100))

      const res = await mcpRequest(mcpPort, {
        jsonrpc: "2.0",
        method: "tools/call",
        id: 204,
        params: { name: "list_custom_commands", arguments: {} },
      })
      const data = JSON.parse(parseSSE(res.body).result.content[0].text)
      expect(data.status).toBe("success")
      expect(data.commands[0].args).toEqual([
        { name: "userId", type: "string", placeholder: "user-123" },
      ])
    } finally {
      app.close()
    }
  })

  test("failed start() on an occupied port cleans up command listener", async () => {
    const secondMcp = createMcpServer(relay)
    const listenersBefore = relay.emitter.all.get("command")?.length ?? 0

    await expect(secondMcp.start(mcpPort)).rejects.toThrow()

    const listenersAfter = relay.emitter.all.get("command")?.length ?? 0
    expect(secondMcp.started).toBe(false)
    expect(secondMcp.port).toBe(null)
    expect(listenersAfter).toBe(listenersBefore)
  })

  test("request_state ignores unrelated state.values.response for a different path", async () => {
    const app = await new Promise<WebSocket>((resolve) => {
      const ws = new WebSocket(`ws://localhost:${relayPort}`)
      ws.on("open", () => {
        ws.send(
          JSON.stringify({
            type: "client.intro",
            payload: {
              name: "StatePathApp",
              platform: "ios",
              platformVersion: "17.0",
              clientId: "StatePathApp-ios-test",
              mcpRedaction: {
                additionalRules: { statePathPatterns: ["auth.tokens.*"] },
              },
            },
          })
        )
        setTimeout(() => resolve(ws), 100)
      })
    })
    try {
      app.on("message", (raw: Buffer | string) => {
        const msg = JSON.parse(raw.toString())
        if (msg.type === "state.values.request") {
          // Unrelated reply for a protected path arrives first
          app.send(
            JSON.stringify({
              type: "state.values.response",
              payload: {
                path: "auth.tokens",
                value: { access: "must-not-leak-under-ui-path" },
                valid: true,
              },
            })
          )
          // Matching reply arrives next
          app.send(
            JSON.stringify({
              type: "state.values.response",
              payload: {
                path: msg.payload?.path ?? "",
                value: { theme: "dark" },
                valid: true,
              },
            })
          )
        }
      })

      const res = await mcpRequest(mcpPort, {
        jsonrpc: "2.0",
        method: "tools/call",
        id: 205,
        params: { name: "request_state", arguments: { path: "ui" } },
      })
      const data = JSON.parse(parseSSE(res.body).result.content[0].text)
      expect(data.status).toBe("success")
      expect(data.state).toEqual({ theme: "dark" })
      expect(JSON.stringify(data)).not.toContain("must-not-leak-under-ui-path")
    } finally {
      app.close()
    }
  })

  test("subscriptions resource does not spread masked payload string into character fields", async () => {
    const app = await new Promise<WebSocket>((resolve) => {
      const ws = new WebSocket(`ws://localhost:${relayPort}`)
      ws.on("open", () => {
        ws.send(
          JSON.stringify({
            type: "client.intro",
            payload: {
              name: "MaskedSubApp",
              platform: "ios",
              platformVersion: "17.0",
              clientId: "MaskedSubApp-ios-test",
              mcpRedaction: {
                additionalRules: { sensitiveKeys: ["payload"] },
              },
            },
          })
        )
        setTimeout(() => resolve(ws), 100)
      })
    })
    try {
      app.send(
        JSON.stringify({
          type: "state.values.change",
          payload: {
            changes: [{ path: "user", value: { name: "Alice" } }],
          },
        })
      )
      await new Promise((r) => setTimeout(r, 150))

      const res = await mcpRequest(mcpPort, {
        jsonrpc: "2.0",
        method: "resources/read",
        id: 206,
        params: { uri: "reactotron://state/subscriptions" },
      })
      const data = JSON.parse(parseSSE(res.body).result.contents[0].text)
      expect(data.changes).toHaveLength(1)
      expect(data.changes[0].payload).toBe("[REDACTED]")
      expect(data.changes[0]["0"]).toBeUndefined()
    } finally {
      app.close()
    }
  })

  test("request_state_keys returns [REDACTED] instead of empty list when payload is masked", async () => {
    const app = await new Promise<WebSocket>((resolve) => {
      const ws = new WebSocket(`ws://localhost:${relayPort}`)
      ws.on("open", () => {
        ws.send(
          JSON.stringify({
            type: "client.intro",
            payload: {
              name: "MaskedKeysApp",
              platform: "ios",
              platformVersion: "17.0",
              clientId: "MaskedKeysApp-ios-test",
              mcpRedaction: {
                additionalRules: { sensitiveKeys: ["payload"] },
              },
            },
          })
        )
        setTimeout(() => resolve(ws), 100)
      })
    })
    try {
      app.on("message", (raw: Buffer | string) => {
        const msg = JSON.parse(raw.toString())
        if (msg.type === "state.keys.request") {
          app.send(
            JSON.stringify({
              type: "state.keys.response",
              payload: {
                path: msg.payload?.path ?? "",
                keys: ["secretKey", "otherKey"],
                valid: true,
              },
            })
          )
        }
      })

      const res = await mcpRequest(mcpPort, {
        jsonrpc: "2.0",
        method: "tools/call",
        id: 207,
        params: { name: "request_state_keys", arguments: { path: "vault" } },
      })
      const data = JSON.parse(parseSSE(res.body).result.content[0].text)
      expect(data.status).toBe("success")
      expect(data.path).toBe("vault")
      expect(data.keys).toBe("[REDACTED]")
    } finally {
      app.close()
    }
  })
})

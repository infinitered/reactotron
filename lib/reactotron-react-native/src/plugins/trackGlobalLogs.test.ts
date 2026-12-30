import trackGlobalLogs from "./trackGlobalLogs"

function createMockClient() {
  return {
    log: jest.fn(),
    logImportant: jest.fn(),
    debug: jest.fn(),
    warn: jest.fn(),
    error: jest.fn(),
  }
}

describe("trackGlobalLogs", () => {
  const originalLog = console.log
  const originalWarn = console.warn
  const originalDebug = console.debug

  let baseLog: jest.Mock
  let baseWarn: jest.Mock
  let baseDebug: jest.Mock

  beforeEach(() => {
    baseLog = jest.fn()
    baseWarn = jest.fn()
    baseDebug = jest.fn()
    console.log = baseLog
    console.warn = baseWarn
    console.debug = baseDebug
  })

  afterEach(() => {
    console.log = originalLog
    console.warn = originalWarn
    console.debug = originalDebug
  })

  it("does not emit duplicate logs after repeated onConnect calls or reconnects", () => {
    const client = createMockClient()
    const plugin = trackGlobalLogs()(client as any)

    plugin.onConnect()
    plugin.onConnect()
    plugin.onDisconnect?.()
    plugin.onConnect()

    console.log("hello", 123)
    console.warn("careful")
    console.debug("detail")

    expect(client.log).toHaveBeenCalledTimes(1)
    expect(client.log).toHaveBeenCalledWith("hello", 123)
    expect(client.warn).toHaveBeenCalledTimes(1)
    expect(client.warn).toHaveBeenCalledWith("careful")
    expect(client.debug).toHaveBeenCalledTimes(1)
    expect(client.debug).toHaveBeenCalledWith("detail")
    expect(baseLog).toHaveBeenCalledTimes(1)
    expect(baseWarn).toHaveBeenCalledTimes(1)
    expect(baseDebug).toHaveBeenCalledTimes(1)

    plugin.onDisconnect?.()
  })

  it("restores original console methods on disconnect and stops forwarding when wrapped by a third party", () => {
    const client = createMockClient()
    const plugin = trackGlobalLogs()(client as any)

    plugin.onConnect()
    plugin.onDisconnect?.()

    expect(console.log).toBe(baseLog)
    expect(console.warn).toBe(baseWarn)
    expect(console.debug).toBe(baseDebug)

    console.log("after disconnect")
    expect(client.log).not.toHaveBeenCalled()

    // Third-party wrapper installed on top of Reactotron
    plugin.onConnect()
    const tronLog = console.log
    const thirdPartyLog = jest.fn((...args: any[]) => tronLog(...args))
    console.log = thirdPartyLog

    plugin.onDisconnect?.()
    // Must not clobber the third-party wrapper, but must stop forwarding to Reactotron
    expect(console.log).toBe(thirdPartyLog)
    console.log("via third party")
    expect(thirdPartyLog).toHaveBeenCalledWith("via third party")
    expect(baseLog).toHaveBeenCalledWith("via third party")
    expect(client.log).not.toHaveBeenCalled()
  })

  it("preserves extra arguments for console.warn and console.debug", () => {
    const client = createMockClient()
    const plugin = trackGlobalLogs()(client as any)

    plugin.onConnect()

    console.warn("failed:", { code: 500 }, "retrying")
    console.debug("state:", { count: 1 })
    console.warn("single")
    console.debug("single")

    expect(client.warn).toHaveBeenNthCalledWith(1, ["failed:", { code: 500 }, "retrying"])
    expect(client.debug).toHaveBeenNthCalledWith(1, ["state:", { count: 1 }])
    expect(client.warn).toHaveBeenNthCalledWith(2, "single")
    expect(client.debug).toHaveBeenNthCalledWith(2, "single")

    plugin.onDisconnect?.()
  })
})

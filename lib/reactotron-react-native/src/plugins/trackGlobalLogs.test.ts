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

  it("does not emit duplicate logs after repeated onConnect calls", () => {
    const client = createMockClient()
    const plugin = trackGlobalLogs()(client as any)

    plugin.onConnect()
    plugin.onConnect()

    console.log("hello", 123)
    console.warn("careful")
    console.debug("detail")

    expect(client.log).toHaveBeenCalledTimes(1)
    expect(client.log).toHaveBeenCalledWith("hello", 123)
    expect(client.warn).toHaveBeenCalledTimes(1)
    expect(client.debug).toHaveBeenCalledTimes(1)
    expect(baseLog).toHaveBeenCalledTimes(1)
    expect(baseWarn).toHaveBeenCalledTimes(1)
    expect(baseDebug).toHaveBeenCalledTimes(1)
  })
})

import LogBox from "react-native/Libraries/LogBox/LogBox"
import trackGlobalErrors from "./trackGlobalErrors"

jest.mock(
  "react-native/Libraries/LogBox/LogBox",
  () => ({ __esModule: true, default: { addException: jest.fn() } }),
  { virtual: true }
)
jest.mock(
  "react-native/Libraries/Core/Devtools/parseErrorStack",
  () => ({
    __esModule: true,
    default: jest.fn(() => [{ file: "App.tsx", methodName: "boom", lineNumber: 10 }]),
  }),
  { virtual: true }
)
jest.mock(
  "react-native/Libraries/Core/Devtools/symbolicateStackTrace",
  () => ({
    __esModule: true,
    default: jest.fn(async (stack: any) => ({ stack })),
  }),
  { virtual: true }
)

const mockLogBox = LogBox as unknown as { addException: jest.Mock }

function createMockClient() {
  return {
    log: jest.fn(),
    logImportant: jest.fn(),
    debug: jest.fn(),
    warn: jest.fn(),
    error: jest.fn(),
  }
}

const flushPromises = () => new Promise((resolve) => setTimeout(resolve, 0))

describe("trackGlobalErrors", () => {
  const baseAddException = mockLogBox.addException

  beforeEach(() => {
    baseAddException.mockClear()
    mockLogBox.addException = baseAddException
  })

  it("does not emit duplicate errors after repeated onConnect calls or reconnects", async () => {
    const client = createMockClient()
    const plugin = trackGlobalErrors()(client as any)

    plugin.onConnect()
    plugin.onConnect()
    plugin.onDisconnect?.()
    plugin.onConnect()

    mockLogBox.addException({ message: "Boom", stack: [] } as any)
    await flushPromises()

    expect(baseAddException).toHaveBeenCalledTimes(1)
    expect(client.error).toHaveBeenCalledTimes(1)
    expect(client.error).toHaveBeenCalledWith("Boom", [
      { fileName: "App.tsx", functionName: "boom", lineNumber: 10 },
    ])

    plugin.onDisconnect?.()
  })

  it("restores LogBox.addException on disconnect and stops forwarding when wrapped by a third party", async () => {
    const client = createMockClient()
    const plugin = trackGlobalErrors()(client as any)

    plugin.onConnect()
    plugin.onDisconnect?.()

    expect(mockLogBox.addException).toBe(baseAddException)
    mockLogBox.addException({ message: "After disconnect", stack: [] } as any)
    await flushPromises()
    expect(client.error).not.toHaveBeenCalled()

    // Third-party wrapper installed on top of Reactotron
    plugin.onConnect()
    const tronAddException = mockLogBox.addException
    const thirdPartyAddException = jest.fn((err: any) => tronAddException(err))
    mockLogBox.addException = thirdPartyAddException

    plugin.onDisconnect?.()
    expect(mockLogBox.addException).toBe(thirdPartyAddException)
    mockLogBox.addException({ message: "Via third party", stack: [] } as any)
    await flushPromises()
    expect(thirdPartyAddException).toHaveBeenCalledTimes(1)
    expect(baseAddException).toHaveBeenCalledTimes(2)
    expect(client.error).not.toHaveBeenCalled()
  })
})

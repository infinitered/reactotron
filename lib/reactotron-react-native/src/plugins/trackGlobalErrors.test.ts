import LogBox from "react-native/Libraries/LogBox/LogBox"
import parseErrorStack from "react-native/Libraries/Core/Devtools/parseErrorStack"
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
const mockParseErrorStack = parseErrorStack as unknown as jest.Mock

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

  it("does not emit duplicate errors after repeated onConnect calls", async () => {
    const client = createMockClient()
    const plugin = trackGlobalErrors()(client as any)

    plugin.onConnect()
    plugin.onConnect()

    mockLogBox.addException({ message: "Boom", stack: [] } as any)
    await flushPromises()

    expect(baseAddException).toHaveBeenCalledTimes(1)
    expect(client.error).toHaveBeenCalledTimes(1)
    expect(client.error).toHaveBeenCalledWith("Boom", [
      { fileName: "App.tsx", functionName: "boom", lineNumber: 10 },
    ])
  })

  describe("reportError", () => {
    const frames = [{ fileName: "App.tsx", functionName: "boom", lineNumber: 10 }]
    const throwingGetter = (key: string, target: object = {}) =>
      Object.defineProperty(target, key, {
        enumerable: true,
        get: () => {
          throw new Error("unreadable")
        },
      })

    beforeEach(() => mockParseErrorStack.mockClear())

    it.each([
      ["a string", "offline", "offline"],
      ["null", null, "null"],
      ["undefined", undefined, "undefined"],
      ["a symbol", Symbol("offline"), "Symbol(offline)"],
      ["an object", { code: 500 }, '{"code":500}'],
      ["a message that is not a string", { message: 42 }, '{"message":42}'],
      ["an Error without a message", Object.assign(new Error(), { message: undefined }), "Error"],
      ["a null-prototype object", Object.assign(Object.create(null), { a: 1 }), '{"a":1}'],
      ["a throwing getter", throwingGetter("message"), "[object Object]"],
      [
        "a null-prototype object with a throwing getter",
        throwingGetter("message", Object.create(null)),
        "Unable to read the reported value",
      ],
    ])("uses the value as the message for %s", async (_name, value, message) => {
      const client = createMockClient()

      trackGlobalErrors()(client as any).features.reportError(value)
      await flushPromises()

      expect(client.error.mock.calls).toEqual([[message, frames]])
    })

    it.each([
      ["an Error", new Error("Boom"), "Boom"],
      ["an Error with an empty message", new Error(""), ""],
      [
        "an object without a message",
        { code: 1, stack: "at boom" },
        '{"code":1,"stack":"at boom"}',
      ],
    ])("keeps the stack of %s", async (_name, value, message) => {
      const client = createMockClient()

      trackGlobalErrors()(client as any).features.reportError(value)
      await flushPromises()

      expect(mockParseErrorStack).toHaveBeenCalledWith(value.stack)
      expect(client.error.mock.calls).toEqual([[message, frames]])
    })

    it("ignores a stack that can't be parsed when there is no message", async () => {
      const client = createMockClient()

      trackGlobalErrors()(client as any).features.reportError({ stack: 5 })
      await flushPromises()

      expect(mockParseErrorStack).toHaveBeenCalledWith(undefined)
      expect(client.error.mock.calls).toEqual([['{"stack":5}', frames]])
    })
  })
})

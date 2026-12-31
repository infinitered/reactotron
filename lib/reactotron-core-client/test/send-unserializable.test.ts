import WebSocket from "ws"
import { createClient, corePlugins } from "../src/reactotron-core-client"

const broken = [
  [
    "a getter that throws",
    {
      get value() {
        throw new Error("boom")
      },
    },
  ],
  [
    "a toJSON that throws",
    {
      toJSON() {
        throw new Error("boom")
      },
    },
  ],
] as const

test.each(broken)("logging %s doesn't throw into the app", (_name, value) => {
  const consoleLog = jest.spyOn(console, "log").mockImplementation(() => {})
  const client: any = createClient({
    createSocket: (url) => new WebSocket(url),
    plugins: corePlugins,
  })

  expect(() => client.log(value)).not.toThrow()

  expect(consoleLog).toHaveBeenCalledWith(expect.stringContaining("could not serialize"))
  expect(client.sendQueue).toEqual([])
  consoleLog.mockRestore()
})

// React Native forwards `console.log` to Reactotron, so the warning comes straight back to `send`.
test("a failure whose error can't be serialized either warns once", () => {
  const client: any = createClient({
    createSocket: (url) => new WebSocket(url),
    plugins: corePlugins,
  })
  const hostile = {}
  Object.defineProperty(hostile, "value", {
    enumerable: true,
    get() {
      throw Object.assign(new Error("boom"), { context: hostile })
    },
  })
  let warnings = 0
  const consoleLog = jest.spyOn(console, "log").mockImplementation((...args) => {
    if (++warnings < 100) client.log(args)
  })

  expect(() => client.log(hostile)).not.toThrow()

  expect(warnings).toBe(1)
  consoleLog.mockRestore()
})

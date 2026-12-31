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

  expect(consoleLog).toHaveBeenCalledWith(
    expect.stringContaining("could not serialize"),
    expect.any(Error)
  )
  expect(client.sendQueue).toEqual([])
  consoleLog.mockRestore()
})

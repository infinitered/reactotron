import type { ReactotronCore } from "reactotron-core-client"
import asyncStorage, { type AsyncStorageOptions } from "./asyncStorage"

function setup(ignore: AsyncStorageOptions["ignore"]) {
  const setItem = jest.fn()
  const multiSet = jest.fn()
  const storage = { setItem, multiSet }
  const send = jest.fn()

  asyncStorage({ ignore })({ asyncStorageHandler: storage, send } as unknown as ReactotronCore)

  return { storage, setItem, multiSet, send }
}

describe("asyncStorage ignore patterns", () => {
  it("checks every pattern and matches strings exactly", async () => {
    const { storage, setItem, send } = setup(["secret", /^debug_/, "temp"])

    await storage.setItem("secret", "hidden")
    await storage.setItem("debug_token", "hidden")
    await storage.setItem("temp", "hidden")
    await storage.setItem("temp_count", "visible")

    expect(setItem).toHaveBeenCalledTimes(4)
    expect(send).toHaveBeenCalledTimes(1)
    expect(send).toHaveBeenCalledWith("asyncStorage.mutation", {
      action: "setItem",
      data: { key: "temp_count", value: "visible" },
    })
  })

  it("filters each key in a batch before sending it to Reactotron", async () => {
    const { storage, multiSet, send } = setup(["secret", /^debug_/, "temp"])
    const pairs = [
      ["debug_token", "hidden"],
      ["temp_count", "visible"],
      ["temp", "hidden"],
    ]

    await storage.multiSet(pairs)

    expect(multiSet).toHaveBeenCalledWith(pairs, undefined)
    expect(send).toHaveBeenCalledTimes(1)
    expect(send).toHaveBeenCalledWith("asyncStorage.mutation", {
      action: "multiSet",
      data: { pairs: [["temp_count", "visible"]] },
    })
  })

  it.each(["g", "y"])("matches each key independently with the %s flag", async (flag) => {
    const pattern = new RegExp("^secret_", flag)
    pattern.lastIndex = 2
    const { storage, setItem, send } = setup([pattern])

    await storage.setItem("secret_first", "hidden")
    await storage.setItem("secret_second", "hidden")

    expect(setItem).toHaveBeenCalledTimes(2)
    expect(send).not.toHaveBeenCalled()
    expect(pattern.lastIndex).toBe(2)
  })
})

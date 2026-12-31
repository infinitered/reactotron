import { getSnapshot } from "mobx-state-tree"
import { TestUserModel, commandMetadataFixture, createMstPlugin } from "./fixtures"
import type { Command } from "reactotron-core-contract"

const STATE = { age: 1, name: "i" }
const INBOUND = {
  ...commandMetadataFixture,
  type: "state.restore.request",
  payload: { state: STATE },
} satisfies Command<"state.restore.request">

describe("restore", () => {
  it("restores the snapshot without reporting it as an action", () => {
    const { track, plugin, reactotron } = createMstPlugin()
    const user = TestUserModel.create()
    track(user)
    plugin.onCommand(INBOUND)
    expect(getSnapshot(user)).toEqual(STATE)
    expect(reactotron.send).not.toHaveBeenCalled()
  })

  it("won't die if we're not tracking nodes", () => {
    const { plugin } = createMstPlugin()
    expect(() => plugin.onCommand(INBOUND)).not.toThrow()
  })

  it("keeps tracking actions after a failed restore", () => {
    const { track, plugin, reactotron } = createMstPlugin()
    const user = TestUserModel.create()
    track(user)

    const badRestore = {
      ...INBOUND,
      payload: { state: { ...STATE, age: "not-a-number" } },
    } satisfies Command<"state.restore.request">

    expect(() => plugin.onCommand(badRestore)).toThrow("/age")

    user.setAge(42)

    expect(reactotron.send).toHaveBeenCalledWith(
      "state.action.complete",
      expect.objectContaining({
        action: expect.objectContaining({ name: "setAge", args: [42] }),
      })
    )
  })
})

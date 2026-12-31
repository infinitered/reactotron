import type { ISerializedActionCall } from "mobx-state-tree"
import type { Command } from "reactotron-core-contract"
import { TestUserModel, commandMetadataFixture, createMstPlugin } from "./fixtures"

function createAction(action: ISerializedActionCall) {
  return {
    ...commandMetadataFixture,
    type: "state.action.dispatch",
    payload: { action },
  } satisfies Command<"state.action.dispatch">
}

describe("dispatch-action", () => {
  it("responds with current state", () => {
    const { track, plugin } = createMstPlugin()
    const user = TestUserModel.create()
    const action = createAction({ name: "setAge", path: "", args: [900] })
    track(user)
    plugin.onCommand(action)

    expect(user.age).toEqual(900)
  })

  it("applies all actions in order", () => {
    const { track, plugin, reactotron } = createMstPlugin()
    const user = TestUserModel.create()
    const actions: ISerializedActionCall[] = [
      { name: "setAge", path: "", args: [42] },
      { name: "setAge", path: "", args: [900] },
    ]
    track(user)
    plugin.onCommand({
      ...commandMetadataFixture,
      type: "state.action.dispatch",
      payload: { action: actions },
    })

    expect(reactotron.send.mock.calls.map(([, payload]) => payload.action)).toEqual(actions)
    expect(user.age).toEqual(900)
  })

  it("won't die if we're not tracking nodes", () => {
    const { plugin } = createMstPlugin()
    const action = createAction({ name: "setAge", path: "", args: [] })

    expect(() => plugin.onCommand(action)).not.toThrow()
  })

  it("won't die if we target a wrong path", () => {
    const { track, plugin } = createMstPlugin()
    const user = TestUserModel.create()
    const action = createAction({ name: "setLoL", path: "", args: [] })
    track(user)

    expect(() => plugin.onCommand(action)).not.toThrow()
  })

  it.each([
    ["a null action", null],
    ["an array containing null", [null]],
    ["an array with a valid action and null", [{ name: "setAge", path: "", args: [900] }, null]],
  ])("won't die on %s", (_label, action) => {
    const { track, plugin } = createMstPlugin()
    const user = TestUserModel.create()
    track(user)

    expect(() =>
      plugin.onCommand({
        ...commandMetadataFixture,
        type: "state.action.dispatch",
        payload: { action },
      })
    ).not.toThrow()
    expect(user.age).toEqual(100)
  })
})

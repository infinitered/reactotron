import type { Difference } from "microdiff"
import type { ReactotronCore } from "reactotron-core-client"

export default function createSendAction<Client extends ReactotronCore = ReactotronCore>(
  reactotron: Client
) {
  return (
    action: { type: string | symbol },
    ms: number,
    important = false,
    diff?: Difference[]
  ) => {
    // let's call the type, name because that's "generic" name in Reactotron
    let { type: name } = action

    // convert from symbol to type if necessary
    if (typeof name === "symbol") {
      name = name
        .toString()
        .replace(/^Symbol\(/, "")
        .replace(/\)$/, "")
    }

    // off ya go!
    reactotron.send("state.action.complete", { name, action, ms, diff }, important)
  }
}

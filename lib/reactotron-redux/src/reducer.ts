import type { Reducer } from "redux"

export const DEFAULT_REPLACER_TYPE = "REACTOTRON_RESTORE_STATE"

export default function reactotronReducer<State>(
  rootReducer: Reducer<State>,
  actionName = DEFAULT_REPLACER_TYPE
) {
  // return this reducer
  return (state: State | undefined, action: { type: string; state?: State }) => {
    // is this action the one we're waiting for?  if so, use the state it passed
    const whichState = action.type === actionName ? action.state : state
    return rootReducer(whichState, action)
  }
}

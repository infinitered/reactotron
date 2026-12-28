import type { ReactotronCore, Plugin } from "reactotron-core-client"
import type { AsyncStorageStatic } from "@react-native-async-storage/async-storage"
export interface AsyncStorageOptions {
  ignore?: (string | RegExp)[]
}

const PLUGIN_DEFAULTS: Required<AsyncStorageOptions> = {
  ignore: [],
}

function shouldIgnore(key: string, ignore: NonNullable<AsyncStorageOptions["ignore"]>) {
  return ignore.some((pattern) => {
    if (typeof pattern === "string") {
      return key === pattern
    }
    if (pattern instanceof RegExp) {
      const matcher = pattern.global || pattern.sticky ? new RegExp(pattern) : pattern
      return matcher.test(key)
    }
    return false
  })
}

const asyncStorage = (options?: AsyncStorageOptions) => (reactotron: ReactotronCore) => {
  // setup configuration
  const config = Object.assign({}, PLUGIN_DEFAULTS, options || {})
  const ignore = config.ignore || PLUGIN_DEFAULTS.ignore

  const client = reactotron as ReactotronCore & { asyncStorageHandler?: AsyncStorageStatic }
  let swizzSetItem: AsyncStorageStatic["setItem"]
  let swizzRemoveItem: AsyncStorageStatic["removeItem"]
  let swizzMergeItem: AsyncStorageStatic["mergeItem"]
  let swizzClear: AsyncStorageStatic["clear"]
  let swizzMultiSet: AsyncStorageStatic["multiSet"]
  let swizzMultiRemove: AsyncStorageStatic["multiRemove"]
  let swizzMultiMerge: AsyncStorageStatic["multiMerge"]
  let isSwizzled = false

  const sendToReactotron = (action: string, data?: any) => {
    reactotron.send("asyncStorage.mutation", { action, data })
  }

  const setItem: AsyncStorageStatic["setItem"] = async (key, value, callback) => {
    try {
      if (!shouldIgnore(key, ignore)) {
        sendToReactotron("setItem", { key, value })
      }
    } catch (e) {}
    return swizzSetItem(key, value, callback)
  }

  const removeItem: AsyncStorageStatic["removeItem"] = async (key, callback) => {
    try {
      if (!shouldIgnore(key, ignore)) {
        sendToReactotron("removeItem", { key })
      }
    } catch (e) {}
    return swizzRemoveItem(key, callback)
  }

  const mergeItem: AsyncStorageStatic["mergeItem"] = async (key, value, callback) => {
    try {
      if (!shouldIgnore(key, ignore)) {
        sendToReactotron("mergeItem", { key, value })
      }
    } catch (e) {}
    return swizzMergeItem(key, value, callback)
  }

  const clear: AsyncStorageStatic["clear"] = async (callback) => {
    try {
      sendToReactotron("clear")
    } catch (e) {}
    return swizzClear(callback)
  }

  const multiSet: AsyncStorageStatic["multiSet"] = async (pairs, callback) => {
    try {
      const shippablePairs = (pairs || []).filter(
        (pair) => pair && pair[0] && !shouldIgnore(pair[0], ignore)
      )
      if (shippablePairs.length > 0) {
        sendToReactotron("multiSet", { pairs: shippablePairs })
      }
    } catch (e) {}
    return swizzMultiSet(pairs, callback)
  }

  const multiRemove: AsyncStorageStatic["multiRemove"] = async (keys, callback) => {
    try {
      const shippableKeys = (keys || []).filter((key) => !shouldIgnore(key, ignore))
      if (shippableKeys.length > 0) {
        sendToReactotron("multiRemove", { keys: shippableKeys })
      }
    } catch (e) {}
    return swizzMultiRemove(keys, callback)
  }

  const multiMerge: AsyncStorageStatic["multiMerge"] = async (pairs, callback) => {
    try {
      const shippablePairs = (pairs || []).filter(
        (pair) => pair && pair[0] && !shouldIgnore(pair[0], ignore)
      )
      if (shippablePairs.length > 0) {
        sendToReactotron("multiMerge", { pairs: shippablePairs })
      }
    } catch (e) {}
    return swizzMultiMerge(pairs, callback)
  }

  /**
   * Hijacks the AsyncStorage API.
   */
  const trackAsyncStorage = () => {
    if (isSwizzled) return

    swizzSetItem = client.asyncStorageHandler.setItem
    client.asyncStorageHandler.setItem = setItem

    swizzRemoveItem = client.asyncStorageHandler.removeItem
    client.asyncStorageHandler.removeItem = removeItem

    swizzMergeItem = client.asyncStorageHandler.mergeItem
    client.asyncStorageHandler.mergeItem = mergeItem

    swizzClear = client.asyncStorageHandler.clear
    client.asyncStorageHandler.clear = clear

    swizzMultiSet = client.asyncStorageHandler.multiSet
    client.asyncStorageHandler.multiSet = multiSet

    swizzMultiRemove = client.asyncStorageHandler.multiRemove
    client.asyncStorageHandler.multiRemove = multiRemove

    swizzMultiMerge = client.asyncStorageHandler.multiMerge
    client.asyncStorageHandler.multiMerge = multiMerge

    isSwizzled = true
  }

  const untrackAsyncStorage = () => {
    if (!isSwizzled) return

    client.asyncStorageHandler.setItem = swizzSetItem
    client.asyncStorageHandler.removeItem = swizzRemoveItem
    client.asyncStorageHandler.mergeItem = swizzMergeItem
    client.asyncStorageHandler.clear = swizzClear
    client.asyncStorageHandler.multiSet = swizzMultiSet
    client.asyncStorageHandler.multiRemove = swizzMultiRemove
    client.asyncStorageHandler.multiMerge = swizzMultiMerge

    isSwizzled = false
  }

  if (client.asyncStorageHandler) {
    trackAsyncStorage()
  }

  return {
    features: {
      trackAsyncStorage,
      untrackAsyncStorage,
    },
  } satisfies Plugin<ReactotronCore>
}

export default asyncStorage

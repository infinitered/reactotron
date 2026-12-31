import { type MMKV } from "react-native-mmkv"
import type { ReactotronCore } from "reactotron-core-client"

export interface MmkvPluginConfig {
  /**
   * MMKV storage instance
   * @example
   * import { MMKV } from "react-native-mmkv"
   * const storage = new MMKV()
   */
  storage: MMKV
  /** Storage keys you want to ignore */
  ignore?: Array<string>
}

type SetValue = Parameters<MMKV["set"]>[1] | ArrayBuffer | Uint8Array
type Subscriber = (key: string, value?: SetValue) => void

const observers = new WeakMap<MMKV, ReturnType<typeof observeStorage>>()

/**
 * Formats a value captured from `storage.set` for display.
 * Strings, numbers and booleans pass through so they keep their real JS type;
 * binary data is summarized instead of dumped into the payload.
 */
function formatSetValue(value: SetValue) {
  if (value instanceof ArrayBuffer) {
    return `<ArrayBuffer (${value.byteLength} bytes)>`
  }
  if (ArrayBuffer.isView(value)) {
    return `<${value.constructor?.name || "TypedArray"} (${value.byteLength} bytes)>`
  }
  return value
}

// Only patch data properties. Assigning through an inherited setter can
// change its backing state even when deleting the wrapper succeeds.
function wrapSet(storage: MMKV, wrap: (original: MMKV["set"]) => MMKV["set"]) {
  try {
    let owner: object | null = storage
    while (owner) {
      const descriptor = Object.getOwnPropertyDescriptor(owner, "set")
      if (!descriptor) {
        owner = Object.getPrototypeOf(owner)
        continue
      }
      if (typeof descriptor.value !== "function") break
      if (owner === storage && !descriptor.writable) break

      const wrapped = wrap(descriptor.value)
      if (owner === storage) {
        storage.set = wrapped
      } else {
        // Nitro defines read-only prototype methods that assignment can't shadow.
        Object.defineProperty(storage, "set", { ...descriptor, value: wrapped, configurable: true })
      }
      return () => {
        try {
          if (Object.getOwnPropertyDescriptor(storage, "set")?.value !== wrapped) return
          if (owner === storage) storage.set = descriptor.value
          else Reflect.deleteProperty(storage, "set")
        } catch {
          // The app may have frozen storage since connecting.
        }
      }
    }
  } catch {
    // Some native objects reject property inspection or assignment.
  }
  return undefined
}

function observeStorage(storage: MMKV) {
  const subscribers = new Set<Subscriber>()
  const delayed = new Map<string, number>()
  let pending: { key: string; value: SetValue } | undefined

  function publishWrite(key: string, value: SetValue) {
    pending = undefined
    subscribers.forEach((notify) => notify(key, value))
  }

  const listener = storage.addOnValueChangedListener((key) => {
    if (pending?.key === key) {
      publishWrite(key, pending.value)
      return
    }

    const count = delayed.get(key)
    if (count) {
      if (count === 1) delayed.delete(key)
      else delayed.set(key, count - 1)
      return
    }
    subscribers.forEach((notify) => notify(key))
  })

  const restore = wrapSet(storage, (original) => {
    return function (this: MMKV, key, value) {
      if (!subscribers.size) return original.call(this, key, value)
      const previous = pending
      pending = { key, value }
      try {
        const result = original.call(this, key, value)
        // Nitro can deliver the notification after set returns. Log the
        // successful write now and skip its echo without retaining the value.
        if (pending) {
          delayed.set(key, (delayed.get(key) ?? 0) + 1)
          publishWrite(key, value)
        }
        return result
      } finally {
        pending = previous
      }
    }
  })

  return {
    subscribers,
    stop() {
      observers.delete(storage)
      delayed.clear()
      restore?.()
      listener.remove()
    },
  }
}

/**
 * Reactotron plugin to log MMKV storage changes
 *
 * @example
 * import { MMKV } from 'react-native-mmkv'
 * import type { ReactotronReactNative } from 'reactotron-react-native'
 * // create your storage instance
 * const storage = new MMKV()
 *
 * // pass your instance to the plugin
 * Reactotron.use(mmkvPlugin<ReactotronReactNative>({ storage }))
 */
export default function mmkvPlugin<Client extends ReactotronCore = ReactotronCore>(
  config: MmkvPluginConfig
) {
  /** This gives us the ability to ignore specific writes for less noise */
  const ignore = config.ignore ?? []

  const { storage } = config
  return (reactotron: Client) => {
    const notify: Subscriber = (key, captured) => {
      if (ignore.includes(key)) return

      let value = captured
      let deleted = false
      if (value === undefined) {
        try {
          deleted = !storage.contains(key)
          if (!deleted) value = storage.getString(key)
        } catch {
          // Native reads can fail for values that cannot be decoded as strings.
        }
      }

      if (deleted) {
        reactotron.display({
          name: "MMKV",
          value: { key, deleted: true },
          preview: `Deleted "${key}"`,
          important: true,
        })
        return
      }

      const formatted = value === undefined ? null : formatSetValue(value)
      reactotron.display({
        name: "MMKV",
        value: { key, value: formatted },
        preview:
          formatted === null
            ? `Updated "${key}" (non-string value)`
            : `Set "${key}" to ${formatted}`,
        important: true,
      })
    }

    return {
      onConnect() {
        let observer = observers.get(storage)
        if (!observer) {
          observer = observeStorage(storage)
          observers.set(storage, observer)
        }
        observer.subscribers.add(notify)
      },
      onDisconnect() {
        const observer = observers.get(storage)
        if (!observer?.subscribers.delete(notify)) return
        if (!observer.subscribers.size) observer.stop()
      },
    }
  }
}

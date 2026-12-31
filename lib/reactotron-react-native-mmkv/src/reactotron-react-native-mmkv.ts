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

interface Listener {
  remove: () => void
}

/**
 * Formats a value captured from `storage.set` for display.
 * Strings, numbers and booleans pass through so they keep their real JS type;
 * binary data is summarized instead of dumped into the payload.
 */
function formatSetValue(value: unknown) {
  if (value instanceof ArrayBuffer) {
    return `<ArrayBuffer (${value.byteLength} bytes)>`
  }
  if (ArrayBuffer.isView(value)) {
    return `<${value.constructor?.name || "TypedArray"} (${value.byteLength} bytes)>`
  }
  return value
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

  return (reactotron: Client) => {
    let listener: Listener | undefined
    let originalSet: MMKV["set"] | undefined
    let wrappedSet: MMKV["set"] | undefined
    let hadOwnSet = false
    let pendingSet: { key: string; value: unknown } | undefined

    return {
      onConnect() {
        // already connected — don't stack listeners or wrap `set` twice
        if (listener) return

        listener = config.storage.addOnValueChangedListener((key) => {
          if (ignore.includes(key)) return

          if (pendingSet && pendingSet.key === key) {
            const formattedValue = formatSetValue(pendingSet.value)
            reactotron.display({
              name: "MMKV",
              value: { key, value: formattedValue },
              preview: `Set "${key}" to ${formattedValue}`,
              important: true,
            })
            return
          }

          if (!config.storage.contains(key)) {
            reactotron.display({
              name: "MMKV",
              value: { key, deleted: true },
              preview: `Deleted "${key}"`,
              important: true,
            })
            return
          }

          const stringValue = config.storage.getString(key)
          if (stringValue !== undefined) {
            reactotron.display({
              name: "MMKV",
              value: { key, value: stringValue },
              preview: `Set "${key}" to ${stringValue}`,
              important: true,
            })
          } else {
            reactotron.display({
              name: "MMKV",
              value: { key, value: undefined },
              preview: `Updated "${key}" (non-string value)`,
              important: true,
            })
          }
        })

        // wrap `set` so we can log the real value type (numbers, booleans,
        // buffers) instead of only what `getString` can read back. MMKV v4
        // Nitro HostObjects may have a non-writable `set`, so bail quietly.
        if (typeof config.storage.set === "function") {
          const orig = config.storage.set
          const own = Object.prototype.hasOwnProperty.call(config.storage, "set")
          const nextSet: MMKV["set"] = function (this: MMKV, key, value) {
            const prevPending = pendingSet
            pendingSet = { key, value }
            try {
              return orig.call(this, key, value)
            } finally {
              pendingSet = prevPending
            }
          }
          try {
            config.storage.set = nextSet
            if (config.storage.set === nextSet) {
              originalSet = orig
              wrappedSet = nextSet
              hadOwnSet = own
            }
          } catch {}
        }
      },
      onDisconnect() {
        listener?.remove()
        listener = undefined

        if (originalSet && config.storage.set === wrappedSet) {
          try {
            if (hadOwnSet) {
              config.storage.set = originalSet
            } else {
              delete (config.storage as any).set
            }
          } catch {}
        }
        originalSet = undefined
        wrappedSet = undefined
        hadOwnSet = false
      },
    }
  }
}

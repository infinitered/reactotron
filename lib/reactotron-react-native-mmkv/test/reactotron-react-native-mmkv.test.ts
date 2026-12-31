import mmkvPlugin from "../src/reactotron-react-native-mmkv"
import type { MMKV } from "react-native-mmkv"
import type { ReactotronCore } from "reactotron-core-client"

type StoredValue =
  | { type: "string"; value: string }
  | { type: "number"; value: number }
  | { type: "boolean"; value: boolean }
  | { type: "buffer"; value: Uint8Array | ArrayBuffer }

/**
 * In-memory MMKV stand-in. `set`/`delete` fire registered
 * `addOnValueChangedListener` callbacks synchronously, like the real thing.
 */
class MockMMKV {
  data = new Map<string, StoredValue>()
  listenerSet = new Set<(key: string) => void>()
  throwingKeys = new Set<string>()

  set(key: string, value: boolean | string | number | Uint8Array | ArrayBuffer) {
    if (this.throwingKeys.has(key)) {
      throw new Error(`native set failed for "${key}"`)
    }
    const type =
      typeof value === "string"
        ? "string"
        : typeof value === "number"
          ? "number"
          : typeof value === "boolean"
            ? "boolean"
            : "buffer"
    this.data.set(key, { type, value } as StoredValue)
    this.emit(key)
  }

  delete(key: string) {
    this.data.delete(key)
    this.emit(key)
  }

  contains(key: string) {
    return this.data.has(key)
  }

  getString(key: string) {
    const entry = this.data.get(key)
    return entry?.type === "string" ? entry.value : undefined
  }

  addOnValueChangedListener(onValueChanged: (key: string) => void) {
    this.listenerSet.add(onValueChanged)
    return { remove: () => this.listenerSet.delete(onValueChanged) }
  }

  emit(key: string) {
    for (const cb of [...this.listenerSet]) {
      cb(key)
    }
  }

  /** Simulate a write from native code / outside the JS `set` wrapper. */
  nativeWrite(key: string, entry: StoredValue) {
    this.data.set(key, entry)
    this.emit(key)
  }
}

function createPlugin(storage: MockMMKV, ignore?: string[]) {
  const reactotron = { display: jest.fn() }
  const plugin = mmkvPlugin({ storage: storage as unknown as MMKV, ignore })(
    reactotron as unknown as ReactotronCore
  )
  return { reactotron, plugin }
}

describe("reactotron-react-native-mmkv", () => {
  let storage: MockMMKV

  beforeEach(() => {
    storage = new MockMMKV()
  })

  describe("storage.set logging", () => {
    it.each([
      ["a string", "theme", "dark", "dark", 'Set "theme" to dark'],
      ["a number", "count", 42, 42, 'Set "count" to 42'],
      ["zero", "count", 0, 0, 'Set "count" to 0'],
      ["a boolean", "enabled", true, true, 'Set "enabled" to true'],
      ["false", "enabled", false, false, 'Set "enabled" to false'],
      [
        "a Uint8Array",
        "blob",
        new Uint8Array([1, 2, 3]),
        "<Uint8Array (3 bytes)>",
        'Set "blob" to <Uint8Array (3 bytes)>',
      ],
      [
        "an ArrayBuffer",
        "buf",
        new ArrayBuffer(8),
        "<ArrayBuffer (8 bytes)>",
        'Set "buf" to <ArrayBuffer (8 bytes)>',
      ],
    ])("logs %s", (_label, key, rawValue, displayValue, preview) => {
      const { reactotron, plugin } = createPlugin(storage)
      plugin.onConnect()

      storage.set(key, rawValue as string)

      expect(reactotron.display).toHaveBeenCalledTimes(1)
      expect(reactotron.display).toHaveBeenCalledWith({
        name: "MMKV",
        value: { key, value: displayValue },
        preview,
        important: true,
      })
    })
  })

  describe("deletes", () => {
    it("logs a delete as a deletion", () => {
      const { reactotron, plugin } = createPlugin(storage)
      plugin.onConnect()

      storage.set("theme", "dark")
      reactotron.display.mockClear()

      storage.delete("theme")

      expect(reactotron.display).toHaveBeenCalledTimes(1)
      expect(reactotron.display).toHaveBeenCalledWith({
        name: "MMKV",
        value: { key: "theme", deleted: true },
        preview: 'Deleted "theme"',
        important: true,
      })
    })
  })

  describe("external/native writes", () => {
    it("logs a native string write via getString", () => {
      const { reactotron, plugin } = createPlugin(storage)
      plugin.onConnect()

      storage.nativeWrite("theme", { type: "string", value: "dark" })

      expect(reactotron.display).toHaveBeenCalledWith({
        name: "MMKV",
        value: { key: "theme", value: "dark" },
        preview: 'Set "theme" to dark',
        important: true,
      })
    })

    it.each([
      ["number", { type: "number", value: 42 } as StoredValue],
      ["boolean", { type: "boolean", value: true } as StoredValue],
      ["buffer", { type: "buffer", value: new Uint8Array([9]) } as StoredValue],
    ])("logs a native %s write as a non-string update", (_label, entry) => {
      const { reactotron, plugin } = createPlugin(storage)
      plugin.onConnect()

      storage.nativeWrite("secret", entry)

      expect(reactotron.display).toHaveBeenCalledWith({
        name: "MMKV",
        value: { key: "secret", value: undefined },
        preview: 'Updated "secret" (non-string value)',
        important: true,
      })
    })
  })

  describe("frozen / non-writable storage", () => {
    it("still logs strings, deletes, and non-string updates", () => {
      const { reactotron, plugin } = createPlugin(storage)
      Object.freeze(storage)

      expect(() => plugin.onConnect()).not.toThrow()

      storage.set("theme", "dark")
      expect(reactotron.display).toHaveBeenCalledWith({
        name: "MMKV",
        value: { key: "theme", value: "dark" },
        preview: 'Set "theme" to dark',
        important: true,
      })

      storage.set("count", 42)
      expect(reactotron.display).toHaveBeenCalledWith({
        name: "MMKV",
        value: { key: "count", value: undefined },
        preview: 'Updated "count" (non-string value)',
        important: true,
      })

      storage.delete("theme")
      expect(reactotron.display).toHaveBeenCalledWith({
        name: "MMKV",
        value: { key: "theme", deleted: true },
        preview: 'Deleted "theme"',
        important: true,
      })

      expect(() => plugin.onDisconnect()).not.toThrow()
      expect(storage.set).toBe(MockMMKV.prototype.set)
    })
  })

  describe("duplicate connects", () => {
    it("does not add duplicate listeners or double-wrap set", () => {
      const { reactotron, plugin } = createPlugin(storage)
      plugin.onConnect()
      const wrappedOnce = storage.set
      plugin.onConnect()
      plugin.onConnect()

      expect(storage.listenerSet.size).toBe(1)
      expect(storage.set).toBe(wrappedOnce)

      storage.set("theme", "dark")
      expect(reactotron.display).toHaveBeenCalledTimes(1)
    })
  })

  describe("onDisconnect", () => {
    it("removes the listener and restores a prototype-inherited set", () => {
      const { reactotron, plugin } = createPlugin(storage)
      plugin.onConnect()

      expect(Object.prototype.hasOwnProperty.call(storage, "set")).toBe(true)

      plugin.onDisconnect()

      expect(storage.listenerSet.size).toBe(0)
      expect(Object.prototype.hasOwnProperty.call(storage, "set")).toBe(false)
      expect(storage.set).toBe(MockMMKV.prototype.set)

      storage.set("theme", "dark")
      expect(reactotron.display).not.toHaveBeenCalled()
    })

    it("restores an own-property set", () => {
      const ownSet = jest.fn()
      Object.defineProperty(storage, "set", { value: ownSet, writable: true, configurable: true })

      const { plugin } = createPlugin(storage)
      plugin.onConnect()
      expect(storage.set).not.toBe(ownSet)

      plugin.onDisconnect()
      expect(storage.set).toBe(ownSet)
    })

    it("reconnects cleanly after disconnect", () => {
      const { reactotron, plugin } = createPlugin(storage)
      plugin.onConnect()
      plugin.onDisconnect()
      plugin.onConnect()

      expect(storage.listenerSet.size).toBe(1)

      storage.set("theme", "dark")
      expect(reactotron.display).toHaveBeenCalledTimes(1)
      expect(reactotron.display).toHaveBeenCalledWith({
        name: "MMKV",
        value: { key: "theme", value: "dark" },
        preview: 'Set "theme" to dark',
        important: true,
      })
    })
  })

  describe("ignore option", () => {
    it("skips sets and deletes for ignored keys", () => {
      const { reactotron, plugin } = createPlugin(storage, ["secret"])
      plugin.onConnect()

      storage.set("secret", "hunter2")
      storage.delete("secret")
      storage.set("theme", "dark")

      expect(reactotron.display).toHaveBeenCalledTimes(1)
      expect(reactotron.display).toHaveBeenCalledWith({
        name: "MMKV",
        value: { key: "theme", value: "dark" },
        preview: 'Set "theme" to dark',
        important: true,
      })
    })
  })

  describe("pendingSet edge cases", () => {
    it("handles re-entrant set inside a listener without stale state", () => {
      const { reactotron, plugin } = createPlugin(storage)
      plugin.onConnect()

      reactotron.display.mockImplementationOnce(() => {
        storage.set("nested", "inner")
      })

      storage.set("outer", 7)

      expect(reactotron.display).toHaveBeenCalledTimes(2)
      expect(reactotron.display).toHaveBeenNthCalledWith(1, {
        name: "MMKV",
        value: { key: "outer", value: 7 },
        preview: 'Set "outer" to 7',
        important: true,
      })
      expect(reactotron.display).toHaveBeenNthCalledWith(2, {
        name: "MMKV",
        value: { key: "nested", value: "inner" },
        preview: 'Set "nested" to inner',
        important: true,
      })

      reactotron.display.mockClear()
      // a stale pendingSet would mislabel this native non-string write
      storage.nativeWrite("outer", { type: "number", value: 8 })
      expect(reactotron.display).toHaveBeenCalledWith({
        name: "MMKV",
        value: { key: "outer", value: undefined },
        preview: 'Updated "outer" (non-string value)',
        important: true,
      })
    })

    it("does not leave stale pendingSet when set throws", () => {
      const { reactotron, plugin } = createPlugin(storage)
      plugin.onConnect()

      storage.throwingKeys.add("boom")
      expect(() => storage.set("boom", "x")).toThrow()

      // a stale pendingSet for the same key would mislabel this native write
      storage.nativeWrite("boom", { type: "number", value: 5 })
      expect(reactotron.display).toHaveBeenCalledWith({
        name: "MMKV",
        value: { key: "boom", value: undefined },
        preview: 'Updated "boom" (non-string value)',
        important: true,
      })
    })
  })
})

import mmkvPlugin from "../src"
import type { MMKV } from "react-native-mmkv"
import type { ReactotronCore } from "reactotron-core-client"

type StoredValue = Parameters<MMKV["set"]>[1] | Uint8Array | ArrayBuffer

/**
 * In-memory MMKV stand-in. `set`/`delete` fire registered
 * `addOnValueChangedListener` callbacks synchronously, like the real thing.
 */
class MockMMKV {
  data = new Map<string, StoredValue>()
  listenerSet = new Set<(key: string) => void>()
  throwingKeys = new Set<string>()

  set(key: string, value: StoredValue) {
    if (this.throwingKeys.has(key)) {
      throw new Error(`native set failed for "${key}"`)
    }
    this.nativeWrite(key, value)
  }

  delete(key: string) {
    this.data.delete(key)
    this.emit(key)
  }

  remove(key: string) {
    if (!this.data.delete(key)) return false
    this.emit(key)
    return true
  }

  clearAll() {
    const keys = Array.from(this.data.keys())
    this.data.clear()
    keys.forEach((key) => this.emit(key))
  }

  contains(key: string) {
    return this.data.has(key)
  }

  getString(key: string) {
    const entry = this.data.get(key)
    return typeof entry === "string" ? entry : undefined
  }

  addOnValueChangedListener(onValueChanged: (key: string) => void) {
    this.listenerSet.add(onValueChanged)
    return { remove: () => this.listenerSet.delete(onValueChanged) }
  }

  emit(key: string) {
    for (const cb of Array.from(this.listenerSet)) {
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
    it.each<[string, string, StoredValue, string | number | boolean, string]>([
      ["a string", "theme", "dark", "dark", 'Set "theme" to dark'],
      ["an empty string", "theme", "", "", 'Set "theme" to '],
      ["a number", "count", 42, 42, 'Set "count" to 42'],
      ["zero", "count", 0, 0, 'Set "count" to 0'],
      ["a boolean", "enabled", true, true, 'Set "enabled" to true'],
      ["false", "enabled", false, false, 'Set "enabled" to false'],
      [
        "a Uint8Array",
        "blob",
        new Uint8Array(8).subarray(2, 5),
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

      storage.set(key, rawValue)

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
    it("reports remove and clearAll once per removed, non-ignored key", () => {
      const { reactotron, plugin } = createPlugin(storage, ["ignored"])
      plugin.onConnect()
      storage.set("count", 0)
      storage.set("theme", "")
      storage.set("ignored", false)
      reactotron.display.mockClear()

      expect(storage.remove("count")).toBe(true)
      expect(storage.remove("count")).toBe(false)
      storage.clearAll()

      expect(reactotron.display.mock.calls).toStrictEqual(
        ["count", "theme"].map((key) => [
          {
            name: "MMKV",
            value: { key, deleted: true },
            preview: `Deleted "${key}"`,
            important: true,
          },
        ])
      )
    })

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
    it("preserves typed writes when the listener runs later and drops callbacks after disconnect", () => {
      const { reactotron, plugin } = createPlugin(storage)
      const callbacks: Array<() => void> = []
      storage.emit = (key) => storage.listenerSet.forEach((cb) => callbacks.push(() => cb(key)))
      plugin.onConnect()
      storage.set("count", 1)
      storage.set("count", 2)
      callbacks.splice(0).forEach((cb) => cb())
      expect(reactotron.display.mock.calls.map(([event]) => event.value)).toStrictEqual([
        { key: "count", value: 1 },
        { key: "count", value: 2 },
      ])

      storage.nativeWrite("theme", "dark")
      plugin.onDisconnect()
      plugin.onConnect()
      callbacks.forEach((cb) => cb())
      expect(reactotron.display).toHaveBeenCalledTimes(2)
    })

    it("does not let a failed string read break a write", () => {
      const { reactotron, plugin } = createPlugin(storage)
      storage.getString = () => {
        throw new Error("decode failed")
      }
      Object.freeze(storage)
      plugin.onConnect()
      storage.set("blob", new Uint8Array(8))
      expect(reactotron.display.mock.calls[0][0].value).toStrictEqual({ key: "blob", value: null })
    })

    it("logs a native string write via getString", () => {
      const { reactotron, plugin } = createPlugin(storage)
      plugin.onConnect()

      storage.nativeWrite("theme", "dark")

      expect(reactotron.display).toHaveBeenCalledWith({
        name: "MMKV",
        value: { key: "theme", value: "dark" },
        preview: 'Set "theme" to dark',
        important: true,
      })
    })

    it.each<[string, StoredValue]>([
      ["number", 42],
      ["boolean", true],
      ["buffer", new Uint8Array([9])],
    ])("logs a native %s write as a non-string update", (_label, entry) => {
      const { reactotron, plugin } = createPlugin(storage)
      plugin.onConnect()

      storage.nativeWrite("secret", entry)

      expect(JSON.parse(JSON.stringify(reactotron.display.mock.calls[0][0]))).toStrictEqual({
        name: "MMKV",
        value: { key: "secret", value: null },
        preview: 'Updated "secret" (non-string value)',
        important: true,
      })
    })
  })

  describe("frozen / non-writable storage", () => {
    it("preserves typed writes with Nitro's read-only prototype method", () => {
      const prototype = Object.create(MockMMKV.prototype, {
        set: { value: storage.set, writable: false, enumerable: true },
      })
      Object.setPrototypeOf(storage, prototype)
      const { plugin, reactotron } = createPlugin(storage)

      plugin.onConnect()
      storage.set("count", 42)
      storage.set("enabled", false)
      storage.set("blob", new ArrayBuffer(3))
      plugin.onDisconnect()

      expect(reactotron.display.mock.calls.map(([event]) => event.value)).toStrictEqual([
        { key: "count", value: 42 },
        { key: "enabled", value: false },
        { key: "blob", value: "<ArrayBuffer (3 bytes)>" },
      ])
      expect(Object.getOwnPropertyDescriptor(storage, "set")).toBeUndefined()
      expect(storage.set).toBe(MockMMKV.prototype.set)
    })

    it("leaves a read-only own method intact", () => {
      Object.defineProperty(storage, "set", { value: storage.set, configurable: true })
      const { plugin, reactotron } = createPlugin(storage)
      plugin.onConnect()
      expect(storage.set).toBe(MockMMKV.prototype.set)
      storage.set("theme", "dark")
      expect(reactotron.display).toHaveBeenCalledTimes(1)
      plugin.onDisconnect()
    })

    it("leaves an inherited accessor intact", () => {
      const original = storage.set
      let method = original
      const prototype = Object.create(MockMMKV.prototype, {
        set: { get: () => method, set: (next: typeof original) => (method = next) },
      })
      Object.setPrototypeOf(storage, prototype)
      const { plugin, reactotron } = createPlugin(storage)
      plugin.onConnect()
      storage.set("theme", "dark")
      plugin.onDisconnect()
      expect(reactotron.display).toHaveBeenCalledTimes(1)
      expect(storage.set).toBe(original)
      expect(Object.prototype.hasOwnProperty.call(storage, "set")).toBe(false)
    })

    it("can listen even if reading set throws", () => {
      Object.defineProperty(storage, "set", {
        get() {
          throw new Error("unavailable")
        },
      })
      const { plugin, reactotron } = createPlugin(storage)
      plugin.onConnect()
      storage.nativeWrite("theme", "dark")
      plugin.onDisconnect()
      expect(reactotron.display).toHaveBeenCalledTimes(1)
      expect(storage.listenerSet.size).toBe(0)
    })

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
        value: { key: "count", value: null },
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
    it("restores set after plugins disconnect in connection order", () => {
      const first = createPlugin(storage, ["count"])
      const second = createPlugin(storage)
      first.plugin.onConnect()
      second.plugin.onConnect()
      storage.set("count", 1)
      first.plugin.onDisconnect()
      storage.set("count", 2)
      second.plugin.onDisconnect()
      expect(first.reactotron.display).not.toHaveBeenCalled()
      expect(second.reactotron.display.mock.calls.map(([event]) => event.value)).toStrictEqual([
        { key: "count", value: 1 },
        { key: "count", value: 2 },
      ])
      expect(storage.set).toBe(MockMMKV.prototype.set)
      expect(storage.listenerSet.size).toBe(0)
    })

    it("preserves a replacement installed by the app", () => {
      const { plugin } = createPlugin(storage)
      plugin.onConnect()
      const replacement = jest.fn()
      storage.set = replacement
      plugin.onDisconnect()
      expect(storage.set).toBe(replacement)
    })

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

      storage.set("count", 42)
      expect(reactotron.display).toHaveBeenCalledTimes(1)
      expect(reactotron.display).toHaveBeenCalledWith({
        name: "MMKV",
        value: { key: "count", value: 42 },
        preview: 'Set "count" to 42',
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
    it("reports a same-key delete during display", () => {
      const { reactotron, plugin } = createPlugin(storage)
      plugin.onConnect()
      reactotron.display.mockImplementationOnce(() => storage.delete("count"))
      storage.set("count", 42)
      expect(reactotron.display.mock.calls.map(([event]) => event.value)).toStrictEqual([
        { key: "count", value: 42 },
        { key: "count", deleted: true },
      ])
    })

    it("restores the outer write when another listener writes first", () => {
      storage.addOnValueChangedListener((key) => {
        if (key === "outer") storage.set("inner", false)
      })
      const { reactotron, plugin } = createPlugin(storage)
      plugin.onConnect()
      storage.set("outer", 42)
      expect(reactotron.display.mock.calls.map(([event]) => event.value)).toStrictEqual([
        { key: "inner", value: false },
        { key: "outer", value: 42 },
      ])
    })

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
      storage.nativeWrite("outer", 8)
      expect(reactotron.display).toHaveBeenCalledWith({
        name: "MMKV",
        value: { key: "outer", value: null },
        preview: 'Updated "outer" (non-string value)',
        important: true,
      })
    })

    it("does not leave stale pendingSet when set throws", () => {
      const { reactotron, plugin } = createPlugin(storage)
      plugin.onConnect()

      storage.throwingKeys.add("boom")
      expect(() => storage.set("boom", "x")).toThrow('native set failed for "boom"')
      expect(reactotron.display).not.toHaveBeenCalled()

      // a stale pendingSet for the same key would mislabel this native write
      storage.nativeWrite("boom", 5)
      expect(reactotron.display).toHaveBeenCalledWith({
        name: "MMKV",
        value: { key: "boom", value: null },
        preview: 'Updated "boom" (non-string value)',
        important: true,
      })
    })
  })
})

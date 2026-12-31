// JSON.stringify() doesn't support circular dependencies or keeping
// falsy values.  This does.
//
// Mostly adapted from https://github.com/isaacs/json-stringify-safe

// replacement tokens
const UNDEFINED = "~~~ undefined ~~~"
const NULL = `~~~ null ~~~`
const FALSE = `~~~ false ~~~`
const ZERO = `~~~ zero ~~~`
const EMPTY_STRING = `~~~ empty string ~~~`
const CIRCULAR = "~~~ Circular Reference ~~~"
const ANONYMOUS = "~~~ anonymous function ~~~"
const ITERATOR = "~~~ iterator ~~~"
const INFINITY = "~~~ Infinity ~~~"
const NEGATIVE_INFINITY = "~~~ -Infinity ~~~"
// const NAN = '~~~ NaN ~~~'

/**
 * Fix BigInt serialization
 * BigInts are not supported by JSON.stringify in Hermes android.
 * This is a workaround.
 * https://github.com/GoogleChromeLabs/jsbi/issues/30#issuecomment-953187833
 * https://github.com/infinitered/reactotron/issues/1436
 */
declare global {
  interface BigInt {
    toJSON(): string
  }
}
if (typeof BigInt !== "undefined") {
  // eslint-disable-next-line no-extend-native
  BigInt.prototype.toJSON = function () {
    return this.toString()
  }
}

/**
 * Attempts to give a name to a function.
 *
 * @param {Function} fn - The function to name.
 */
function getFunctionName(fn: any): string {
  const n = fn.name
  if (n === null || n === undefined || n === "") {
    return ANONYMOUS
  } else {
    return `~~~ ${n}() ~~~`
  }
}

/**
 * Serializes an object to JSON.
 *
 *  @param {any} source - The victim.
 */
function serialize(source: any, proxyHack = false) {
  const stack = [] as any[]
  // The arrays we swap in for iterables, mapped back to the originals so that cycles are found
  const originals = new WeakMap<object, object>()
  const changes = source?.type === "state.values.change" ? source.payload?.changes : undefined
  const locations = changes
    ? new WeakMap<object, { path: string[] | null; iterablePaths: string[][] }>()
    : undefined
  const rawMetadata = changes ? new WeakSet<object>() : undefined

  /**
   * Replace this object node with something potentially custom.
   *
   * @param {*} _key - The key currently visited.
   * @param {*} value - The value to replace.
   */
  return JSON.stringify(source, function (this: any, _key: string, value: any) {
    // Preserve property-name metadata verbatim (e.g. "" keys) instead of encoding sentinels.
    if (rawMetadata?.has(this)) return value

    // slam dunks
    if (value === true) return true

    // weird stuff
    // if (Object.is(value, NaN)) return NAN // OK, apparently this is hard... leaving out for now
    if (value === Infinity) return INFINITY
    if (value === -Infinity) return NEGATIVE_INFINITY
    if (value === 0) return ZERO

    // classic javascript
    if (value === undefined) return UNDEFINED
    if (value === null) return NULL
    if (value === false) return FALSE

    // head shakers
    if (value === "") return EMPTY_STRING

    if (proxyHack && typeof value === "object" && value.nativeEvent) {
      return value.nativeEvent
    }

    // known types that have easy resolving
    switch (typeof value) {
      case "string":
      case "number":
        return value
      case "bigint":
        return value.toString()
      case "function":
        return getFunctionName(value)
    }

    const desc =
      locations && this && typeof this === "object"
        ? Object.getOwnPropertyDescriptor(this, _key)
        : undefined
    const projected = desc !== undefined && "value" in desc && desc.value !== value
    const iterable = value[Symbol.iterator] && !Array.isArray(value)
    if (locations && typeof value === "object") {
      if (this === changes) {
        // JSON visits the appended field after value, so we can collect paths in
        // the same pass without mutating the original change or rereading getters.
        const iterablePaths: string[][] = []
        const change = { ...value, iterablePaths }
        rawMetadata?.add(iterablePaths)
        if (Array.isArray(change.pathSegments)) rawMetadata?.add(change.pathSegments)
        locations.set(change, { path: null, iterablePaths })
        value = change
      } else {
        const parent = locations.get(this)
        if (parent && (_key === "value" || parent.path !== null)) {
          const path = parent.path === null ? [] : [...parent.path, _key]
          if (projected || iterable) {
            // Typed arrays (without toJSON projection) have real numeric indexes pathObject can traverse.
            if (projected || !ArrayBuffer.isView(value)) {
              parent.iterablePaths.push(path)
              rawMetadata?.add(path)
            }
          } else {
            locations.set(value, { path, iterablePaths: parent.iterablePaths })
          }
        }
      }
    }
    if (stack.length > 0) {
      // check for prior existance
      const holder = originals.get(this) ?? this
      const thisPos = stack.indexOf(holder)
      if (thisPos === -1) stack.push(holder)
      else stack.splice(thisPos + 1)
      if (stack.indexOf(value) !== -1) return CIRCULAR
    } else {
      stack.push(value)
    }

    // Tough things to crack
    // If we have an iterator but are not an array (because arrays are easily seralizeable already)...
    if (iterable) {
      // An iterator returns itself here, and reading it would take its items away from the app
      const iterator = value[Symbol.iterator]()
      if (iterator === value) return ITERATOR

      // Convert to an array! Reuse the iterator, because asking for another can skip items
      const array = Array.from({ [Symbol.iterator]: () => iterator })
      originals.set(array, value)
      return array
    }

    return value
  })
}

export default serialize

/**
 * Plugin-level tests for the expo/fetch side of the networking plugin
 * (onFetchOpen / onFetchResponse), driven through the real FetchInterceptor.
 */

// xhr-interceptor captures XMLHttpRequest.prototype methods at module load, so
// a stub must exist before the plugin (which imports it) is required.
/* eslint-disable @typescript-eslint/no-empty-function */
class FakeXMLHttpRequest {
  open() {}

  send() {}

  setRequestHeader() {}
}
/* eslint-enable @typescript-eslint/no-empty-function */
;(globalThis as any).XMLHttpRequest = FakeXMLHttpRequest

// Disable reason: must require after the XMLHttpRequest stub is installed.
/* eslint-disable @typescript-eslint/no-var-requires */
const networking = require("./networking").default
const { FetchInterceptor } = require("../fetch-interceptor")
const { XHRInterceptor } = require("../xhr-interceptor")
/* eslint-enable @typescript-eslint/no-var-requires */

function makeResponse(
  status: number,
  headersObj: Record<string, string>,
  bodyText = "",
  cloneThrows = false
) {
  return {
    status,
    headers: {
      get: (k: string) => headersObj[k.toLowerCase()] ?? null,
      forEach: (cb: (v: string, k: string) => void) =>
        Object.entries(headersObj).forEach(([k, v]) => cb(v, k)),
    },
    clone() {
      if (cloneThrows) throw new TypeError("Response body is already used")
      return this
    },
    text: () => Promise.resolve(bodyText),
  }
}

const flushPromises = () => new Promise((resolve) => setTimeout(resolve, 0))

describe("networking plugin (expo/fetch path)", () => {
  const realFetch = globalThis.fetch
  let reactotron: { startTimer: () => () => number; apiResponse: jest.Mock }

  function connect(response: any, options: Record<string, unknown> = {}) {
    const fetchImpl: any = jest.fn(() => Promise.resolve(response))
    reactotron = { startTimer: () => () => 42, apiResponse: jest.fn() }
    const plugin = networking({ fetch: fetchImpl, ...options })(reactotron as any)
    plugin.onConnect()
    return fetchImpl
  }

  afterEach(() => {
    FetchInterceptor.disableInterception()
    XHRInterceptor.disableInterception()
    globalThis.fetch = realFetch
  })

  it("reports request and response through apiResponse", async () => {
    connect(makeResponse(200, { "content-type": "application/json" }, '{"ok":true}'))

    await (globalThis.fetch as any)("https://example.com/x?a=1&b=two+words", { method: "POST" })
    await flushPromises()

    expect(reactotron.apiResponse).toHaveBeenCalledTimes(1)
    const [tronRequest, tronResponse, duration] = reactotron.apiResponse.mock.calls[0]
    expect(tronRequest.url).toBe("https://example.com/x?a=1&b=two+words")
    expect(tronRequest.method).toBe("POST")
    expect(tronRequest.params).toEqual({ a: "1", b: "two words" })
    expect(tronResponse.status).toBe(200)
    expect(tronResponse.body).toEqual({ ok: true })
    expect(duration).toBe(42)
  })

  it("does not throw on malformed percent-encoding in query params", async () => {
    connect(makeResponse(200, { "content-type": "application/json" }, "{}"))

    // %E0%A4%A is malformed — decodeURIComponent would throw
    await expect(
      (globalThis.fetch as any)("https://example.com/x?q=%E0%A4%A&ok=1")
    ).resolves.toBeDefined()
    await flushPromises()

    expect(reactotron.apiResponse).toHaveBeenCalledTimes(1)
    const [tronRequest] = reactotron.apiResponse.mock.calls[0]
    // malformed value falls back to the raw string; valid values still decode
    expect(tronRequest.params).toEqual({ q: "%E0%A4%A", ok: "1" })
  })

  it("does not throw on undecodable query params from XHR", () => {
    const setResponseCallback = jest.spyOn(XHRInterceptor, "setResponseCallback")
    connect(makeResponse(200, {}))
    const onResponse = setResponseCallback.mock.calls[0][0] as (...args: unknown[]) => void
    setResponseCallback.mockRestore()

    onResponse(200, 0, "{}", "https://example.com/x?q=%E0%A4&ok=1", "text", {})

    expect(reactotron.apiResponse).toHaveBeenCalledTimes(1)
    expect(reactotron.apiResponse.mock.calls[0][0].params).toEqual({ q: "%E0%A4", ok: "1" })
  })

  it("reports ~~~ unreadable ~~~ when clone() throws", async () => {
    connect(makeResponse(200, { "content-type": "application/json" }, "", true))

    await (globalThis.fetch as any)("https://example.com/x")
    await flushPromises()

    expect(reactotron.apiResponse).toHaveBeenCalledTimes(1)
    const [, tronResponse] = reactotron.apiResponse.mock.calls[0]
    expect(tronResponse.body).toBe("~~~ unreadable ~~~")
  })

  it("skips bodies for streaming content types without touching the response", async () => {
    const response = makeResponse(200, { "content-type": "text/event-stream" })
    const cloneSpy = jest.spyOn(response, "clone")
    connect(response)

    await (globalThis.fetch as any)("https://example.com/stream")
    await flushPromises()

    expect(cloneSpy).not.toHaveBeenCalled()
    const [, tronResponse] = reactotron.apiResponse.mock.calls[0]
    expect(tronResponse.body).toBe("~~~ skipped ~~~")
  })

  it("does not report requests matching ignoreUrls", async () => {
    connect(makeResponse(200, { "content-type": "application/json" }, "{}"), {
      ignoreUrls: /\/logs$/,
    })

    const request = new Request("https://example.com/logs", { method: "POST", body: "payload" })
    const clone = jest.spyOn(request, "clone")
    await fetch(request)
    await flushPromises()

    expect(clone).not.toHaveBeenCalled()
    expect(reactotron.apiResponse).not.toHaveBeenCalled()
  })

  it.each([
    ["", null],
    ['{"orderId":42}', '{"orderId":42}'],
  ])("keeps a React Native Request with body %j clonable after fetch", async (body, data) => {
    const { Request: ReactNativeRequest } = jest.requireActual("whatwg-fetch")
    const originalRequest = globalThis.Request
    globalThis.Request = ReactNativeRequest
    try {
      connect(makeResponse(200, { "content-type": "image/png" }))
      const request = new Request("https://example.com/orders", { method: "POST", body })

      await fetch(request)
      await flushPromises()

      expect(request.bodyUsed).toBe(false)
      expect(() => request.clone()).not.toThrow()
      expect(reactotron.apiResponse.mock.calls[0][0].data).toBe(data)
    } finally {
      globalThis.Request = originalRequest
    }
  })

  it("contains reporting failures when a Request body is read", async () => {
    const response = makeResponse(200, { "content-type": "image/png" })
    connect(response)
    reactotron.apiResponse.mockImplementation(() => {
      throw new Error("reporting failed")
    })
    const request = new Request("https://example.com/upload", { method: "POST", body: "payload" })

    await expect(fetch(request)).resolves.toBe(response)
    await flushPromises()

    expect(reactotron.apiResponse).toHaveBeenCalledTimes(1)
  })

  it("reports the body of a Request-object input", async () => {
    connect(makeResponse(200, { "content-type": "application/json" }, '{"ok":true}'))

    await (globalThis.fetch as any)(
      new Request("https://example.com/orders?page=2", {
        method: "POST",
        body: '{"orderId":42}',
      })
    )
    await flushPromises()

    expect(reactotron.apiResponse).toHaveBeenCalledTimes(1)
    const [tronRequest, tronResponse] = reactotron.apiResponse.mock.calls[0]
    expect(tronRequest.method).toBe("POST")
    expect(tronRequest.data).toBe('{"orderId":42}')
    expect(tronRequest.params).toEqual({ page: "2" })
    expect(tronResponse.body).toEqual({ ok: true })
  })

  it("reports a Request-object body even when the response body is skipped", async () => {
    connect(makeResponse(200, { "content-type": "image/png" }))

    await (globalThis.fetch as any)(
      new Request("https://example.com/upload", { method: "PUT", body: "raw-bytes" })
    )
    await flushPromises()

    const [tronRequest, tronResponse] = reactotron.apiResponse.mock.calls[0]
    expect(tronRequest.data).toBe("raw-bytes")
    expect(tronResponse.body).toBe("~~~ skipped ~~~")
  })

  it("preserves '=' in query param values and strips URL fragments", async () => {
    connect(makeResponse(200, { "content-type": "application/json" }, "{}"))

    await (globalThis.fetch as any)(
      "https://example.com/x?token=abc==&sig=a=b&ok=1#section"
    )
    await (globalThis.fetch as any)("https://example.com/x#frag?not=query")
    await flushPromises()

    expect(reactotron.apiResponse).toHaveBeenCalledTimes(2)
    expect(reactotron.apiResponse.mock.calls[0][0].params).toEqual({
      token: "abc==",
      sig: "a=b",
      ok: "1",
    })
    expect(reactotron.apiResponse.mock.calls[1][0].params).toBeNull()
  })

  it("reports decoded text instead of the raw Blob when an XHR blob body is not JSON", () => {
    const originalFileReader = (globalThis as any).FileReader
    class FakeFileReader {
      result: string | null = null

      private listeners: Record<string, (() => void)[]> = {}

      addEventListener(event: string, cb: () => void) {
        this.listeners[event] = this.listeners[event] || []
        this.listeners[event].push(cb)
      }

      removeEventListener(event: string, cb: () => void) {
        this.listeners[event] = (this.listeners[event] || []).filter((fn) => fn !== cb)
      }

      readAsText() {
        this.result = "plain text body"
        ;(this.listeners.loadend || []).forEach((cb) => cb())
      }
    }
    ;(globalThis as any).FileReader = FakeFileReader

    try {
      const setResponseCallback = jest.spyOn(XHRInterceptor, "setResponseCallback")
      connect(makeResponse(200, {}))
      const onResponse = setResponseCallback.mock.calls[0][0] as (...args: unknown[]) => void
      setResponseCallback.mockRestore()

      const rawBlob = { _data: { blobId: "blob-1" } }
      onResponse(200, 0, rawBlob, "https://example.com/text", "blob", {})

      expect(reactotron.apiResponse).toHaveBeenCalledTimes(1)
      expect(reactotron.apiResponse.mock.calls[0][1].body).toBe("plain text body")
    } finally {
      ;(globalThis as any).FileReader = originalFileReader
    }
  })
})

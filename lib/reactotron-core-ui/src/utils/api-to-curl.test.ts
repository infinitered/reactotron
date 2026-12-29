/**
 * @jest-environment node
 */
import { execFileSync } from "child_process"
import { apiRequestToCurl } from "./api-to-curl"

// Runs the command through a real POSIX shell, with `curl` swapped for
// printf, and returns the words the shell would have passed to curl.
function shellWords(command: string): string[] {
  expect(command.startsWith("curl")).toBe(true)
  const script = `printf '%s\\0'${command.slice("curl".length)}`
  const output = execFileSync("sh", ["-c", script], { encoding: "utf8" })
  return output.split("\0").slice(0, -1)
}

describe("apiRequestToCurl", () => {
  it("keeps a URL with & and ? as one word", () => {
    const command = apiRequestToCurl({
      request: { method: "GET", url: "https://example.com/a?b=1&c=2" },
    })
    expect(command).toBe("curl 'https://example.com/a?b=1&c=2'")
    expect(shellWords(command)).toEqual(["https://example.com/a?b=1&c=2"])
  })

  it("turns off curl's URL patterns for a URL with brackets", () => {
    expect(apiRequestToCurl({ request: { method: "GET", url: "u?ids[]=1&ids[]=2" } })).toBe(
      "curl --globoff 'u?ids[]=1&ids[]=2'"
    )
  })

  it("escapes a single quote in the body", () => {
    const command = apiRequestToCurl({
      request: { method: "POST", url: "http://localhost/x", data: '{"n":"it\'s"}' },
    })
    expect(command).toBe(`curl -X POST 'http://localhost/x' --data-raw '{"n":"it'\\''s"}'`)
    expect(shellWords(command)).toEqual([
      "-X",
      "POST",
      "http://localhost/x",
      "--data-raw",
      '{"n":"it\'s"}',
    ])
  })

  it("does not let the shell expand $, backticks or double quotes in headers", () => {
    const value = 'a"b $HOME `id` \\n'
    const command = apiRequestToCurl({
      request: { method: "GET", url: "http://localhost/", headers: { "X-Test": value } },
    })
    expect(command).toBe(`curl -H 'X-Test: a"b $HOME \`id\` \\n' 'http://localhost/'`)
    expect(shellWords(command)).toEqual(["-H", `X-Test: ${value}`, "http://localhost/"])
  })

  it("upper-cases the method", () => {
    expect(apiRequestToCurl({ request: { method: "get", url: "u" } })).toBe("curl 'u'")
    expect(apiRequestToCurl({ request: { method: "delete", url: "u" } })).toBe("curl -X DELETE 'u'")
  })

  it("uses --head for HEAD", () => {
    expect(apiRequestToCurl({ request: { method: "head", url: "u" } })).toBe("curl --head 'u'")
  })

  it("preserves GET when --data-raw would imply POST", () => {
    const command = apiRequestToCurl({ request: { method: "get", url: "u", data: false } })
    expect(shellWords(command)).toEqual(["-X", "GET", "u", "--data-raw", "false"])
  })

  it("sends a HEAD body without combining --head and --data-raw", () => {
    const command = apiRequestToCurl({ request: { method: "head", url: "u", data: "test" } })
    expect(shellWords(command)).toEqual([
      "-X",
      "HEAD",
      "--ignore-content-length",
      "-H",
      "Connection: close",
      "u",
      "--data-raw",
      "test",
    ])
  })

  it("sends a string body exactly as logged", () => {
    const data = '{"id":12345678901234567890,  "x": 1}'
    const command = apiRequestToCurl({ request: { method: "POST", url: "u", data } })
    expect(shellWords(command)).toEqual(["-X", "POST", "u", "--data-raw", data])
  })

  it("sends an object body as JSON", () => {
    const command = apiRequestToCurl({
      request: { method: "POST", url: "u", data: { a: 1, b: "it's" } },
    })
    expect(shellWords(command)).toEqual(["-X", "POST", "u", "--data-raw", '{"a":1,"b":"it\'s"}'])
  })

  it("sends a body starting with @ as text", () => {
    const command = apiRequestToCurl({
      request: { method: "POST", url: "u", data: "@/etc/passwd" },
    })
    expect(command).toBe("curl -X POST 'u' --data-raw '@/etc/passwd'")
  })

  it("gives a valid command for a request with no method, headers or body", () => {
    expect(apiRequestToCurl({ request: { url: "http://localhost/" } })).toBe(
      "curl 'http://localhost/'"
    )
    expect(shellWords(apiRequestToCurl())).toEqual([""])
  })
})

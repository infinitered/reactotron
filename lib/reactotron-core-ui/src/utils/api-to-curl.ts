// Single-quotes a value for a POSIX shell. Nothing is special inside single
// quotes, so only a single quote itself needs escaping: close, \', reopen.
function shellQuote(value: unknown): string {
  return `'${String(value).replace(/'/g, "'\\''")}'`
}

export function apiRequestToCurl(payload: any = {}) {
  const output = ["curl"]
  const request = payload.request || {}
  const { headers, data, url } = request
  const method = typeof request.method === "string" ? request.method.toUpperCase() : "GET"

  const hasBody = data !== undefined && data !== null && data !== ""

  if (method === "HEAD" && hasBody) {
    // --head conflicts with --data-raw. With -X HEAD, curl otherwise waits
    // for the advertised response bytes on a persistent HTTP/1.1 connection.
    output.push("-X", "HEAD", "--ignore-content-length", "-H", shellQuote("Connection: close"))
  } else if (method === "HEAD") {
    output.push("--head")
  } else if (method !== "GET" || hasBody) {
    output.push("-X", /^[A-Z]+$/.test(method) ? method : shellQuote(method))
  }

  for (const header in headers) {
    output.push("-H", shellQuote(`${header}: ${headers[header]}`))
  }

  // curl reads [] and {} in a URL as a pattern, as in "ids[]=1", unless told not to.
  if (/[[\]{}]/.test(String(url))) output.push("--globoff")

  output.push(shellQuote(url ?? ""))

  if (hasBody) {
    const body = typeof data === "string" ? data : JSON.stringify(data)
    // --data-raw, unlike -d, does not read a file when the body starts with "@".
    output.push("--data-raw", shellQuote(body))
  }

  return output.join(" ")
}

import {
  redact,
  redactAsyncStorageData,
  resolveEffectiveRules,
  createRedactor,
  pruneSeenConnections,
  DEFAULT_REDACTION_RULES,
  DEFAULT_SERVER_CONFIG,
  REDACTED,
  type McpRedactionServerConfig,
  type SeenConnection,
} from "../src/redaction"
import type { McpRedactionRules, McpRedactionConfig } from "reactotron-core-contract"
import { safeSerialize, summarizeCommand } from "../src/serialization"

describe("redact()", () => {
  const rules: McpRedactionRules = {
    sensitiveKeys: ["password", "secret", "api_key", "authorization", "cookie"],
    statePathPatterns: ["auth.tokens.*", "user.ssn"],
    valuePatterns: [
      "Bearer\\s+[A-Za-z0-9\\-._~+/]+=*",
      "eyJ[A-Za-z0-9_-]{10,}\\.[A-Za-z0-9_-]{10,}",
    ],
  }

  test("redacts sensitive key names (case-insensitive)", () => {
    const data = { username: "alice", Password: "s3cret", SECRET: "abc" }
    const result = redact(data, rules) as any
    expect(result.username).toBe("alice")
    expect(result.Password).toBe(REDACTED)
    expect(result.SECRET).toBe(REDACTED)
  })

  test("redacts nested sensitive keys", () => {
    const data = { user: { name: "alice", password: "s3cret" } }
    const result = redact(data, rules) as any
    expect(result.user.name).toBe("alice")
    expect(result.user.password).toBe(REDACTED)
  })

  test("redacts header names in objects under 'headers' keys", () => {
    const data = {
      request: {
        url: "/api/data",
        headers: {
          "Content-Type": "application/json",
          Authorization: "Bearer abc123",
          Cookie: "session=xyz",
        },
      },
    }
    const result = redact(data, rules) as any
    expect(result.request.headers["Content-Type"]).toBe("application/json")
    expect(result.request.headers.Authorization).toBe(REDACTED)
    expect(result.request.headers.Cookie).toBe(REDACTED)
  })

  test("redacts header names anywhere they appear, not just under 'headers' keys", () => {
    // Real-world leak path: redux state caches an API response under a non-canonical
    // key (requestHeaders / lastResponse / etc.) — header-name rules must still fire,
    // because Cookie values like "session=xyz" don't match any default value pattern.
    const data = {
      lastResponse: {
        requestHeaders: {
          Authorization: "Bearer abc123",
          Cookie: "session=xyz",
          "Content-Type": "application/json",
        },
      },
    }
    const result = redact(data, rules) as any
    expect(result.lastResponse.requestHeaders.Authorization).toBe(REDACTED)
    expect(result.lastResponse.requestHeaders.Cookie).toBe(REDACTED)
    expect(result.lastResponse.requestHeaders["Content-Type"]).toBe("application/json")
  })

  test("redacts a Set-Cookie array value (not just string)", () => {
    // Pre-unification regression: when headers had a separate code path, only
    // string values got redacted — an array of cookies under Set-Cookie slipped
    // through. Universal-key matching now drops the whole value at the key.
    const data = {
      headers: {
        "Set-Cookie": ["session=xyz; HttpOnly", "remember=1"],
      },
    }
    const setCookieRules: McpRedactionRules = {
      sensitiveKeys: ["set-cookie"],
      valuePatterns: [],
    }
    const result = redact(data, setCookieRules) as any
    expect(result.headers["Set-Cookie"]).toBe(REDACTED)
  })

  test("redacts values matching value patterns", () => {
    const data = {
      message: "Token is Bearer eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxMjM0NTY3ODkwIn0 and more",
    }
    const result = redact(data, rules) as any
    expect(result.message).not.toContain("Bearer")
    expect(result.message).toContain(REDACTED)
    expect(result.message).toContain("and more")
  })

  test("value patterns can reuse named groups without disabling server defaults", () => {
    const rules = resolveEffectiveRules(DEFAULT_SERVER_CONFIG, {
      additionalRules: { valuePatterns: ["(?<id>pin-\\d+)", "[", "(?<id>badge-\\d+)"] },
    })!
    expect(redact("pin-1 Bearer abc badge-2 pin-3", rules)).toBe(
      "[REDACTED] [REDACTED] [REDACTED] [REDACTED]"
    )
  })

  test("numbered backreferences refer to captures in their own pattern", () => {
    const valuePatterns = ["(pin)", "(\\d)\\1"]
    expect(redact("pin 77 78", { valuePatterns })).toBe("[REDACTED] [REDACTED] 78")
  })

  test("a literal \\k escape stays valid alongside a named group", () => {
    const valuePatterns = ["\\key", "(?<id>pin)"]
    expect(redact("key pin", { valuePatterns })).toBe("[REDACTED] [REDACTED]")
  })

  test("overlapping patterns mask the full extent of both matches", () => {
    const rules = resolveEffectiveRules(DEFAULT_SERVER_CONFIG, {
      additionalRules: { valuePatterns: ["auth: Bearer", "xyz def"] },
    })!
    expect(redact("before auth: Bearer abcxyz def after", rules)).toBe("before [REDACTED] after")
  })

  test("empty matches cannot split a token or hide later matches", () => {
    const valuePatterns = ["(?=pin)", "pin", "badge"]
    expect(redact(["pinbadge", "pin"], { valuePatterns })).toEqual(["[REDACTED][REDACTED]", REDACTED])
  })

  test("redacts JWT-like values", () => {
    const jwt = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiIxMjM0NTY3ODkwIiwibmFtZSI6IkpvaG4gRG9lIn0"
    const data = { token: jwt, label: "test" }
    const result = redact(data, rules) as any
    expect(result.token).toBe(REDACTED)
    expect(result.label).toBe("test")
  })

  test("redacts state paths matching patterns", () => {
    const data = {
      auth: {
        tokens: {
          access: "abc",
          refresh: "def",
        },
        username: "alice",
      },
      user: {
        ssn: "123-45-6789",
        name: "Alice",
      },
    }
    const result = redact(data, rules) as any
    expect(result.auth.tokens.access).toBe(REDACTED)
    expect(result.auth.tokens.refresh).toBe(REDACTED)
    expect(result.auth.username).toBe("alice")
    expect(result.user.ssn).toBe(REDACTED)
    expect(result.user.name).toBe("Alice")
  })

  test("handles null and undefined values", () => {
    expect(redact(null, rules)).toBeNull()
    expect(redact(undefined, rules)).toBeUndefined()
    const data = { key: null, other: undefined, password: "secret" }
    const result = redact(data, rules) as any
    expect(result.key).toBeNull()
    expect(result.other).toBeUndefined()
    expect(result.password).toBe(REDACTED)
  })

  test("handles arrays", () => {
    const data = [
      { password: "s3cret", name: "alice" },
      { password: "p4ss", name: "bob" },
    ]
    const result = redact(data, rules) as any[]
    expect(result[0].password).toBe(REDACTED)
    expect(result[0].name).toBe("alice")
    expect(result[1].password).toBe(REDACTED)
    expect(result[1].name).toBe("bob")
  })

  test("handles circular references", () => {
    const data: any = { name: "alice", password: "secret" }
    data.self = data
    const result = redact(data, rules) as any
    expect(result.name).toBe("alice")
    expect(result.password).toBe(REDACTED)
    expect(result.self._circular).toBe(REDACTED)
  })

  test("handles primitives (string, number, boolean)", () => {
    expect(redact(42, rules)).toBe(42)
    expect(redact(true, rules)).toBe(true)
    expect(redact("plain text", rules)).toBe("plain text")
  })

  test("applies value pattern matching to non-header string values", () => {
    const data = { log: "Got Bearer eyJhbGciOiJSUzI1NiJ9.eyJzdWIiOiJ0ZXN0In0 from server" }
    const result = redact(data, rules) as any
    expect(result.log).not.toContain("Bearer")
    expect(result.log).toContain("from server")
  })

  test("redacts sensitive query parameters in URLs", () => {
    const rulesWithKey: McpRedactionRules = {
      ...rules,
      sensitiveKeys: [...(rules.sensitiveKeys ?? []), "key", "token"],
    }
    const data = {
      request: {
        url: "https://api.example.com/games?key=14e7149770cd4fdf&other=visible",
      },
    }
    const result = redact(data, rulesWithKey) as any
    expect(result.request.url).toBe(`https://api.example.com/games?key=${REDACTED}&other=visible`)
  })

  test("redacts multiple sensitive query parameters", () => {
    const rulesWithKey: McpRedactionRules = {
      ...rules,
      sensitiveKeys: [...(rules.sensitiveKeys ?? []), "key", "token"],
    }
    const data = { url: "https://api.example.com/data?key=abc&token=xyz&page=1" }
    const result = redact(data, rulesWithKey) as any
    expect(result.url).toBe(`https://api.example.com/data?key=${REDACTED}&token=${REDACTED}&page=1`)
  })

  test("does not redact query params when no sensitiveKeys match", () => {
    const data = { url: "https://api.example.com/data?page=1&limit=10" }
    const result = redact(data, rules) as any
    expect(result.url).toBe("https://api.example.com/data?page=1&limit=10")
  })

  test("does not redact non-matching keys or values", () => {
    const data = { username: "alice", email: "alice@example.com", count: 42 }
    const result = redact(data, rules) as any
    expect(result).toEqual(data)
  })

  test("redacts api_key with underscore style", () => {
    const data = { api_key: "sk-abc123", name: "test" }
    const result = redact(data, rules) as any
    expect(result.api_key).toBe(REDACTED)
    expect(result.name).toBe("test")
  })

  test("returns empty rules when no rules match", () => {
    const emptyRules: McpRedactionRules = {
      sensitiveKeys: [],
      statePathPatterns: [],
      valuePatterns: [],
    }
    const data = { password: "secret", headers: { Authorization: "Bearer xyz" } }
    const result = redact(data, emptyRules) as any
    expect(result.password).toBe("secret")
    expect(result.headers.Authorization).toBe("Bearer xyz")
  })

  test("arrays inside objects with sensitive values", () => {
    const data = {
      users: [
        { name: "alice", password: "s1" },
        { name: "bob", secret: "s2" },
      ],
    }
    const result = redact(data, rules) as any
    expect(result.users[0].password).toBe(REDACTED)
    expect(result.users[1].secret).toBe(REDACTED)
  })
})

describe("resolveEffectiveRules()", () => {
  test("returns server defaults when no client config", () => {
    const result = resolveEffectiveRules(DEFAULT_SERVER_CONFIG)
    expect(result).toEqual(DEFAULT_SERVER_CONFIG.defaults)
  })

  test("returns server defaults when client config is empty", () => {
    const result = resolveEffectiveRules(DEFAULT_SERVER_CONFIG, {})
    expect(result).toEqual(DEFAULT_SERVER_CONFIG.defaults)
  })

  test("merges additional rules from client", () => {
    const clientConfig: McpRedactionConfig = {
      additionalRules: {
        sensitiveKeys: ["myCustomField", "x-custom-auth"],
      },
    }
    const result = resolveEffectiveRules(DEFAULT_SERVER_CONFIG, clientConfig)!
    expect(result.sensitiveKeys).toContain("myCustomField")
    expect(result.sensitiveKeys).toContain("x-custom-auth")
    expect(result.sensitiveKeys).toContain("password") // default still present
    expect(result.sensitiveKeys).toContain("authorization") // default header still present
  })

  test("ignores removeRules when server disallows", () => {
    const clientConfig: McpRedactionConfig = {
      removeRules: {
        sensitiveKeys: ["authorization"],
      },
    }
    const result = resolveEffectiveRules(DEFAULT_SERVER_CONFIG, clientConfig)!
    expect(result.sensitiveKeys).toContain("authorization")
  })

  test("honors removeRules when server allows", () => {
    const serverConfig: McpRedactionServerConfig = {
      ...DEFAULT_SERVER_CONFIG,
      allowClientRemoveRules: true,
    }
    const clientConfig: McpRedactionConfig = {
      removeRules: {
        sensitiveKeys: ["authorization"],
      },
    }
    const result = resolveEffectiveRules(serverConfig, clientConfig)!
    expect(result.sensitiveKeys).not.toContain("authorization")
    // Other defaults should remain
    expect(result.sensitiveKeys).toContain("cookie")
  })

  test("ignores disableRedaction when server disallows", () => {
    const clientConfig: McpRedactionConfig = {
      disableRedaction: true,
    }
    const result = resolveEffectiveRules(DEFAULT_SERVER_CONFIG, clientConfig)
    expect(result).toEqual(DEFAULT_SERVER_CONFIG.defaults)
  })

  test("returns null when disableRedaction is true and server allows", () => {
    const serverConfig: McpRedactionServerConfig = {
      ...DEFAULT_SERVER_CONFIG,
      allowClientDisable: true,
    }
    const clientConfig: McpRedactionConfig = {
      disableRedaction: true,
    }
    const result = resolveEffectiveRules(serverConfig, clientConfig)
    expect(result).toBeNull()
  })

  test("removeRules and additionalRules can be combined", () => {
    const serverConfig: McpRedactionServerConfig = {
      ...DEFAULT_SERVER_CONFIG,
      allowClientRemoveRules: true,
    }
    const clientConfig: McpRedactionConfig = {
      removeRules: {
        sensitiveKeys: ["password"],
      },
      additionalRules: {
        sensitiveKeys: ["mySecret"],
      },
    }
    const result = resolveEffectiveRules(serverConfig, clientConfig)!
    expect(result.sensitiveKeys).not.toContain("password")
    expect(result.sensitiveKeys).toContain("mySecret")
    expect(result.sensitiveKeys).toContain("secret") // other defaults intact
  })

  test("removeRules are case-insensitive", () => {
    const serverConfig: McpRedactionServerConfig = {
      ...DEFAULT_SERVER_CONFIG,
      allowClientRemoveRules: true,
    }
    const clientConfig: McpRedactionConfig = {
      removeRules: {
        sensitiveKeys: ["AUTHORIZATION", "PASSWORD"],
      },
    }
    const result = resolveEffectiveRules(serverConfig, clientConfig)!
    expect(result.sensitiveKeys).not.toContain("authorization")
    expect(result.sensitiveKeys).not.toContain("password")
  })
})

describe("malformed client rules", () => {
  const resolve = (additionalRules: unknown, removeRules?: unknown) =>
    resolveEffectiveRules(
      { ...DEFAULT_SERVER_CONFIG, allowClientRemoveRules: true },
      { additionalRules, removeRules } as McpRedactionConfig
    )!

  test("a rule list that is a bare string counts as one rule", () => {
    const { sensitiveKeys } = resolve({ sensitiveKeys: "pin" })
    expect(sensitiveKeys).toEqual([...DEFAULT_REDACTION_RULES.sensitiveKeys!, "pin"])
  })

  test.each([[{}], [null], [true], [[null, {}, [], false]]])(
    "a rule list of %j keeps the server defaults",
    (list) => {
      const rules = { sensitiveKeys: list, statePathPatterns: list, valuePatterns: list }
      expect(resolve(rules, rules)).toEqual(DEFAULT_REDACTION_RULES)
    }
  )
})

describe("DEFAULT_REDACTION_RULES", () => {
  test("has expected default HTTP header names in sensitiveKeys", () => {
    const keys = DEFAULT_REDACTION_RULES.sensitiveKeys ?? []
    expect(keys).toContain("authorization")
    expect(keys).toContain("cookie")
    expect(keys).toContain("set-cookie")
    expect(keys).toContain("x-api-key")
  })

  test("includes CSRF/XSRF header variants", () => {
    const keys = DEFAULT_REDACTION_RULES.sensitiveKeys ?? []
    expect(keys).toContain("x-csrf-token")
    expect(keys).toContain("x-xsrf-token")
    expect(keys).toContain("csrf-token")
  })

  test("includes IP-forwarding PII headers", () => {
    const keys = DEFAULT_REDACTION_RULES.sensitiveKeys ?? []
    expect(keys).toContain("x-forwarded-for")
    expect(keys).toContain("x-real-ip")
  })

  test("has expected default sensitive keys", () => {
    expect(DEFAULT_REDACTION_RULES.sensitiveKeys).toContain("password")
    expect(DEFAULT_REDACTION_RULES.sensitiveKeys).toContain("secret")
    expect(DEFAULT_REDACTION_RULES.sensitiveKeys).toContain("access_token")
  })

  test("includes common auth-token key variants", () => {
    const keys = DEFAULT_REDACTION_RULES.sensitiveKeys ?? []
    expect(keys).toContain("token")
    expect(keys).toContain("bearer")
    expect(keys).toContain("jwt")
    expect(keys).toContain("id_token")
    expect(keys).toContain("idtoken")
  })

  test("includes session and CSRF key variants", () => {
    const keys = DEFAULT_REDACTION_RULES.sensitiveKeys ?? []
    expect(keys).toContain("session")
    expect(keys).toContain("sessionid")
    expect(keys).toContain("csrf")
    expect(keys).toContain("xsrf")
  })

  test("includes password aliases", () => {
    const keys = DEFAULT_REDACTION_RULES.sensitiveKeys ?? []
    expect(keys).toContain("passwd")
    expect(keys).toContain("pwd")
  })

  test("includes OAuth client_secret variants", () => {
    const keys = DEFAULT_REDACTION_RULES.sensitiveKeys ?? []
    expect(keys).toContain("client_secret")
    expect(keys).toContain("clientsecret")
  })

  test("value patterns match common token formats", () => {
    const rules: McpRedactionRules = { valuePatterns: DEFAULT_REDACTION_RULES.valuePatterns }

    // Bearer token
    const bearerResult = redact("Bearer abc123def456", rules)
    expect(bearerResult).toBe(REDACTED)

    // OpenAI key
    const openaiResult = redact("sk-abcdefghijklmnopqrstuvwxyz", rules)
    expect(openaiResult).toBe(REDACTED)

    // GitHub PAT
    const ghpResult = redact("ghp_abcdefghijklmnopqrstuvwxyz1234567", rules)
    expect(ghpResult).toBe(REDACTED)

    // Slack token
    const slackResult = redact("xoxb-abc123-def456-ghi789", rules)
    expect(slackResult).toBe(REDACTED)

    // Non-matching string
    const plainResult = redact("hello world", rules)
    expect(plainResult).toBe("hello world")
  })

  test("value patterns match Anthropic API keys", () => {
    const rules: McpRedactionRules = { valuePatterns: DEFAULT_REDACTION_RULES.valuePatterns }
    // Built at runtime so GitHub secret scanning doesn't flag the test file.
    const fakeKey = ["sk", "ant"].join("-") + "-" + "x".repeat(32)
    expect(redact(fakeKey, rules)).toBe(REDACTED)
  })

  test("value patterns match AWS access key IDs", () => {
    const rules: McpRedactionRules = { valuePatterns: DEFAULT_REDACTION_RULES.valuePatterns }
    const fakeKey = "AKI" + "A" + "X".repeat(16)
    expect(redact(fakeKey, rules)).toBe(REDACTED)
  })

  test("value patterns match Google API keys", () => {
    const rules: McpRedactionRules = { valuePatterns: DEFAULT_REDACTION_RULES.valuePatterns }
    // Google API keys are 39 chars: prefix + 35 more.
    const fakeKey = "AIz" + "a" + "X".repeat(35)
    expect(redact(fakeKey, rules)).toBe(REDACTED)
  })

  test("value patterns match Stripe keys", () => {
    const rules: McpRedactionRules = { valuePatterns: DEFAULT_REDACTION_RULES.valuePatterns }
    const body = "X".repeat(28)
    expect(redact(["sk", "live", body].join("_"), rules)).toBe(REDACTED)
    expect(redact(["pk", "test", body].join("_"), rules)).toBe(REDACTED)
    expect(redact(["rk", "live", body].join("_"), rules)).toBe(REDACTED)
  })

  test("value patterns match PEM private key blocks", () => {
    const rules: McpRedactionRules = { valuePatterns: DEFAULT_REDACTION_RULES.valuePatterns }
    const pem = "-----BEGIN RSA PRIVATE KEY-----\nMIIEpAIBAAKCAQEA...\n-----END RSA PRIVATE KEY-----"
    const result = redact(pem, rules)
    expect(result).toBe(REDACTED)

    const openssh = "-----BEGIN OPENSSH PRIVATE KEY-----\nb3BlbnNzaC1rZXktdjE=\n-----END OPENSSH PRIVATE KEY-----"
    expect(redact(openssh, rules)).toBe(REDACTED)

    const generic = "-----BEGIN PRIVATE KEY-----\nMIIEv...\n-----END PRIVATE KEY-----"
    expect(redact(generic, rules)).toBe(REDACTED)
  })

  test("GitHub PAT pattern covers all prefix variants", () => {
    const rules: McpRedactionRules = { valuePatterns: DEFAULT_REDACTION_RULES.valuePatterns }
    // Built at runtime so GitHub secret scanning doesn't flag the test file.
    const body = "X".repeat(36)
    for (const prefix of ["ghp", "ghs", "gho", "ghu", "ghr"]) {
      expect(redact(`${prefix}_${body}`, rules)).toBe(REDACTED)
    }
  })
})

describe("form-urlencoded body redaction", () => {
  test("redacts sensitive values in form-encoded body strings", () => {
    const rules: McpRedactionRules = {
      sensitiveKeys: ["password", "token"],
      valuePatterns: [],
    }
    const body = "username=alice&password=s3cret&token=abc123&remember=1"
    const result = redact(body, rules)
    expect(result).toBe(`username=alice&password=${REDACTED}&token=${REDACTED}&remember=1`)
  })

  test("redacts form-encoded inside a request.data string", () => {
    const rules: McpRedactionRules = {
      sensitiveKeys: ["password"],
      valuePatterns: [],
    }
    const data = {
      request: {
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        data: "user=alice&password=hunter2",
      },
    }
    const result = redact(data, rules) as any
    expect(result.request.data).toBe(`user=alice&password=${REDACTED}`)
  })

  test("does not false-positive on casual strings with '=' ", () => {
    const rules: McpRedactionRules = {
      sensitiveKeys: ["password"],
      valuePatterns: [],
    }
    // Must NOT be treated as form-encoded — it's just prose with an equals sign.
    const data = { note: "The setting x=5 was applied, and the count is 3" }
    const result = redact(data, rules) as any
    expect(result.note).toBe("The setting x=5 was applied, and the count is 3")
  })

  test("does not alter form-encoded strings when no sensitive key matches", () => {
    const rules: McpRedactionRules = {
      sensitiveKeys: ["password"],
      valuePatterns: [],
    }
    const body = "page=1&limit=10&sort=desc"
    expect(redact(body, rules)).toBe(body)
  })

  test("URL with query params still uses URL path, not form-encoded path", () => {
    // Regression guard: a string containing '?' should go through the URL branch,
    // not the form-encoded branch.
    const rules: McpRedactionRules = {
      sensitiveKeys: ["token"],
      valuePatterns: [],
    }
    const url = "https://api.example.com/x?token=abc&page=1"
    expect(redact(url, rules)).toBe(`https://api.example.com/x?token=${REDACTED}&page=1`)
  })

  test("handles bracketed and percent-encoded keys", () => {
    const rules: McpRedactionRules = {
      sensitiveKeys: ["password"],
      valuePatterns: [],
    }
    const body = "user[name]=alice&password=hunter2"
    const result = redact(body, rules)
    expect(result).toBe(`user[name]=alice&password=${REDACTED}`)
  })

  test("handles plus-encoded values (form spaces)", () => {
    // Form bodies frequently use + for spaces in values, e.g. "name=Alice+Smith".
    // Pre-fix the key char class excluded +, so a key like "x+1" would skip the
    // form-encoded path entirely. Values with + always worked because [^&]* was permissive.
    const rules: McpRedactionRules = {
      sensitiveKeys: ["password"],
      valuePatterns: [],
    }
    expect(redact("name=Alice+Smith&password=hunter2", rules))
      .toBe(`name=Alice+Smith&password=${REDACTED}`)
    // Key with +
    expect(redact("a+b=1&password=hunter2", rules))
      .toBe(`a+b=1&password=${REDACTED}`)
  })
})

describe("parameter names and URL fragments", () => {
  const rules: McpRedactionRules = { sensitiveKeys: ["password", "access_token", "credit card"] }

  test.each([
    ["https://x.test/?%70assword=pin&a=1", `https://x.test/?%70assword=${REDACTED}&a=1`],
    ["a=1&ACCESS%5ftoken=pin", `a=1&ACCESS%5ftoken=${REDACTED}`],
    ["a=1&credit+card=pin", `a=1&credit+card=${REDACTED}`],
    ["%zz=1&password=pin", `%zz=1&password=${REDACTED}`],
    ["https://x.test/cb#access_token=pin&a=1", `https://x.test/cb#access_token=${REDACTED}&a=1`],
    ["https://x.test/cb?a=1#access%5Ftoken=pin", `https://x.test/cb?a=1#access%5Ftoken=${REDACTED}`],
    ["https://x.test/#/cb?access_token=pin", `https://x.test/#/cb?access_token=${REDACTED}`],
    ["https://x.test/?a=1#/cb?access_token=pin", `https://x.test/?a=1#/cb?access_token=${REDACTED}`],
    ["https://x.test/#/access_token=pin&a=1", `https://x.test/#/access_token=${REDACTED}&a=1`],
    ["#access_token=pin?pin#pin&a=1", `#access_token=${REDACTED}&a=1`],
    // Nothing marks where a value with a space in it ends.
    [
      "redirected to https://x.test/cb#access_token=pin after login",
      `redirected to https://x.test/cb#access_token=${REDACTED}`,
    ],
    ["https://x.test/?password=correct horse&a=1", `https://x.test/?password=${REDACTED}&a=1`],
    ["https://x.test/?password=Bearer abcdef", `https://x.test/?password=${REDACTED}`],
    ["#access_token=Bearer abcdef", `#access_token=${REDACTED}`],
    ["https://x.test/?password=correct horse#battery", `https://x.test/?password=${REDACTED}`],
    ["https://x.test/?credit card=pin&a=1", `https://x.test/?credit card=${REDACTED}&a=1`],
    ["opened https://x.test/?a=1 password=pin", `opened https://x.test/?a=1 password=${REDACTED}`],
    ["password=correct horse battery staple", `password=${REDACTED}`],
    [
      "user=alice&password=correct horse battery staple&ok=1",
      `user=alice&password=${REDACTED}&ok=1`,
    ],
  ])("masks %s", (value, expected) => {
    expect(redact(value, rules)).toBe(expected)
  })

  test("keeps masking what follows a delimiter inside a value", () => {
    expect(redact("https://x.test/?password=pin?pin&a=1#top", rules)).toBe(
      `https://x.test/?password=${REDACTED}&a=1#top`
    )
    expect(redact("password=pin#pin&a=1", rules)).toBe(`password=${REDACTED}&a=1`)
    expect(redact("see #a=1 then https://x.test/?password=pin", rules)).toBe(
      `see #a=1 then https://x.test/?password=${REDACTED}`
    )
  })

  test.each([
    "https://x.test/docs?page=1#top",
    "https://x.test/%zz?%zz=1#access_token",
    "Fixed #12: password reset & login",
    "/access_token=public",
  ])("leaves %s alone", (value) => {
    expect(redact(value, rules)).toBe(value)
  })
})

describe("value patterns beside masked parameters", () => {
  test.each([
    [
      "a match that starts inside a masked value",
      "https://private[.]example[.]com/\\S+",
      "https://example.com/#access_token=abc https://private.example.com/?id=1&pin=1234",
      `https://example.com/#access_token=${REDACTED}`,
    ],
    [
      "a match that ends inside a masked value",
      "id=\\d+&token=abc",
      "id=1&token=abc def&ok=1",
      `${REDACTED}&ok=1`,
    ],
    [
      "a match that only exists once a parameter is masked",
      "session=\\S+&pin=\\d+",
      "a=1&session=b c&pin=1234&token=d e&ok=1",
      `a=1&${REDACTED}&token=${REDACTED}&ok=1`,
    ],
    [
      "a match after a masked value of another length",
      "pin=\\d+",
      "token=a&x=1&session=a much longer value&pin=1234&ok=1",
      `token=${REDACTED}&x=1&session=${REDACTED}&${REDACTED}&ok=1`,
    ],
  ])("masks %s", (_, pattern, value, expected) => {
    const rules = { sensitiveKeys: ["access_token", "token", "session"], valuePatterns: [pattern] }
    expect(redact(value, rules)).toBe(expected)
  })

  test("redacts large batch forms with many masked parameters and pattern matches in linearithmic time", () => {
    const count = 15_000
    const input = Array.from({ length: count }, () => "password=a&tok=tok-1").join("&")
    const expected = Array.from({ length: count }, () => `password=${REDACTED}&tok=${REDACTED}`).join("&")
    const rules = { sensitiveKeys: ["password"], valuePatterns: ["tok-\\d+"] }

    const start = performance.now()
    const actual = redact(input, rules)
    const elapsedMs = performance.now() - start

    expect(actual).toBe(expected)
    expect(elapsedMs).toBeLessThan(500)
  })
})

describe("strings over the size limits", () => {
  const rules: McpRedactionRules = { sensitiveKeys: ["password"], valuePatterns: ["tok-[0-9]+"] }
  const pad = "x".repeat(1_000_001)

  test.each([
    ["an object", `{"password":"pin","pad":"${pad}"}`],
    ["an object with whitespace", ` {\n  "password": "pin", "pad": "${pad}" }\n`],
    ["an array of objects", `[{"password":"pin","pad":"${pad}"}]`],
    ["a list of pairs", `[["password","pin"],["pad","${pad}"]]`],
    ["an array that starts with a number", `[-1.5e3, {"password":"pin","pad":"${pad}"}]`],
    ["an array that starts with a literal", `[null,{"password":"pin","pad":"${pad}"}]`],
  ])("masks JSON: %s", (_, value) => {
    expect(redact({ body: value }, rules)).toEqual({ body: REDACTED })
  })

  test("masks JSON when only state path patterns are set", () => {
    const value = `{"vault":{"pin":"1234"},"pad":"${pad}"}`
    expect(redact(value, { statePathPatterns: ["vault.*"] })).toBe(REDACTED)
  })

  test("masks only the sensitive fields of a form", () => {
    expect(redact(`a=1&password=pin&pad=${pad}`, rules)).toBe(
      `a=1&password=${REDACTED}&pad=${pad}`
    )
  })

  test.each([
    ["prose", `The setting x=5 was applied. ${pad}`],
    ["a log that starts and ends with a bracket", `[info] started ${pad} [done]`],
    ["a log that starts with a date", `[2024-01-01 12:00] started ${pad} [done]`],
    ["text in braces", `{this is not json ${pad}}`],
    ["base64 with padding", `${pad}==`],
  ])("leaves %s alone", (_, value) => {
    expect(redact(value, rules)).toBe(value)
  })

  test("still applies value patterns to large text", () => {
    expect(redact(`tok-1234 ${pad}`, rules)).toBe(`${REDACTED} ${pad}`)
  })
})

describe("JSON string body redaction", () => {
  const rules: McpRedactionRules = {
    sensitiveKeys: ["password", "api_key", "accessToken"],
    valuePatterns: ["sk-[a-zA-Z0-9_-]{20,}"],
  }

  test("redacts sensitive keys inside JSON-stringified request body", () => {
    const body = JSON.stringify({ password: "hunter2", api_key: "x", username: "alice" })
    const result = redact(body, rules) as string
    const parsed = JSON.parse(result)
    expect(parsed.password).toBe(REDACTED)
    expect(parsed.api_key).toBe(REDACTED)
    expect(parsed.username).toBe("alice")
  })

  test("redacts sensitive keys in nested JSON string body", () => {
    const data = {
      request: {
        data: JSON.stringify({ password: "hunter2", accessToken: "y", note: "hello" }),
      },
    }
    const result = redact(data, rules) as any
    const parsed = JSON.parse(result.request.data)
    expect(parsed.password).toBe(REDACTED)
    expect(parsed.accessToken).toBe(REDACTED)
    expect(parsed.note).toBe("hello")
  })

  test("applies value patterns inside JSON string bodies", () => {
    const body = JSON.stringify({ note: "embedded sk-ABCDEFGHIJKLMNOPQRSTUVWX" })
    const result = redact(body, rules) as string
    const parsed = JSON.parse(result)
    expect(parsed.note).toContain(REDACTED)
    expect(parsed.note).not.toContain("sk-ABCDE")
  })

  test("keeps every entry when masked keys collide", () => {
    const first = `sk-${"a".repeat(24)}`
    const second = `sk-${"b".repeat(24)}`
    const body = JSON.stringify({
      [first]: "one",
      [second]: "two",
      [REDACTED]: "three",
      [`${REDACTED} (2)`]: "four",
    })
    const result = redact(body, rules) as string
    expect(JSON.parse(result)).toEqual({
      [`${REDACTED} (3)`]: "one",
      [`${REDACTED} (4)`]: "two",
      [REDACTED]: "three",
      [`${REDACTED} (2)`]: "four",
    })
    expect(result).not.toContain(first)
    expect(result).not.toContain(second)
  })

  test("falls through to value patterns when string is not valid JSON", () => {
    const value = "{not valid json sk-ABCDEFGHIJKLMNOPQRSTUVWX"
    const result = redact(value, rules) as string
    expect(result).toContain(REDACTED)
    expect(result).not.toContain("sk-ABCDE")
  })

  test("handles JSON array strings", () => {
    const body = JSON.stringify([{ password: "s1" }, { api_key: "s2" }])
    const result = redact(body, rules) as string
    const parsed = JSON.parse(result)
    expect(parsed[0].password).toBe(REDACTED)
    expect(parsed[1].api_key).toBe(REDACTED)
  })

  test("does not alter non-JSON strings that happen to start with {", () => {
    // Not valid JSON — should fall through
    const value = "{this is not json}"
    const result = redact(value, rules)
    expect(result).toBe("{this is not json}")
  })
})

describe("redact() with basePath for subtree requests", () => {
  const rules: McpRedactionRules = {
    sensitiveKeys: [],
    statePathPatterns: ["redactionTest.auth.tokens.*"],
    valuePatterns: [],
  }

  test("absolute state path patterns match when basePath is provided", () => {
    // Simulates request_state({ path: "redactionTest.auth" }) returning a subtree
    const subtree = {
      username: "alice",
      tokens: { access: "raw-access", refresh: "raw-refresh" },
    }
    const result = redact(subtree, rules, "redactionTest.auth") as any
    expect(result.username).toBe("alice")
    expect(result.tokens.access).toBe(REDACTED)
    expect(result.tokens.refresh).toBe(REDACTED)
  })

  test("patterns still work without basePath (full tree)", () => {
    const fullTree = {
      redactionTest: {
        auth: {
          username: "alice",
          tokens: { access: "raw-access", refresh: "raw-refresh" },
        },
      },
    }
    const result = redact(fullTree, rules) as any
    expect(result.redactionTest.auth.username).toBe("alice")
    expect(result.redactionTest.auth.tokens.access).toBe(REDACTED)
    expect(result.redactionTest.auth.tokens.refresh).toBe(REDACTED)
  })

  test("basePath does not cause false positives", () => {
    const subtree = { name: "alice", email: "alice@example.com" }
    const result = redact(subtree, rules, "redactionTest.auth") as any
    expect(result.name).toBe("alice")
    expect(result.email).toBe("alice@example.com")
  })
})

describe("redactAsyncStorageData()", () => {
  const rules: McpRedactionRules = {
    sensitiveKeys: ["password", "api_key", "accessToken"],
    valuePatterns: ["Bearer\\s+[A-Za-z0-9\\-._~+/]+=*"],
  }

  describe("setItem / mergeItem", () => {
    test("redacts value when storage key carries a sensitive segment", () => {
      const data = { key: "auth:password", value: "hunter2" }
      const result = redactAsyncStorageData(data, rules) as any
      expect(result.value).toBe(REDACTED)
    })

    test("redacts JSON string values when storage key is not sensitive", () => {
      const jsonValue = JSON.stringify({ password: "hunter2", name: "alice" })
      const data = { key: "cached:data", value: jsonValue }
      const result = redactAsyncStorageData(data, rules) as any
      const parsed = JSON.parse(result.value)
      expect(parsed.password).toBe(REDACTED)
      expect(parsed.name).toBe("alice")
    })
  })

  describe("multiSet / multiMerge", () => {
    test("redacts values when storage key carries a sensitive segment (colon)", () => {
      const data = {
        pairs: [
          ["auth:password", "hunter2"],
          ["auth:api_key", "leaked-api-key"],
          ["settings:theme", "dark"],
        ],
      }
      const result = redactAsyncStorageData(data, rules) as any
      expect(result.pairs[0]).toEqual(["auth:password", REDACTED])
      expect(result.pairs[1]).toEqual(["auth:api_key", REDACTED])
      expect(result.pairs[2]).toEqual(["settings:theme", "dark"])
    })

    test("redacts when storage key uses dot separator", () => {
      const data = { pairs: [["user.accessToken", "secret-token"]] }
      const result = redactAsyncStorageData(data, rules) as any
      expect(result.pairs[0][1]).toBe(REDACTED)
    })

    test("redacts when storage key uses slash separator", () => {
      const data = { pairs: [["auth/password", "hunter2"]] }
      const result = redactAsyncStorageData(data, rules) as any
      expect(result.pairs[0][1]).toBe(REDACTED)
    })

    test("redacts when storage key contains sensitive key as substring", () => {
      const data = {
        pairs: [
          ["auth_password", "hunter2"],
          ["persist:api_key", "leaked"],
          ["myAccessToken", "secret"],
        ],
      }
      const result = redactAsyncStorageData(data, rules) as any
      expect(result.pairs[0][1]).toBe(REDACTED)
      expect(result.pairs[1][1]).toBe(REDACTED)
      expect(result.pairs[2][1]).toBe(REDACTED)
    })

    test("applies JSON-string redaction to non-sensitive pair values", () => {
      const jsonValue = JSON.stringify({ password: "hunter2", api_key: "leaked", note: "Bearer abcdef1234567890ABCDEFGH" })
      const data = { pairs: [["auth:session_data", jsonValue]] }
      const result = redactAsyncStorageData(data, rules) as any
      const parsed = JSON.parse(result.pairs[0][1])
      expect(parsed.password).toBe(REDACTED)
      expect(parsed.api_key).toBe(REDACTED)
      expect(parsed.note).toBe(REDACTED) // Bearer pattern match
    })

    test("preserves non-pair fields on the wrapper", () => {
      const data = { pairs: [["auth:password", "hunter2"]], extra: "preserved" }
      const result = redactAsyncStorageData(data, rules) as any
      expect(result.extra).toBe("preserved")
      expect(result.pairs[0][1]).toBe(REDACTED)
    })
  })

  test("handles null and undefined", () => {
    expect(redactAsyncStorageData(null, rules)).toBeNull()
    expect(redactAsyncStorageData(undefined, rules)).toBeUndefined()
  })

  test("returns data unchanged when no sensitiveKeys configured", () => {
    const emptyRules: McpRedactionRules = { sensitiveKeys: [], valuePatterns: [] }
    const data = { pairs: [["auth:password", "hunter2"]] }
    const result = redactAsyncStorageData(data, emptyRules) as any
    expect(result.pairs[0][1]).toBe("hunter2")
  })
})

// Minimal mock: connections is the only field createRedactor reaches into.
function mockServer(connections: Array<{ clientId: string; mcpRedaction?: McpRedactionConfig }> = []) {
  return { connections } as any
}

describe("createRedactor()", () => {
  test("memoizes rule resolution per clientId", () => {
    // Spy on resolveEffectiveRules by counting how many times the underlying
    // server.connections lookup runs. Since we can't spy on the internal helper
    // directly, drive a connections array whose `.find` we instrument.
    const conn = { clientId: "app-A", mcpRedaction: { additionalRules: { sensitiveKeys: ["foo"] } } }
    let findCalls = 0
    const connections: any = [conn]
    const origFind = connections.find.bind(connections)
    connections.find = (predicate: any) => { findCalls++; return origFind(predicate) }

    const redactor = createRedactor({ connections } as any, DEFAULT_SERVER_CONFIG)
    redactor.redact({ foo: "x", password: "y" }, "app-A")
    redactor.redact({ foo: "x", password: "y" }, "app-A")
    redactor.redact({ foo: "x", password: "y" }, "app-A")

    // Only one connection lookup despite three redact calls.
    expect(findCalls).toBe(1)
  })

  test("separate cache entries per clientId", () => {
    const connections = [
      { clientId: "app-A", mcpRedaction: { additionalRules: { sensitiveKeys: ["fooA"] } } },
      { clientId: "app-B", mcpRedaction: { additionalRules: { sensitiveKeys: ["fooB"] } } },
    ]
    const redactor = createRedactor({ connections } as any, DEFAULT_SERVER_CONFIG)

    const dataA = redactor.redact({ fooA: "leak", fooB: "ok" }, "app-A") as any
    const dataB = redactor.redact({ fooA: "ok", fooB: "leak" }, "app-B") as any

    expect(dataA.fooA).toBe(REDACTED)
    expect(dataA.fooB).toBe("ok")
    expect(dataB.fooA).toBe("ok")
    expect(dataB.fooB).toBe(REDACTED)
  })

  test("redactState anchors path patterns at statePath", () => {
    const config: McpRedactionServerConfig = {
      ...DEFAULT_SERVER_CONFIG,
      defaults: { ...DEFAULT_SERVER_CONFIG.defaults, statePathPatterns: ["auth.tokens.*"] },
    }
    const redactor = createRedactor(mockServer([]), config)

    const subtree = { tokens: { access: "raw" } }
    const result = redactor.redactState(subtree, undefined, "auth") as any
    expect(result.tokens.access).toBe(REDACTED)
  })

  test("redactAsyncStorage applies storage-key heuristic", () => {
    const redactor = createRedactor(mockServer([]), DEFAULT_SERVER_CONFIG)
    const data = { pairs: [["auth:password", "hunter2"]] }
    const result = redactor.redactAsyncStorage(data) as any
    expect(result.pairs[0][1]).toBe(REDACTED)
  })

  test("returns data unchanged when client has fully disabled redaction", () => {
    const config: McpRedactionServerConfig = { ...DEFAULT_SERVER_CONFIG, allowClientDisable: true }
    const redactor = createRedactor(
      mockServer([{ clientId: "app-A", mcpRedaction: { disableRedaction: true } }]),
      config
    )
    const data = { password: "hunter2" }
    expect(redactor.redact(data, "app-A")).toBe(data)
  })
})

describe("redact() — shared references and circular arrays", () => {
  test("does not mark shared non-circular object references as circular", () => {
    const sharedUser = { name: "Alice", password: "secret" }
    const state = {
      currentUser: sharedUser,
      usersById: { "1": sharedUser },
    }

    const result = redact(state, DEFAULT_REDACTION_RULES) as any
    expect(result.currentUser).toEqual({ name: "Alice", password: REDACTED })
    expect(result.usersById["1"]).toEqual({ name: "Alice", password: REDACTED })
  })

  test("does not mark shared non-circular array references as circular", () => {
    const sharedList = [{ name: "Alice", token: "abc" }]
    const state = {
      primary: sharedList,
      backup: sharedList,
    }

    const result = redact(state, DEFAULT_REDACTION_RULES) as any
    expect(result.primary).toEqual([{ name: "Alice", token: REDACTED }])
    expect(result.backup).toEqual([{ name: "Alice", token: REDACTED }])
  })

  test("handles circular arrays without overflowing the stack", () => {
    const arr: any[] = ["ok"]
    arr.push(arr)

    const result = redact(arr, DEFAULT_REDACTION_RULES) as any
    expect(result[0]).toBe("ok")
    expect(result[1]).toEqual([REDACTED])
  })
})

describe("redact() — lists of [key, value] pairs", () => {
  const rules: McpRedactionRules = {
    sensitiveKeys: ["password", "session", "token"],
    statePathPatterns: ["lookup.pin", "vault.*"],
    valuePatterns: ["sk-[a-z0-9]{8,}"],
  }

  test("masks the value of a sensitive key (case-insensitive) and keeps the rest", () => {
    const pairs = [["Password", "hunter2"], ["name", "Ada"], [1, "one"], [{ id: 1 }, "object"]]
    expect(redact({ secrets: pairs }, rules)).toEqual({
      secrets: [["Password", REDACTED], ["name", "Ada"], [1, "one"], [{ id: 1 }, "object"]],
    })
  })

  test("masks a value of any type", () => {
    expect(redact([["password", { hint: "cat" }], ["token", ["a", "b"]]], rules)).toEqual([
      ["password", REDACTED],
      ["token", REDACTED],
    ])
  })

  test("masks pairs nested in the value of another pair", () => {
    expect(redact([["user", [["password", "hunter2"], ["name", "Ada"]]]], rules)).toEqual([
      ["user", [["password", REDACTED], ["name", "Ada"]]],
    ])
  })

  test("masks pairs inside a JSON string", () => {
    expect(redact('[["password","hunter2"]]', rules)).toBe(`[["password","${REDACTED}"]]`)
  })

  test("masks the fields of a React Native FormData body", () => {
    const body = { _parts: [["email", "ada@example.com"], ["password", "hunter2"]] }
    expect(redact({ request: { data: body } }, rules)).toEqual({
      request: { data: { _parts: [["email", "ada@example.com"], ["password", REDACTED]] } },
    })
  })

  test("matches state path patterns against the pair's key", () => {
    const pairs = [["pin", "1234"], ["name", "Ada"]]
    const expected = [["pin", REDACTED], ["name", "Ada"]]
    expect(redact({ lookup: pairs }, rules)).toEqual({ lookup: expected })
    expect(redact(pairs, rules, "lookup")).toEqual(expected)
    expect(redact({ other: pairs }, rules)).toEqual({ other: pairs })
  })

  test("a wildcard pattern over the list still masks each pair's key", () => {
    expect(redact({ vault: [["customer-42", "1234"]] }, rules)).toEqual({ vault: [REDACTED] })
  })

  test("value patterns still apply to the key of a masked pair", () => {
    const pairs = [["sk-abcdef123456", "1234"]]
    const keyRules = { ...rules, statePathPatterns: ["lookup.sk-abcdef123456"] }
    expect(redact({ lookup: pairs }, keyRules)).toEqual({ lookup: [[REDACTED, REDACTED]] })
  })

  test.each([
    ["a list of key names", ["password", "session"]],
    ["a path", { path: ["session", "id"] }],
    ["coordinates", [[1, 2], [3, 4]]],
    ["3-item rows", [["password", "a", "b"], ["token", "c", "d"]]],
    ["a list where only some items are pairs", [["password", "a"], "b"]],
    ["empty arrays", [[], []]],
  ])("leaves %s alone", (_name, data) => {
    expect(redact(data, rules)).toEqual(data)
  })

  test("does not throw on malformed or prototype-named pairs", () => {
    const data = JSON.parse(
      '[["__proto__",{"password":"hunter2"}],["constructor","a"],["toString",null],[null,null],["password",{"__proto__":1}]]'
    )
    expect(redact(data, rules)).toEqual([
      ["__proto__", { password: REDACTED }],
      ["constructor", "a"],
      ["toString", null],
      [null, null],
      ["password", REDACTED],
    ])
    expect(({} as any).password).toBeUndefined()

    // eslint-disable-next-line no-sparse-arrays
    for (const odd of [[,], [[,]], [[, "a"]], [[undefined, undefined]], [null, ["password", "a"]]]) {
      expect(() => redact(odd, rules)).not.toThrow()
    }
  })

  test("does not overflow the stack on pairs that contain themselves", () => {
    const pairs: any[] = [["password", "hunter2"]]
    pairs.push(["self", pairs])
    const pair: any[] = ["password"]
    pair.push(pair)

    expect(redact(pairs, rules)).toEqual([["password", REDACTED], ["self", [REDACTED]]])
    expect(redact([pair], rules)).toEqual([["password", REDACTED]])
  })
})

describe("redactCommand() — preserves configured sensitive-key masks", () => {
  test("preserves sensitive-key mask on top-level payload", () => {
    const config: McpRedactionServerConfig = {
      ...DEFAULT_SERVER_CONFIG,
      defaults: { ...DEFAULT_SERVER_CONFIG.defaults, sensitiveKeys: ["payload"] },
    }
    const redactor = createRedactor(mockServer(), config)
    const cmd = {
      type: "log",
      payload: { level: "debug", message: "should be hidden" },
    } as any

    const result = redactor.redactCommand(cmd) as any
    expect(result.payload).toBe(REDACTED)
  })

  test("does not overwrite sensitive-key masks on data, value, or changes", () => {
    const config: McpRedactionServerConfig = {
      ...DEFAULT_SERVER_CONFIG,
      defaults: {
        ...DEFAULT_SERVER_CONFIG.defaults,
        sensitiveKeys: ["data", "value", "changes"],
      },
    }
    const redactor = createRedactor(mockServer(), config)

    const storageCmd = {
      type: "asyncStorage.mutation",
      payload: { action: "setItem", data: { key: "k", value: "v" } },
    } as any
    expect((redactor.redactCommand(storageCmd).payload as any).data).toBe(REDACTED)

    const stateRespCmd = {
      type: "state.values.response",
      payload: { path: "user", value: { name: "Alice" } },
    } as any
    expect((redactor.redactCommand(stateRespCmd).payload as any).value).toBe(REDACTED)

    const stateChangeCmd = {
      type: "state.values.change",
      payload: { changes: [{ path: "user", value: { name: "Alice" } }] },
    } as any
    expect((redactor.redactCommand(stateChangeCmd).payload as any).changes).toBe(REDACTED)

    const valueOnlyConfig: McpRedactionServerConfig = {
      ...DEFAULT_SERVER_CONFIG,
      defaults: { ...DEFAULT_SERVER_CONFIG.defaults, sensitiveKeys: ["value"] },
    }
    const valueOnlyRedactor = createRedactor(mockServer(), valueOnlyConfig)
    const changeRes = valueOnlyRedactor.redactCommand(stateChangeCmd).payload as any
    expect(changeRes.changes[0].value).toBe(REDACTED)
  })

  test("preserves Date instances on cmd.date and matches payload-relative statePathPatterns", () => {
    const config: McpRedactionServerConfig = {
      ...DEFAULT_SERVER_CONFIG,
      defaults: {
        ...DEFAULT_SERVER_CONFIG.defaults,
        statePathPatterns: ["message.hiddenField"],
      },
    }
    const redactor = createRedactor(mockServer(), config)
    const now = new Date("2026-01-01T12:00:00.000Z")
    const cmd = {
      type: "log",
      date: now,
      payload: {
        level: "debug",
        message: { hiddenField: "secret-log-value", visible: "ok" },
      },
    } as any

    const result = redactor.redactCommand(cmd) as any
    expect(result.date).toBeInstanceOf(Date)
    expect(result.date.toISOString()).toBe("2026-01-01T12:00:00.000Z")
    expect(result.payload.message.hiddenField).toBe(REDACTED)
    expect(result.payload.message.visible).toBe("ok")
  })

  test("does not throw on malformed state.values.change payload with __proto__.changes", () => {
    const redactor = createRedactor(mockServer(), DEFAULT_SERVER_CONFIG)
    const cmd = {
      type: "state.values.change",
      payload: JSON.parse('{"__proto__":{"changes":[{"path":"user","value":"x"}]}}'),
    } as any

    expect(() => redactor.redactCommand(cmd)).not.toThrow()
  })

  test("does not match a pair key as a root state path where path tracking is off", () => {
    const redactor = createRedactor(mockServer(), {
      ...DEFAULT_SERVER_CONFIG,
      defaults: { ...DEFAULT_SERVER_CONFIG.defaults, statePathPatterns: ["theme"] },
    })
    const diff = [{ path: "ui.options", value: 1, meta: [["theme", "dark"]] }]
    const result = redactor.redactCommand({ type: "state.action.complete", payload: {}, diff } as any)

    expect((result.diff as any)[0].meta).toEqual([["theme", "dark"]])
  })

  test("does not treat response array indices as state paths in MST patches, state keys, or diffs", () => {
    const config: McpRedactionServerConfig = {
      ...DEFAULT_SERVER_CONFIG,
      defaults: {
        ...DEFAULT_SERVER_CONFIG.defaults,
        statePathPatterns: ["items.0", "0"],
      },
    }
    const redactor = createRedactor(mockServer(), config)

    // MST @APPLY_PATCHES at /items patching /1 (at array index 0) must NOT be hidden by items.0
    const mstCmd = {
      type: "state.action.complete",
      payload: {
        action: {
          name: "@APPLY_PATCHES",
          path: "/items",
          args: [[{ op: "replace", path: "/1", value: "visible" }]],
        },
      },
    } as any
    const mstRes = redactor.redactCommand(mstCmd).payload as any
    expect(mstRes.action.args[0][0]).toEqual({ op: "replace", path: "/1", value: "visible" })

    // state.keys.response key list at root must NOT have index 0 hidden by statePathPatterns: ["0"]
    const keysCmd = {
      type: "state.keys.response",
      payload: { path: "", keys: ["theme", "count"], valid: true },
    } as any
    const keysRes = redactor.redactCommand(keysCmd).payload as any
    expect(keysRes.keys).toEqual(["theme", "count"])

    // diff array entry at index 0 for unrelated path must NOT be hidden by statePathPatterns: ["0"]
    const diffCmd = {
      type: "state.action.complete",
      diff: [{ path: "ui.theme", value: "dark", oldValue: "light" }],
      payload: {
        name: "SET_THEME",
        diff: [{ path: "ui.theme", value: "dark", oldValue: "light" }],
      },
    } as any
    const diffRes = redactor.redactCommand(diffCmd) as any
    expect(diffRes.diff[0]).toEqual({ path: "ui.theme", value: "dark", oldValue: "light" })
    expect(diffRes.payload.diff[0]).toEqual({ path: "ui.theme", value: "dark", oldValue: "light" })
  })
})

describe("redactCommand() — state shapes anchored at their state path", () => {
  const config: McpRedactionServerConfig = {
    ...DEFAULT_SERVER_CONFIG,
    defaults: { ...DEFAULT_SERVER_CONFIG.defaults, statePathPatterns: ["vault.*", "config.keys"] },
  }
  const redactor = createRedactor(mockServer(), config)
  const redactPayload = (type: string, payload: unknown) =>
    redactor.redactCommand({ type, payload } as any).payload as any

  test.each([
    ["a sensitive key", "user.password"],
    ["a sensitive key in another case", "user.Password"],
    ["a descendant of a sensitive key", "session.user.id"],
    ["a wildcard pattern", "vault.pin"],
    ["an exact pattern", "config.keys"],
    ["a descendant of an exact pattern", "config.keys.maps"],
  ])("masks a bare value whose path is %s", (_, path) => {
    expect(redactor.redactState("raw", undefined, path)).toBe(REDACTED)
    expect(redactPayload("state.values.response", { path, value: "raw" }).value).toBe(REDACTED)
  })

  test("leaves a bare value alone when only part of a path segment matches", () => {
    expect(redactor.redactState("raw", undefined, "user.passwordHint")).toBe("raw")
    expect(redactor.redactState("raw", undefined, "config.keysCount")).toBe("raw")
  })

  test("masks a dotted sensitive key that a wildcard subscription put in the path", () => {
    const dotted = createRedactor(mockServer(), {
      ...config,
      defaults: { ...config.defaults, sensitiveKeys: ["com.app.pin"] },
    })
    expect(dotted.redactState("raw", undefined, "storage.com.app.pin")).toBe(REDACTED)
  })

  test("masks key names only where the whole subtree is masked", () => {
    const keysAt = (path: string | null, keys: unknown) =>
      redactPayload("state.keys.response", { path, keys, valid: true }).keys

    expect(keysAt("vault", ["pin"])).toEqual(["pin"])
    expect(keysAt(null, ["user", "vault"])).toEqual(["user", "vault"])
    expect(keysAt("session", ["ada@example.com"])).toBe(REDACTED)
    expect(keysAt("config.keys", ["maps"])).toBe(REDACTED)
  })

  test("masks MST snapshots and patches in action args", () => {
    const argsOf = (name: string, path: string, args: unknown[]) =>
      redactPayload("state.action.complete", { name, action: { name, path, args } }).action.args

    expect(argsOf("@APPLY_SNAPSHOT", "", [{ vault: { pin: "raw" } }])).toEqual([
      { vault: { pin: REDACTED } },
    ])
    expect(argsOf("@APPLY_SNAPSHOT", "/vault", [{ pin: "raw" }])).toEqual([{ pin: REDACTED }])
    expect(
      argsOf("@APPLY_PATCHES", "/user", [
        [
          { op: "replace", path: "/password", value: "raw" },
          { op: "replace", path: "/name", value: "Ada" },
        ],
      ])
    ).toEqual([
      [
        { op: "replace", path: "/password", value: REDACTED },
        { op: "replace", path: "/name", value: "Ada" },
      ],
    ])
  })

  test("masks a diff sent beside the payload", () => {
    const diff = [{ type: "CHANGE", path: ["user", "password"], value: "raw", oldValue: "old" }]
    const result = redactor.redactCommand({ type: "state.action.complete", payload: {}, diff } as any)
    expect(result.diff).toEqual([
      { type: "CHANGE", path: ["user", "password"], value: REDACTED, oldValue: REDACTED },
    ])
  })

  test("does not throw on malformed state.action.complete payload with __proto__.action", () => {
    const payload = JSON.parse('{"__proto__":{"action":{"path":"/user","args":[]}}}')

    expect(() => redactPayload("state.action.complete", payload)).not.toThrow()
  })

  describe("with a malformed path", () => {
    const noString = { toString: 1, valueOf: 1 }

    test.each([
      ["an object segment", ["vault", noString]],
      ["a null segment", ["vault", null]],
      ["a nested array segment", [["vault", "pin"]]],
      ["an object", noString],
      ["a boolean", true],
    ])("masks the values it cannot place: %s", (_, path) => {
      const entry = { type: "CHANGE", path, value: "raw", oldValue: "old" }
      const masked = { value: REDACTED, oldValue: REDACTED }
      const command = { type: "state.action.complete", payload: { diff: [entry] }, diff: [entry] }
      const result = redactor.redactCommand(command as any) as any
      expect(result.diff[0]).toMatchObject(masked)
      expect(result.payload.diff[0]).toMatchObject(masked)

      expect(redactPayload("state.values.response", { path, value: "raw" }).value).toBe(REDACTED)
      expect(redactPayload("state.keys.response", { path, keys: ["raw"] }).keys).toBe(REDACTED)
      expect(
        redactPayload("state.values.change", { changes: [{ path, value: "raw" }] }).changes[0].value
      ).toBe(REDACTED)
      expect(redactor.redactState("raw", undefined, path as any)).toBe(REDACTED)

      const action = { name: "@APPLY_PATCHES", path: "", args: [[{ path, value: "raw" }]] }
      const patched = redactPayload("state.action.complete", { action })
      expect(patched.action.args[0][0].value).toBe(REDACTED)
    })

    test("masks an MST patch whose path has no leading slash", () => {
      const args = [[{ path: "password", value: "raw" }, { path: "name", value: "Ada" }]]
      const action = { name: "@APPLY_PATCHES", path: "/user", args }
      expect(redactPayload("state.action.complete", { action }).action.args[0]).toEqual([
        { path: "password", value: REDACTED },
        { path: "name", value: "Ada" },
      ])
    })

    test("keeps numeric segments and values that have no path", () => {
      const diff = [
        { path: ["items", 0], value: "a" },
        { value: { name: "Ada", password: "raw" } },
      ]
      const result = redactor.redactCommand({ type: "log", payload: {}, diff } as any)
      expect(result.diff).toEqual([
        { path: ["items", 0], value: "a" },
        { value: { name: "Ada", password: REDACTED } },
      ])
    })
  })
})

describe("pruneSeenConnections()", () => {
  test("drops disconnected connections once their buffered events expire or buffer is cleared, while retaining their rules for late events", () => {
    const seen = new Map<number, SeenConnection>([
      [1, { id: 1, clientId: "app-a", mcpRedaction: { additionalRules: { sensitiveKeys: ["pin"] } } }],
      [2, { id: 2, clientId: "app-a" }],
      [3, { id: 3, clientId: "app-a" }],
      [4, { id: 4, clientId: "app-b" }],
    ])
    const pruned = new Map<string, McpRedactionConfig>()

    // Only connection 3 is active; buffer still holds an event from connection 2 (app-a)
    pruneSeenConnections(seen, [{ id: 3 }], [{ connectionId: 2 } as any], pruned)
    expect([...seen.keys()]).toEqual([2, 3])

    // A late event from pruned connection 1 still gets connection 1's rules
    const server = { connections: [{ id: 3, clientId: "app-a" }] } as any
    const redactor = createRedactor(server, DEFAULT_SERVER_CONFIG, seen, pruned)
    expect(redactor.redact({ pin: "1234", ok: 1 }, "app-a", 1)).toEqual({
      pin: REDACTED,
      ok: 1,
    })
    // Active connection 3 does not inherit pruned connection 1's rules
    expect(redactor.redact({ pin: "1234", ok: 1 }, "app-a", 3)).toEqual({
      pin: "1234",
      ok: 1,
    })

    // Once the buffer is cleared, only active connection 3 remains
    pruneSeenConnections(seen, [{ id: 3 }], [], pruned)
    expect([...seen.keys()]).toEqual([3])
  })

  test("does not throw when pruning connections with malformed additionalRules", () => {
    const seen = new Map<number, SeenConnection>([
      [1, { id: 1, clientId: "app-a", mcpRedaction: { additionalRules: { sensitiveKeys: 123 as any } } }],
      [2, { id: 2, clientId: "app-a", mcpRedaction: { additionalRules: { sensitiveKeys: "pin" as any } } }],
    ])
    const pruned = new Map<string, McpRedactionConfig>()

    expect(() => pruneSeenConnections(seen, [], [], pruned)).not.toThrow()
    expect(seen.size).toBe(0)

    const redactor = createRedactor({ connections: [] } as any, DEFAULT_SERVER_CONFIG, seen, pruned)
    expect(redactor.redact({ pin: "1234", ok: 1 }, "app-a", 2)).toEqual({
      pin: REDACTED,
      ok: 1,
    })
  })
})

describe("redactCommand() — rules written against the whole command", () => {
  const redactor = (rules: McpRedactionRules) =>
    createRedactor({ connections: [] } as any, { ...DEFAULT_SERVER_CONFIG, defaults: rules })

  test("applies a payload.* state path rule", () => {
    const command = { type: "log", payload: { message: { pin: "1234" } } }
    const result = redactor({ statePathPatterns: ["payload.message.pin"] }).redactCommand(
      command as any
    )
    expect(result.payload).toEqual({ message: { pin: REDACTED } })
  })

  test("keeps JSON path masks in top-level diff metadata", () => {
    const diff = [{ path: "count", value: 1, meta: '{"pin":"sample","ok":true}' }]
    const result = redactor({ statePathPatterns: ["pin"] }).redactCommand({
      type: "state.action.complete",
      payload: {},
      diff,
    } as any)
    expect(result.diff).toEqual([{ ...diff[0], meta: '{"pin":"[REDACTED]","ok":true}' }])
  })

  test("a back-reference to the command cannot expose its unmasked diff", () => {
    const cmd = {
      type: "log",
      payload: {} as Record<string, unknown>,
      diff: [{ path: "pin", value: "sample" }],
    }
    cmd.payload.owner = cmd
    const result = redactor({ statePathPatterns: ["pin"] }).redactCommand(cmd as any)
    expect(result.payload).toEqual({ owner: { _circular: REDACTED } })
    expect(safeSerialize(result)).not.toContain("sample")
  })

  test("applies key rules to every field of the command", () => {
    const command = { type: "log", payload: {}, diff: [{ path: ["a"], value: "raw" }] }
    expect(redactor({ sensitiveKeys: ["diff"] }).redactCommand(command as any).diff).toBe(REDACTED)

    const important = { type: "log", payload: {}, important: { password: "raw" } }
    expect(
      redactor({ sensitiveKeys: ["password"] }).redactCommand(important as any).important
    ).toEqual({ password: REDACTED })
  })

  test.each([
    ["the command", "payload.value.pin"],
    ["the payload", "value.pin"],
    ["the state tree", "vault.pin"],
  ])("applies a path rule anchored at %s to state data", (_, pattern) => {
    const value = { pin: "1234", name: "Ada" }
    const command = { type: "state.values.response", payload: { path: "vault", value } }
    const result = redactor({ statePathPatterns: [pattern] }).redactCommand(command as any)
    expect((result.payload as any).value).toEqual({ pin: REDACTED, name: "Ada" })
  })

  test("a mask from one anchor does not hide a pair's key from another", () => {
    const value = [["a", "raw"], ["pin", "1234"]]
    const command = { type: "state.values.response", payload: { path: "vault", value } }
    const rules = { statePathPatterns: ["payload.value.0", "vault.pin"] }
    expect((redactor(rules).redactCommand(command as any).payload as any).value).toEqual([
      REDACTED,
      ["pin", REDACTED],
    ])
  })
})

describe("redactCommand() — MST action with a malformed path", () => {
  const redactor = createRedactor({ connections: [] } as any, DEFAULT_SERVER_CONFIG)
  const args = [[{ op: "replace", path: "/password", value: "raw" }]]
  const redactAction = (action: object) =>
    (redactor.redactCommand({ type: "state.action.complete", payload: { action } } as any) as any)
      .payload.action

  test.each([
    ["a path that is not a string", { name: "@APPLY_PATCHES", path: {}, args }],
    ["patches with no path", { name: "@APPLY_PATCHES", args }],
    ["a snapshot with no path", { name: "@APPLY_SNAPSHOT", args: [{ vault: "raw" }] }],
    ["a named action with a null path", { name: "setVault", path: null, args: ["raw"] }],
  ])("masks the args: %s", (_, action) => {
    expect(redactAction(action).args).toBe(REDACTED)
  })

  test("leaves the args of an action that was never an MST one", () => {
    expect(redactAction({ type: "cli/run", args: ["a"] }).args).toEqual(["a"])
  })
})

describe("connection rules after pruning or out-of-order introductions", () => {
  const value = { old: "previous", pin: "1234" }
  const masked = { old: REDACTED, pin: REDACTED }
  const withKey = (id: number, key: string): [number, SeenConnection] => [
    id,
    { id, clientId: "app", mcpRedaction: { additionalRules: { sensitiveKeys: [key] } } },
  ]

  test("a late event from a pruned connection keeps a later connection's rules", () => {
    const seen = new Map([withKey(1, "old"), withKey(2, "pin")])
    const pruned = new Map<string, McpRedactionConfig>()
    pruneSeenConnections(seen, [], [{ connectionId: 2 } as any], pruned)

    const redactor = createRedactor({ connections: [] } as any, DEFAULT_SERVER_CONFIG, seen, pruned)
    expect(redactor.redact(value, "app", 1)).toEqual(masked)
  })

  test("a socket that opened first but introduced itself last still adds its rules", () => {
    // The map is in introduction order; ids are in the order the sockets opened.
    const seen = new Map<number, SeenConnection>([
      [2, { id: 2, clientId: "app" }],
      withKey(1, "pin"),
    ])
    const redactor = createRedactor({ connections: [] } as any, DEFAULT_SERVER_CONFIG, seen)
    expect((redactor.redact(value, "app", 2) as any).pin).toBe(REDACTED)

    pruneSeenConnections(seen, [], [{ connectionId: 2 } as any], new Map())
    expect([...seen.keys()]).toEqual([2, 1])

    // Connection 2 introduced itself first, so events from 1 never need its rules.
    pruneSeenConnections(seen, [], [{ connectionId: 1 } as any], new Map())
    expect([...seen.keys()]).toEqual([1])
  })
})

describe("redactCommand() — MMKV display events", () => {
  const mmkvDisplay = (payload: unknown, rules: McpRedactionRules = {}) =>
    createRedactor(mockServer(), {
      ...DEFAULT_SERVER_CONFIG,
      defaults: { ...DEFAULT_SERVER_CONFIG.defaults, ...rules },
    }).redactCommand({ type: "display", payload } as any).payload as any

  test.each([
    ["a string", "auth_password", "hunter2"],
    ["a number", "user_secret", 1234],
    ["a boolean", "api_token", true],
  ])("masks the value of a sensitive key with %s value", (_label, key, rawValue) => {
    const payload = mmkvDisplay({
      name: "MMKV",
      value: { key, value: rawValue },
      preview: `Set "${key}" to ${rawValue}`,
      important: true,
    })

    expect(payload.value).toEqual({ key, value: REDACTED })
    expect(payload.preview).toBe(`Set "${key}" to [REDACTED]`)
  })

  test("keeps a delete on a sensitive key intact", () => {
    const payload = mmkvDisplay({
      name: "MMKV",
      value: { key: "auth_password", deleted: true },
      preview: 'Deleted "auth_password"',
      important: true,
    })

    expect(payload.value).toEqual({ key: "auth_password", deleted: true })
    expect(payload.preview).toBe('Deleted "auth_password"')
  })

  test("keeps a non-string fallback on a sensitive key intact", () => {
    const payload = mmkvDisplay({
      name: "MMKV",
      value: { key: "auth_password", value: undefined },
      preview: 'Updated "auth_password" (non-string value)',
      important: true,
    })

    expect(payload.value).toEqual({ key: "auth_password", value: undefined })
    expect(payload.preview).toBe('Updated "auth_password" (non-string value)')
  })

  test("masks an unexpected preview on a sensitive key that has a value", () => {
    const payload = mmkvDisplay({
      name: "MMKV",
      value: { key: "auth_password", value: "hunter2" },
      preview: "Stored the auth_password entry",
      important: true,
    })

    expect(payload.preview).toBe(REDACTED)
  })

  test("redacts sensitive fields inside a JSON string value and its preview", () => {
    const payload = mmkvDisplay({
      name: "MMKV",
      value: { key: "app_settings", value: '{"password":"abc","theme":"dark"}' },
      preview: 'Set "app_settings" to {"password":"abc","theme":"dark"}',
      important: true,
    })

    expect(payload.value.value).toBe('{"password":"[REDACTED]","theme":"dark"}')
    expect(payload.preview).toBe('Set "app_settings" to {"password":"[REDACTED]","theme":"dark"}')
  })

  test.each([
    ["a string", "theme", "dark", 'Set "theme" to dark'],
    ["a number", "count", 42, 'Set "count" to 42'],
    ["a boolean", "enabled", true, 'Set "enabled" to true'],
  ])("leaves a non-sensitive key with %s value alone", (_label, key, rawValue, preview) => {
    const payload = mmkvDisplay({
      name: "MMKV",
      value: { key, value: rawValue },
      preview,
      important: true,
    })

    expect(payload.value).toEqual({ key, value: rawValue })
    expect(payload.preview).toBe(preview)
  })

  const theme = {
    name: "MMKV",
    value: { key: "theme", value: "dark" },
    preview: 'Set "theme" to dark',
  }

  test.each([
    ["preview", REDACTED],
    ["value", 'Set "[REDACTED]" to [REDACTED]'],
    ["value.*", 'Set "[REDACTED]" to [REDACTED]'],
    ["value.key", 'Set "[REDACTED]" to dark'],
    ["value.value", 'Set "theme" to [REDACTED]'],
  ])("applies %s at either root to the preview", (path, expected) => {
    for (const pattern of [path, `payload.${path}`]) {
      const payload = mmkvDisplay(theme, { statePathPatterns: [pattern] })
      expect(payload.preview).toBe(expected)
    }
  })

  test("keeps partial masks spanning the preview prefix and value", () => {
    expect(mmkvDisplay(theme, { valuePatterns: ["to dark"] }).preview).toBe('Set "theme" [REDACTED]')
  })

  test("masks the preview when whole-string and field masks disagree", () => {
    const payload = mmkvDisplay(theme, {
      valuePatterns: ["to dark"],
      statePathPatterns: ["payload.value.key"],
    })
    expect(payload.preview).toBe(REDACTED)
  })

  test.each([
    ["?token=sample&ok=1", "?token=[REDACTED]&ok=1"],
    ["before Bearer sample after", "before [REDACTED] after"],
    ['{"Bearer sample":"ok"}', '{"[REDACTED]":"ok"}'],
    ['{"password":"sample"', REDACTED],
  ])("redacts %s in both copies of a stored string", (value, expected) => {
    const payload = mmkvDisplay({
      name: "MMKV",
      value: { key: "prefs", value },
      preview: `Set "prefs" to ${value}`,
    })
    expect(payload.value.value).toBe(expected)
    expect(payload.preview).toBe(`Set "prefs" to ${expected}`)
  })

  test("does not expose JSON beyond the nested string depth limit", () => {
    let value = '{"password":"sample"}'
    for (let i = 0; i < 5; i++) value = JSON.stringify({ nested: value })
    const payload = mmkvDisplay({
      name: "MMKV",
      value: { key: "prefs", value },
      preview: `Set "prefs" to ${value}`,
    })
    expect(safeSerialize(payload)).not.toContain("sample")
  })

  test.each([
    { value: { key: "password" }, preview: "Stored sample" },
    { value: { key: "password", value: 1 }, preview: { text: "sample" } },
    {
      value: { key: "prefs", value: '{"password":"sample"}' },
      preview: 'Saved {"password":"sample"}',
    },
    { value: { key: "prefs", value: "ok" }, preview: 'Set "prefs" to {"password":"sample"' },
    { value: { key: 42, value: "sample" }, preview: 'Set "password" to sample' },
    { value: null, preview: 'Set "password" to sample' },
    { preview: 'Set "password" to sample' },
  ])("does not expose malformed or custom previews in either timeline (%#)", (fields) => {
    const payload = { name: "MMKV", ...fields }
    const result = createRedactor(mockServer(), DEFAULT_SERVER_CONFIG).redactCommand({
      type: "display",
      payload,
    } as any)
    expect(safeSerialize(result)).not.toContain("sample")
    expect(safeSerialize(summarizeCommand(result))).not.toContain("sample")
  })

  test.each([
    'Set "token=sample" to raw',
    'Deleted "token=sample"',
    'Updated "token=sample" (non-string value)',
  ])("redacts the key in %s", (preview) => {
    const payload = mmkvDisplay({
      name: "MMKV",
      value: { key: "token=sample", value: "raw" },
      preview,
    })
    expect(payload.value).toEqual({ key: "token=[REDACTED]", value: REDACTED })
    expect(safeSerialize(payload)).not.toContain("sample")
  })

  test("leaves a non-MMKV display event alone", () => {
    const payload = mmkvDisplay({
      name: "CUSTOM",
      value: { key: "auth_password", value: "hunter2" },
      preview: 'Set "auth_password" to hunter2',
      important: true,
    })

    expect(payload.value).toEqual({ key: "auth_password", value: "hunter2" })
    expect(payload.preview).toBe('Set "auth_password" to hunter2')
  })
})

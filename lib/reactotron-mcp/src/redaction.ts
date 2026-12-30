import type { Command, McpRedactionRules, McpRedactionConfig } from "reactotron-core-contract"
import type ReactotronServer from "reactotron-core-server"

export const REDACTED = "[REDACTED]"

export const DEFAULT_REDACTION_RULES: McpRedactionRules = {
  sensitiveKeys: [
    // Credentials
    "password", "passwd", "pwd",
    "secret", "client_secret", "clientsecret",
    "credentials", "ssn", "creditcard",
    "privatekey", "private_key",
    // API keys
    "apikey", "api_key", "x-api-key",
    // Auth tokens
    "accesstoken", "access_token",
    "refreshtoken", "refresh_token",
    "idtoken", "id_token",
    "token", "bearer", "jwt",
    // Session / CSRF
    "session", "sessionid", "session_id",
    "csrf", "xsrf", "csrf_token", "xsrf_token",
    // HTTP headers
    "authorization", "cookie", "set-cookie", "proxy-authorization",
    "x-auth-token", "x-csrf-token", "x-xsrf-token", "csrf-token",
    "x-forwarded-for", "x-real-ip",
  ],
  statePathPatterns: [],
  valuePatterns: [
    // Bearer tokens
    "Bearer\\s+[A-Za-z0-9\\-._~+/]+=*",
    // JWTs (header.payload[.signature])
    "eyJ[A-Za-z0-9_-]{10,}\\.[A-Za-z0-9_-]{10,}",
    // OpenAI-style keys (also matches our legacy "sk-..." pattern)
    "sk-[a-zA-Z0-9_-]{20,}",
    // Anthropic API keys
    "sk-ant-[a-zA-Z0-9_-]{20,}",
    // GitHub PATs / fine-grained tokens
    "gh[pousr]_[A-Za-z0-9]{30,}",
    // Slack tokens
    "xox[bpoas]-[a-zA-Z0-9\\-]{10,}",
    // AWS access key IDs
    "AKIA[0-9A-Z]{16}",
    // Google API keys
    "AIza[0-9A-Za-z\\-_]{35}",
    // Stripe keys (live/test, secret/publishable/restricted)
    "(?:sk|pk|rk)_(?:test|live)_[A-Za-z0-9]{24,}",
    // PEM-encoded private key blocks (RSA, EC, DSA, OPENSSH, or generic)
    "-----BEGIN (?:RSA |EC |DSA |OPENSSH |PGP )?PRIVATE KEY-----[\\s\\S]+?-----END (?:RSA |EC |DSA |OPENSSH |PGP )?PRIVATE KEY-----",
  ],
}

export interface McpRedactionServerConfig {
  defaults: McpRedactionRules
  allowClientDisable: boolean
  allowClientRemoveRules: boolean
}

export const DEFAULT_SERVER_CONFIG: McpRedactionServerConfig = {
  defaults: DEFAULT_REDACTION_RULES,
  allowClientDisable: false,
  allowClientRemoveRules: false,
}

/**
 * Resolve effective rules by merging server defaults with client config.
 * `additionalRules` apply unconditionally; `disableRedaction` and `removeRules`
 * require the matching server-side permission.
 */
export function resolveEffectiveRules(
  serverConfig: McpRedactionServerConfig,
  clientConfig?: McpRedactionConfig
): McpRedactionRules | null {
  if (!clientConfig) return serverConfig.defaults

  if (clientConfig.disableRedaction && serverConfig.allowClientDisable) {
    return null
  }

  let rules = deepCopyRules(serverConfig.defaults)

  if (clientConfig.removeRules && serverConfig.allowClientRemoveRules) {
    rules = subtractRules(rules, clientConfig.removeRules)
  }

  if (clientConfig.additionalRules) {
    rules = mergeRules(rules, clientConfig.additionalRules)
  }

  return rules
}

/**
 * Get a client's McpRedactionConfig. With no clientId, returns the lone
 * client's config when exactly one is connected, otherwise undefined —
 * resource reads that aggregate across apps must pass clientId per event.
 */
export function getClientRedactionConfig(server: ReactotronServer, clientId?: string): McpRedactionConfig | undefined {
  const connections = server.connections as any[]
  if (clientId) {
    const conn = connections.find((c) => c.clientId === clientId)
    return conn?.mcpRedaction
  }
  if (connections.length === 1) {
    return connections[0]?.mcpRedaction
  }
  return undefined
}

/**
 * Scoped redactor that caches resolved rules per clientId. Create one per
 * MCP request so a multi-event read does one resolve per distinct app.
 */
export interface Redactor {
  /** Redact a generic payload (network entry, log event, action, etc.). */
  redact(data: unknown, clientId?: string): unknown
  /** Redact a state payload anchored at `statePath` (pass "" for full tree). */
  redactState(data: unknown, clientId: string | undefined, statePath: string): unknown
  /** Redact an AsyncStorage mutation payload (storage-key heuristic + deep walk). */
  redactAsyncStorage(data: unknown, clientId?: string): unknown
  /** Redact a full Command using type-specific rules (AsyncStorage keys, statePathPatterns, etc.). */
  redactCommand(cmd: Command): Command
}

const NO_CLIENT = "\0__no_client__"

function normalizeStatePath(path: unknown): string {
  // Redux diffs send the path as an array of segments.
  if (Array.isArray(path)) return path.join(".")
  if (typeof path !== "string" || path === "*") return ""
  return path
}

/** Convert an MST path ("/user/name", a JSON pointer) to a dotted state path. */
function mstPathToStatePath(path: string): string {
  return path
    .split("/")
    .filter(Boolean)
    .map((segment) => segment.replace(/~1/g, "/").replace(/~0/g, "~"))
    .join(".")
}

function isObject(value: unknown): value is Record<string, any> {
  return value !== null && typeof value === "object"
}

/** Re-redact `field` with paths anchored at `statePath`, not the payload root. */
function reanchorField(
  original: unknown,
  redacted: unknown,
  field: string,
  statePath: string,
  parsed: ParsedRules
): void {
  if (!isObject(original) || !isObject(redacted)) return
  if (field in original && redacted[field] !== REDACTED) {
    redacted[field] = redactWithParsed(original[field], parsed, statePath)
  }
}

/**
 * Whether a state.keys.response `keys` value really is a list of key names.
 * Older reactotron-redux versions answer a values request that has no path
 * with a keys response whose `keys` is the whole state.
 */
export function isKeyList(keys: unknown): keys is string[] {
  return Array.isArray(keys) && keys.every((key) => typeof key === "string")
}

function withoutPaths(parsed: ParsedRules): ParsedRules {
  return parsed.trackPaths ? { ...parsed, trackPaths: false } : parsed
}

function redactStateKeys(keys: unknown, parsed: ParsedRules, statePath: string): unknown {
  if (!isKeyList(keys)) return redactWithParsed(keys, parsed, statePath)
  // Anchoring the list itself would mask names under "vault.*" that a state snapshot shows.
  return isRedactedStatePath(statePath, parsed) ? REDACTED : redactWithParsed(keys, withoutPaths(parsed))
}

/** Redact a Redux state diff, where each entry's path names its bare values. */
function redactDiff(diff: unknown, parsed: ParsedRules): unknown {
  if (!Array.isArray(diff)) return redactWithParsed(diff, parsed)
  const redacted = redactWithParsed(diff, withoutPaths(parsed))
  if (Array.isArray(redacted)) {
    redacted.forEach((entry, i) => {
      const statePath = normalizeStatePath(diff[i]?.path)
      reanchorField(diff[i], entry, "value", statePath, parsed)
      reanchorField(diff[i], entry, "oldValue", statePath, parsed)
    })
  }
  return redacted
}

/** Redact MST action args, which hold state relative to the node at the action's path. */
function redactMstArgs(action: Record<string, any>, parsed: ParsedRules): unknown {
  const nodePath = mstPathToStatePath(action.path)
  const redactArg = (arg: unknown) => redactWithParsed(arg, parsed, nodePath)

  if (action.name !== "@APPLY_PATCHES") return action.args.map(redactArg)

  return action.args.map((patches: unknown) => {
    if (!Array.isArray(patches)) return redactArg(patches)
    if (isRedactedStatePath(nodePath, parsed)) return REDACTED
    const redacted = redactWithParsed(patches, withoutPaths(parsed))
    if (Array.isArray(redacted)) {
      redacted.forEach((patch, i) => {
        const statePath = mstPathToStatePath(`${action.path}${patches[i]?.path ?? ""}`)
        reanchorField(patches[i], patch, "value", statePath, parsed)
      })
    }
    return redacted
  })
}

export function createRedactor(
  server: ReactotronServer,
  serverRedactionConfig: McpRedactionServerConfig,
): Redactor {
  const cache = new Map<string, ParsedRules | null>()

  function parsedFor(clientId?: string): ParsedRules | null {
    const key = clientId ?? NO_CLIENT
    if (cache.has(key)) return cache.get(key)!
    const clientConfig = getClientRedactionConfig(server, clientId)
    const rules = resolveEffectiveRules(serverRedactionConfig, clientConfig)
    const parsed = rules ? parseRules(rules) : null
    cache.set(key, parsed)
    return parsed
  }

  const redactor: Redactor = {
    redact(data, clientId) {
      const parsed = parsedFor(clientId)
      return parsed ? redactWithParsed(data, parsed) : data
    },
    redactState(data, clientId, statePath) {
      const parsed = parsedFor(clientId)
      return parsed ? redactWithParsed(data, parsed, normalizeStatePath(statePath)) : data
    },
    redactAsyncStorage(data, clientId) {
      const parsed = parsedFor(clientId)
      if (!parsed) return data
      return redactWithParsed(redactAsyncStorageWithParsed(data, parsed), parsed)
    },
    redactCommand(cmd) {
      const parsed = parsedFor(cmd.clientId)
      if (!parsed) return cmd

      const diff = redactDiff(cmd.diff, parsed)

      if (parsed.sensitiveKeysLower.has("payload")) {
        return { ...cmd, diff, payload: REDACTED } as Command
      }

      const payload = cmd.payload as any
      const redactedPayload = redactWithParsed(payload, parsed) as any

      if (isObject(payload) && isObject(redactedPayload)) {
        if (cmd.type === "asyncStorage.mutation") {
          if ("data" in payload && redactedPayload.data !== REDACTED) {
            redactedPayload.data = redactWithParsed(
              redactAsyncStorageWithParsed(payload.data, parsed),
              parsed
            )
          }
        } else if (cmd.type === "state.values.response") {
          reanchorField(payload, redactedPayload, "value", normalizeStatePath(payload.path), parsed)
        } else if (cmd.type === "state.keys.response") {
          if ("keys" in payload && redactedPayload.keys !== REDACTED) {
            redactedPayload.keys = redactStateKeys(
              payload.keys,
              parsed,
              normalizeStatePath(payload.path)
            )
          }
        } else if (cmd.type === "state.backup.response") {
          reanchorField(payload, redactedPayload, "state", "", parsed)
        } else if (cmd.type === "state.action.complete") {
          if ("diff" in payload && redactedPayload.diff !== REDACTED) {
            redactedPayload.diff = redactDiff(payload.diff, parsed)
          }
          const { action } = payload
          const redactedAction = redactedPayload.action
          if (
            isObject(action) &&
            isObject(redactedAction) &&
            typeof action.path === "string" &&
            Array.isArray(action.args) &&
            redactedAction.args !== REDACTED
          ) {
            redactedAction.args = redactMstArgs(action, parsed)
          }
        } else if (
          cmd.type === "state.values.change" &&
          Array.isArray(payload.changes) &&
          Array.isArray(redactedPayload.changes)
        ) {
          redactedPayload.changes.forEach((entry: unknown, i: number) =>
            reanchorField(
              payload.changes[i],
              entry,
              "value",
              normalizeStatePath(payload.changes[i]?.path),
              parsed
            )
          )
        }
      }

      return { ...cmd, diff, payload: redactedPayload } as Command
    },
  }

  return redactor
}

function deepCopyRules(rules: McpRedactionRules): McpRedactionRules {
  return {
    sensitiveKeys: rules.sensitiveKeys ? [...rules.sensitiveKeys] : [],
    statePathPatterns: rules.statePathPatterns ? [...rules.statePathPatterns] : [],
    valuePatterns: rules.valuePatterns ? [...rules.valuePatterns] : [],
  }
}

function mergeRules(base: McpRedactionRules, additional: McpRedactionRules): McpRedactionRules {
  return {
    sensitiveKeys: dedupe([...(base.sensitiveKeys ?? []), ...(additional.sensitiveKeys ?? [])]),
    statePathPatterns: dedupe([...(base.statePathPatterns ?? []), ...(additional.statePathPatterns ?? [])]),
    valuePatterns: dedupe([...(base.valuePatterns ?? []), ...(additional.valuePatterns ?? [])]),
  }
}

function subtractRules(base: McpRedactionRules, remove: McpRedactionRules): McpRedactionRules {
  const removeLower = (arr: string[]) => new Set(arr.map((s) => s.toLowerCase()))

  const removeKeys = removeLower(remove.sensitiveKeys ?? [])
  const removePaths = new Set(remove.statePathPatterns ?? [])
  const removePatterns = new Set(remove.valuePatterns ?? [])

  return {
    sensitiveKeys: (base.sensitiveKeys ?? []).filter((k) => !removeKeys.has(k.toLowerCase())),
    statePathPatterns: (base.statePathPatterns ?? []).filter((p) => !removePaths.has(p)),
    valuePatterns: (base.valuePatterns ?? []).filter((p) => !removePatterns.has(p)),
  }
}

function dedupe(arr: string[]): string[] {
  return [...new Set(arr)]
}

const MAX_JSON_STRING_DEPTH = 5
const MAX_JSON_PARSE_LENGTH = 1_000_000

/** Precomputed form of a rules object, reused across redact() calls. */
interface ParsedRules {
  sensitiveKeysLower: Set<string>
  /** All valuePatterns folded into a single alternation; null when no valid patterns. */
  combinedValueRegex: RegExp | null
  statePathPatterns: string[]
  /** Cached `statePathPatterns.length > 0` — gates path-string allocation. */
  trackPaths: boolean
}

/**
 * Validate each pattern individually so one bad regex doesn't kill the rest,
 * then fold the survivors into a single alternation for one-pass matching.
 */
function compileCombinedValueRegex(patterns: string[]): RegExp | null {
  const valid: string[] = []
  for (const pattern of patterns) {
    try {
      new RegExp(pattern)
      valid.push(pattern)
    } catch {
      // Invalid regex — skip
    }
  }
  if (valid.length === 0) return null
  try {
    return new RegExp(valid.map((p) => `(?:${p})`).join("|"), "g")
  } catch {
    return null
  }
}

function parseRules(rules: McpRedactionRules): ParsedRules {
  const statePathPatterns = rules.statePathPatterns ?? []
  return {
    sensitiveKeysLower: new Set((rules.sensitiveKeys ?? []).map((k) => k.toLowerCase())),
    combinedValueRegex: compileCombinedValueRegex(rules.valuePatterns ?? []),
    statePathPatterns,
    trackPaths: statePathPatterns.length > 0,
  }
}

/** Per-call state threaded through recursion. */
interface RedactionContext {
  parsed: ParsedRules
  seen: Set<unknown>
  jsonStringDepth: number
}

function makeContext(parsed: ParsedRules, jsonStringDepth = 0): RedactionContext {
  return { parsed, seen: new Set<unknown>(), jsonStringDepth }
}

/**
 * Deep-walk an object and redact sensitive values (returns a new object).
 * Handles circular references by tracking seen objects.
 */
export function redact(data: unknown, rules: McpRedactionRules, currentPath = ""): unknown {
  return redactWithParsed(data, parseRules(rules), currentPath)
}

function redactWithParsed(data: unknown, parsed: ParsedRules, currentPath = ""): unknown {
  if (currentPath && isRedactedStatePath(currentPath, parsed)) return REDACTED
  return redactValue(data, makeContext(parsed), currentPath)
}

function redactValue(data: unknown, ctx: RedactionContext, currentPath: string): unknown {
  if (data === null || data === undefined) return data

  if (
    currentPath &&
    ctx.parsed.trackPaths &&
    matchesStatePath(currentPath, ctx.parsed.statePathPatterns)
  ) {
    return REDACTED
  }

  if (typeof data === "string") {
    return redactStringValue(data, ctx)
  }

  if (typeof data !== "object") return data
  if (data instanceof Date) return data

  if (Array.isArray(data)) {
    if (ctx.seen.has(data)) return [REDACTED]
    ctx.seen.add(data)
    // Maps and React Native FormData fields arrive as a list of [key, value] pairs.
    const isPairList = data.every((item) => Array.isArray(item) && item.length === 2)
    const items = data.map((item, i) => {
      const itemPath = ctx.parsed.trackPaths ? joinPath(currentPath, String(i)) : ""
      const redacted = redactValue(item, ctx, itemPath)
      if (isPairList && Array.isArray(redacted) && isRedactedKey(item[0], ctx, currentPath)) {
        redacted[1] = REDACTED
      }
      return redacted
    })
    ctx.seen.delete(data)
    return items
  }

  return redactObject(data as Record<string, unknown>, ctx, currentPath)
}

function joinPath(parent: string, key: string): string {
  return parent ? `${parent}.${key}` : key
}

/** Whether a rule masks the value stored under `key` in the container at `currentPath`. */
function isRedactedKey(key: unknown, ctx: RedactionContext, currentPath: string): boolean {
  if (typeof key !== "string") return false
  const { sensitiveKeysLower, statePathPatterns, trackPaths } = ctx.parsed
  return (
    sensitiveKeysLower.has(key.toLowerCase()) ||
    (trackPaths && matchesStatePath(joinPath(currentPath, key), statePathPatterns))
  )
}

function redactObject(
  obj: Record<string, unknown>,
  ctx: RedactionContext,
  currentPath: string,
): Record<string, unknown> {
  if (ctx.seen.has(obj)) return { _circular: REDACTED }
  ctx.seen.add(obj)

  const result: Record<string, unknown> = {}
  const sensitiveKeysLower = ctx.parsed.sensitiveKeysLower
  const trackPaths = ctx.parsed.trackPaths

  for (const [key, value] of Object.entries(obj)) {
    // Common case first — most keys aren't path-pattern matches.
    if (sensitiveKeysLower.has(key.toLowerCase())) {
      result[key] = REDACTED
      continue
    }

    if (trackPaths) {
      const childPath = currentPath ? `${currentPath}.${key}` : key
      if (matchesStatePath(childPath, ctx.parsed.statePathPatterns)) {
        result[key] = REDACTED
        continue
      }
      result[key] = redactValue(value, ctx, childPath)
    } else {
      result[key] = redactValue(value, ctx, "")
    }
  }

  ctx.seen.delete(obj)
  return result
}

function redactStringValue(value: string, ctx: RedactionContext): string {
  let result = value
  const { sensitiveKeysLower, combinedValueRegex } = ctx.parsed

  // Detect JSON strings and redact their contents by parsing → redacting → re-stringifying.
  // Guarded by depth limit (nested JSON.stringify layers) and size limit (avoid parsing huge strings).
  if (ctx.jsonStringDepth < MAX_JSON_STRING_DEPTH && result.length <= MAX_JSON_PARSE_LENGTH) {
    const trimmed = result.trim()
    if ((trimmed.startsWith("{") && trimmed.endsWith("}")) || (trimmed.startsWith("[") && trimmed.endsWith("]"))) {
      try {
        const parsed = JSON.parse(result)
        if (typeof parsed === "object" && parsed !== null) {
          const innerCtx = makeContext(ctx.parsed, ctx.jsonStringDepth + 1)
          return JSON.stringify(redactValue(parsed, innerCtx, ""))
        }
      } catch {
        // Not valid JSON — fall through to other redaction strategies
      }
    }
  }

  // Redact URL query parameters whose names match sensitiveKeys
  if (sensitiveKeysLower.size > 0) {
    if (result.includes("?")) {
      result = redactUrlQueryParams(result, sensitiveKeysLower)
    } else if (looksLikeFormEncoded(result)) {
      result = redactParams(result, sensitiveKeysLower)
    }
  }

  if (combinedValueRegex) {
    combinedValueRegex.lastIndex = 0
    result = result.replace(combinedValueRegex, REDACTED)
  }
  return result
}

/**
 * Detect a form-urlencoded body string (e.g. "user=alice&password=x"). The
 * strict `^k=v(&k=v)*$` anchor avoids false positives on prose like "x=5".
 */
const FORM_ENCODED_RE = /^[\w.\-+~*[\]%]+=[^&]*(?:&[\w.\-+~*[\]%]+=[^&]*)*$/
function looksLikeFormEncoded(value: string): boolean {
  if (!value || value.length > 8192) return false
  return FORM_ENCODED_RE.test(value)
}

/** Redact matching parameters in a form body or URL query string. */
function redactParams(value: string, sensitiveKeysLower: Set<string>): string {
  return value.split("&").map((param) => {
    const eqIndex = param.indexOf("=")
    if (eqIndex === -1) return param
    const name = param.slice(0, eqIndex)
    if (sensitiveKeysLower.has(name.toLowerCase())) {
      return `${name}=${REDACTED}`
    }
    return param
  }).join("&")
}

/** Redact query parameter values in URLs where the param name matches sensitiveKeys. */
function redactUrlQueryParams(value: string, sensitiveKeysLower: Set<string>): string {
  const qIndex = value.indexOf("?")
  if (qIndex === -1) return value

  const base = value.slice(0, qIndex + 1)
  const queryString = value.slice(qIndex + 1)

  // Handle fragment after query string
  const hashIndex = queryString.indexOf("#")
  const qs = hashIndex === -1 ? queryString : queryString.slice(0, hashIndex)
  const fragment = hashIndex === -1 ? "" : queryString.slice(hashIndex)

  return base + redactParams(qs, sensitiveKeysLower) + fragment
}

/**
 * Whether a rule masks the value at `statePath` or one of its ancestors. The
 * walk only checks keys below its starting point, so a bare value needs this.
 */
function isRedactedStatePath(statePath: string, parsed: ParsedRules): boolean {
  // Compare whole segments, but as a substring: a key can itself contain dots.
  const dotted = `.${statePath.toLowerCase()}.`
  for (const key of parsed.sensitiveKeysLower) {
    if (dotted.includes(`.${key}.`)) return true
  }
  return matchesStatePath(statePath, parsed.statePathPatterns)
}

function matchesStatePath(currentPath: string, patterns: string[]): boolean {
  for (const pattern of patterns) {
    if (pattern.endsWith(".*")) {
      const prefix = pattern.slice(0, -2)
      // "auth.tokens.*" matches "auth.tokens.access" but NOT "auth.tokens" itself
      if (currentPath.startsWith(prefix + ".") && currentPath.length > prefix.length + 1) {
        return true
      }
    } else if (currentPath === pattern || currentPath.startsWith(pattern + ".")) {
      return true
    }
  }
  return false
}

/**
 * Check whether a storage key (e.g. "auth:password", "auth_password", "user.api_key")
 * contains any sensitive key name as a case-insensitive substring.
 */
function storageKeyIsSensitive(storageKey: string, sensitiveKeysLower: Set<string>): boolean {
  const keyLower = storageKey.toLowerCase()
  for (const sensitive of sensitiveKeysLower) {
    if (keyLower.includes(sensitive)) return true
  }
  return false
}

/**
 * Redact AsyncStorage mutation payloads. The storage key carries the
 * sensitive name (not any payload field), so this branches by wire shape
 * (`{ key, value }`, `{ pairs: [[k, v], ...] }`) and tests the key against
 * sensitiveKeys before redacting the corresponding value.
 */
export function redactAsyncStorageData(data: unknown, rules: McpRedactionRules): unknown {
  if (data === null || data === undefined) return data
  return redactAsyncStorageWithParsed(data, parseRules(rules))
}

function redactAsyncStorageWithParsed(data: unknown, parsed: ParsedRules): unknown {
  if (parsed.sensitiveKeysLower.size === 0) return data
  return redactAsyncStorageItem(data, makeContext(parsed))
}

function redactAsyncStorageItem(data: unknown, ctx: RedactionContext): unknown {
  const sensitiveKeysLower = ctx.parsed.sensitiveKeysLower

  // [key, value] tuple from a multiSet/multiMerge `pairs` entry.
  if (Array.isArray(data) && data.length === 2 && typeof data[0] === "string") {
    const [key, value] = data as [string, unknown]
    if (storageKeyIsSensitive(key, sensitiveKeysLower)) return [key, REDACTED]
    if (typeof value === "string") return [key, redactStringValue(value, ctx)]
    return data
  }

  if (typeof data === "object" && data !== null) {
    const obj = data as Record<string, unknown>

    // multiSet / multiMerge: { pairs: [[key, value], ...] }
    if (Array.isArray(obj.pairs)) {
      return { ...obj, pairs: obj.pairs.map((p) => redactAsyncStorageItem(p, ctx)) }
    }

    // setItem / mergeItem: { key, value }
    if ("key" in obj && typeof obj.key === "string") {
      const result = { ...obj }
      if (storageKeyIsSensitive(obj.key, sensitiveKeysLower) && "value" in obj) {
        result.value = REDACTED
      } else if ("value" in obj && typeof obj.value === "string") {
        result.value = redactStringValue(obj.value as string, ctx)
      }
      return result
    }
  }

  return data
}

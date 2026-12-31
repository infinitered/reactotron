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

  let rules = copyValidRules(serverConfig.defaults)

  if (clientConfig.removeRules && serverConfig.allowClientRemoveRules) {
    rules = subtractRules(rules, copyValidRules(clientConfig.removeRules))
  }

  if (clientConfig.additionalRules) {
    rules = mergeRules(rules, copyValidRules(clientConfig.additionalRules))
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

/** A connection's redaction config, kept after it closes because its events stay buffered. */
export interface SeenConnection {
  id: number
  clientId: string
  mcpRedaction?: McpRedactionConfig
}

/**
 * Scoped redactor that caches resolved rules per connection. Create one per
 * MCP request so a multi-event read does one resolve per distinct app.
 *
 * Pass the `connectionId` of any data that came from an event. Without it, the
 * rules come from the app's live connection, which may not be the one that sent it.
 */
export interface Redactor {
  /** Redact a generic payload (network entry, log event, action, etc.). */
  redact(data: unknown, clientId?: string, connectionId?: number): unknown
  /** Redact a state payload anchored at `statePath` (pass "" for full tree). */
  redactState(
    data: unknown,
    clientId: string | undefined,
    statePath: string,
    connectionId?: number
  ): unknown
  /** Redact an AsyncStorage mutation payload (storage-key heuristic + deep walk). */
  redactAsyncStorage(data: unknown, clientId?: string, connectionId?: number): unknown
  /** Redact a full Command using type-specific rules (AsyncStorage keys, statePathPatterns, etc.). */
  redactCommand(cmd: Command): Command
}

const NO_CLIENT = "\0__no_client__"

function isStringOrNumber(value: unknown): value is string | number {
  return typeof value === "string" || typeof value === "number"
}

/** The dotted form of a state path, or null when it is malformed. No path means the root. */
function normalizeStatePath(path: unknown): string | null {
  if (path === undefined || path === null || path === "*") return ""
  // Redux diffs send the path as an array of segments.
  const segments = Array.isArray(path) ? path : [path]
  return segments.every(isStringOrNumber) ? segments.join(".") : null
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

/** Redact state found at `statePath`. A malformed path matches no rule, so its data is masked. */
function redactAtStatePath(data: unknown, parsed: ParsedRules, statePath: string | null): unknown {
  return statePath === null ? REDACTED : redactWithParsed(data, parsed, statePath)
}

/**
 * Combine two redactions of the same data, so a value that either one masked stays masked.
 * Where strings differ, `b` wins, so `b` must be the redaction that applied path rules throughout.
 */
function mergeMasks(a: unknown, b: unknown): unknown {
  if (a === REDACTED || b === REDACTED) return REDACTED
  // Both redactions keep the same Date instance, which must not be walked as an object.
  if (a === b || !isObject(a) || !isObject(b)) return b
  if (Array.isArray(b)) return b.map((item, i) => mergeMasks(a[i], item))
  return Object.fromEntries(Object.entries(b).map(([key, value]) => [key, mergeMasks(a[key], value)]))
}

/** Also redact `field` with paths anchored at `statePath`, not only the payload root. */
function reanchorField(
  original: unknown,
  redacted: unknown,
  field: string,
  statePath: string | null,
  parsed: ParsedRules
): void {
  if (!isObject(original) || !isObject(redacted)) return
  if (field in original && redacted[field] !== REDACTED) {
    redacted[field] = mergeMasks(
      redacted[field],
      redactAtStatePath(original[field], parsed, statePath)
    )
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

function redactStateKeys(keys: unknown, parsed: ParsedRules, statePath: string | null): unknown {
  if (statePath === null) return REDACTED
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

/** Whether an action came from MST, even when its path is malformed or missing. */
function isMstAction(action: Record<string, any>): boolean {
  return (
    action.path !== undefined ||
    action.name === "@APPLY_PATCHES" ||
    action.name === "@APPLY_SNAPSHOT"
  )
}

/** Redact MST action args, which hold state relative to the node at the action's path. */
function redactMstArgs(action: Record<string, any>, parsed: ParsedRules): unknown {
  if (typeof action.path !== "string") return REDACTED
  const nodePath = mstPathToStatePath(action.path)
  const redactArg = (arg: unknown) => redactWithParsed(arg, parsed, nodePath)

  if (action.name !== "@APPLY_PATCHES") return action.args.map(redactArg)

  return action.args.map((patches: unknown) => {
    if (!Array.isArray(patches)) return redactArg(patches)
    if (isRedactedStatePath(nodePath, parsed)) return REDACTED
    const redacted = redactWithParsed(patches, withoutPaths(parsed))
    if (Array.isArray(redacted)) {
      redacted.forEach((patch, i) => {
        const patchPath = patches[i]?.path ?? ""
        const statePath = isStringOrNumber(patchPath)
          ? mstPathToStatePath(`${action.path}/${patchPath}`)
          : null
        reanchorField(patches[i], patch, "value", statePath, parsed)
      })
    }
    return redacted
  })
}

function mergePrunedConfig(
  a: McpRedactionConfig | undefined,
  b: McpRedactionConfig | undefined,
): McpRedactionConfig {
  const rulesA = a?.additionalRules ? copyValidRules(a.additionalRules) : undefined
  const rulesB = b?.additionalRules ? copyValidRules(b.additionalRules) : undefined
  const additionalRules =
    rulesA && rulesB ? mergeRules(rulesA, rulesB) : rulesA ?? rulesB
  return {
    ...(additionalRules ? { additionalRules } : {}),
    disableRedaction: Boolean(a?.disableRedaction) && Boolean(b?.disableRedaction),
  }
}

/**
 * Drop disconnected entries from `seenConnections` once no buffered command
 * references them or an earlier connection of the same app, folding their
 * rules into `prunedConfigs` so late events from replaced sockets stay covered.
 *
 * `seenConnections` must be in the order the apps introduced themselves. Ids do not
 * give that order, because the relay assigns an id as soon as a socket opens.
 */
export function pruneSeenConnections(
  seenConnections: Map<number, SeenConnection>,
  activeConnections: ReadonlyArray<{ id: number }>,
  commandBuffer: ReadonlyArray<Command>,
  prunedConfigs?: Map<string, McpRedactionConfig>,
): void {
  const activeIds = new Set(activeConnections.map((c) => c.id))
  const bufferedIds = new Set(commandBuffer.map((cmd) => cmd.connectionId))
  const bufferedClients = new Set<string>()

  for (const [id, conn] of seenConnections) {
    if (bufferedIds.has(id)) bufferedClients.add(conn.clientId)
    if (activeIds.has(id) || bufferedClients.has(conn.clientId)) continue
    if (prunedConfigs) {
      const prev = prunedConfigs.get(conn.clientId)
      prunedConfigs.set(
        conn.clientId,
        prev ? mergePrunedConfig(prev, conn.mcpRedaction) : mergePrunedConfig(conn.mcpRedaction, conn.mcpRedaction)
      )
    }
    seenConnections.delete(id)
  }
}

export function createRedactor(
  server: ReactotronServer,
  serverRedactionConfig: McpRedactionServerConfig,
  seenConnections: ReadonlyMap<number, SeenConnection> = new Map(),
  prunedConfigs: ReadonlyMap<string, McpRedactionConfig> = new Map(),
): Redactor {
  const cache = new Map<string | number, ParsedRules | null>()

  /**
   * An event gets the rules of the connection that sent it plus those of the
   * app's later connections, so a reconnect can add rules but never drop them.
   * A pruned sender's place in that order is gone, so its events get them all.
   */
  function rulesFor(clientId?: string, connectionId?: number): McpRedactionRules | null {
    const sender = connectionId === undefined ? undefined : seenConnections.get(connectionId)
    const appId = sender ? sender.clientId : clientId
    const connections = [...seenConnections.values()].filter((c) => c.clientId === appId)

    let configs: (McpRedactionConfig | undefined)[]
    if (sender) {
      configs = connections.slice(connections.indexOf(sender)).map((c) => c.mcpRedaction)
    } else {
      configs = [getClientRedactionConfig(server, clientId)]
      if (connectionId !== undefined && clientId) {
        configs.push(...connections.map((c) => c.mcpRedaction))
        const pruned = prunedConfigs.get(clientId)
        if (pruned) configs.push(pruned)
      }
    }

    return configs
      .map((config) => resolveEffectiveRules(serverRedactionConfig, config))
      .reduce((a, b) => (a && b ? mergeRules(a, b) : a ?? b))
  }

  function parsedFor(clientId?: string, connectionId?: number): ParsedRules | null {
    const key = connectionId ?? clientId ?? NO_CLIENT
    const cached = cache.get(key)
    if (cached !== undefined) return cached
    const rules = rulesFor(clientId, connectionId)
    const parsed = rules ? parseRules(rules) : null
    cache.set(key, parsed)
    return parsed
  }

  return {
    redact(data, clientId, connectionId) {
      const parsed = parsedFor(clientId, connectionId)
      return parsed ? redactWithParsed(data, parsed) : data
    },
    redactState(data, clientId, statePath, connectionId) {
      const parsed = parsedFor(clientId, connectionId)
      return parsed ? redactAtStatePath(data, parsed, normalizeStatePath(statePath)) : data
    },
    redactAsyncStorage(data, clientId, connectionId) {
      const parsed = parsedFor(clientId, connectionId)
      return parsed ? redactAsyncStorageMutation(data, parsed) : data
    },
    redactCommand(cmd) {
      const parsed = parsedFor(cmd.clientId, cmd.connectionId)
      if (!parsed) return cmd

      const payload = cmd.payload
      const redactedPayload = redactWithParsed(payload, parsed)

      if (isObject(payload) && isObject(redactedPayload)) {
        if (cmd.type === "asyncStorage.mutation") {
          if ("data" in payload && redactedPayload.data !== REDACTED) {
            redactedPayload.data = mergeMasks(
              redactedPayload.data,
              redactAsyncStorageMutation(payload.data, parsed)
            )
          }
        } else if (cmd.type === "state.values.response") {
          reanchorField(payload, redactedPayload, "value", normalizeStatePath(payload.path), parsed)
        } else if (cmd.type === "state.keys.response") {
          if ("keys" in payload && redactedPayload.keys !== REDACTED) {
            redactedPayload.keys = mergeMasks(
              redactStateKeys(payload.keys, parsed, normalizeStatePath(payload.path)),
              redactedPayload.keys
            )
          }
        } else if (cmd.type === "state.backup.response") {
          reanchorField(payload, redactedPayload, "state", "", parsed)
        } else if (cmd.type === "state.action.complete") {
          if ("diff" in payload && redactedPayload.diff !== REDACTED) {
            redactedPayload.diff = mergeMasks(
              redactDiff(payload.diff, parsed),
              redactedPayload.diff
            )
          }
          const { action } = payload
          const redactedAction = redactedPayload.action
          if (
            isObject(action) &&
            isObject(redactedAction) &&
            isMstAction(action) &&
            Array.isArray(action.args) &&
            redactedAction.args !== REDACTED
          ) {
            redactedAction.args = mergeMasks(redactMstArgs(action, parsed), redactedAction.args)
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

      // A rule can also be written against the whole command, such as "payload.message.pin".
      const result = mergeMasks(
        { ...cmd, diff: redactDiff(cmd.diff, parsed), payload: redactedPayload },
        redactWithParsed(cmd, parsed)
      ) as Command
      if (cmd.type === "display" && isObject(payload) && isObject(result.payload)) {
        redactMmkvDisplay(payload, result.payload, parsed)
      }
      return result
    },
  }
}

/** Copy the usable rules. An app's rules arrive over the wire, so they can have any shape. */
function copyValidRules(rules: McpRedactionRules): McpRedactionRules {
  const validRules = (list: unknown) =>
    (Array.isArray(list) ? list : [list]).filter(isStringOrNumber).map(String)

  return {
    sensitiveKeys: validRules(rules.sensitiveKeys),
    statePathPatterns: validRules(rules.statePathPatterns),
    valuePatterns: validRules(rules.valuePatterns),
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
/** How a non-empty JSON object or array starts. Text such as "[info] ..." does not match. */
const JSON_START_RE = /^(?:\{\s*"|\[\s*(?:["{[]|(?:-?\d[\d.eE+-]*|true|false|null)\s*,))/

/** Precomputed form of a rules object, reused across redact() calls. */
interface ParsedRules {
  sensitiveKeysLower: Set<string>
  valueRegexes: { all: RegExp[]; custom: RegExp[] }
  statePathPatterns: string[]
  /** Cached `statePathPatterns.length > 0` — gates path-string allocation. */
  trackPaths: boolean
}

// Only the built-in, capture-free patterns can share a fast negative check.
const BUILTIN_PATTERNS = new Set(DEFAULT_REDACTION_RULES.valuePatterns)
const HAS_BUILTIN_TOKEN = new RegExp([...BUILTIN_PATTERNS].join("|"))

function compileValueRegexes(patterns: string[]): ParsedRules["valueRegexes"] {
  const all: RegExp[] = []
  const custom: RegExp[] = []
  for (const pattern of patterns) {
    try {
      const regex = new RegExp(pattern, "g")
      all.push(regex)
      if (!BUILTIN_PATTERNS.has(pattern)) custom.push(regex)
    } catch {
      // Invalid regex — skip
    }
  }
  return { all, custom }
}

function parseRules(rules: McpRedactionRules): ParsedRules {
  const statePathPatterns = rules.statePathPatterns ?? []
  return {
    sensitiveKeysLower: new Set((rules.sensitiveKeys ?? []).map((k) => k.toLowerCase())),
    valueRegexes: compileValueRegexes(rules.valuePatterns ?? []),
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
      if (item != null && itemPath && matchesStatePath(itemPath, ctx.parsed.statePathPatterns)) {
        return REDACTED
      }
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
  const lastSuffixes = new Map<string, number>()

  for (const [key, value] of Object.entries(obj)) {
    const maskedKey = ctx.jsonStringDepth ? redactText(key, ctx.parsed) : key
    let safeKey = maskedKey
    if (maskedKey !== key) {
      // Distinct keys can mask to the same name. A masked name must never overwrite another entry.
      let suffix = lastSuffixes.get(maskedKey) ?? 1
      while (safeKey in obj || safeKey in result) safeKey = `${maskedKey} (${++suffix})`
      lastSuffixes.set(maskedKey, suffix)
    }
    // Common case first — most keys aren't path-pattern matches.
    if (sensitiveKeysLower.has(key.toLowerCase())) {
      result[safeKey] = REDACTED
      continue
    }

    const childPath = trackPaths ? joinPath(currentPath, key) : ""
    result[safeKey] = trackPaths && matchesStatePath(childPath, ctx.parsed.statePathPatterns)
      ? REDACTED
      : redactValue(value, ctx, childPath)
  }

  ctx.seen.delete(obj)
  return result
}

function redactStringValue(value: string, ctx: RedactionContext): string {
  // Detect JSON strings and redact their contents by parsing → redacting → re-stringifying.
  // Guarded by depth limit (nested JSON.stringify layers) and size limit (avoid parsing huge strings).
  const trimmed = value.trim()
  if (
    value.length <= MAX_JSON_PARSE_LENGTH &&
    ctx.jsonStringDepth < MAX_JSON_STRING_DEPTH &&
    ((trimmed.startsWith("{") && trimmed.endsWith("}")) ||
      (trimmed.startsWith("[") && trimmed.endsWith("]")))
  ) {
    try {
      const parsed = JSON.parse(value)
      const innerCtx = makeContext(ctx.parsed, ctx.jsonStringDepth + 1)
      return JSON.stringify(redactValue(parsed, innerCtx, ""))
    } catch {
      // Truncated or deeply nested JSON can still contain sensitive fields.
    }
  }

  if ((ctx.parsed.sensitiveKeysLower.size > 0 || ctx.parsed.trackPaths) && JSON_START_RE.test(trimmed)) {
    return REDACTED
  }
  return redactText(value, ctx.parsed)
}

function redactText(value: string, { sensitiveKeysLower, valueRegexes }: ParsedRules): string {
  const paramRanges =
    sensitiveKeysLower.size > 0 && value.includes("=") ? findParamRanges(value, sensitiveKeysLower) : []
  let ranges = paramRanges.concat(findPatternRanges(value, valueRegexes))
  if (paramRanges.length) {
    // Masking a parameter can hide the start of a match, or shorten a value so that a pattern
    // matches. Either text alone would expose something, so mask the matches from both.
    const maskedMatches = findPatternRanges(maskRanges(value, paramRanges), valueRegexes)
    ranges = ranges.concat(mapMaskedRanges(maskedMatches, paramRanges))
  }
  return maskRanges(value, ranges)
}

type TextRange = [start: number, end: number]

function findPatternRanges(value: string, { all, custom }: ParsedRules["valueRegexes"]): TextRange[] {
  const regexes = all.length !== custom.length && HAS_BUILTIN_TOKEN.test(value) ? all : custom

  // Match the original text so a partial match cannot expose the rest of another token.
  const ranges: TextRange[] = []
  try {
    for (const regex of regexes) {
      regex.lastIndex = 0
      let match: RegExpExecArray | null
      while ((match = regex.exec(value))) {
        if (match[0].length === 0) {
          regex.lastIndex++
          continue
        }
        ranges.push([match.index, regex.lastIndex])
      }
    }
  } catch {
    // V8 can reject an oversized pattern on first use.
    return [[0, value.length]]
  }
  return ranges
}

/** Replace every range with a mask. Overlapping ranges share one. */
function maskRanges(value: string, ranges: TextRange[]): string {
  if (!ranges.length) return value

  ranges.sort((a, b) => a[0] - b[0])
  let result = ""
  let end = 0
  for (const [start, stop] of ranges) {
    if (start >= end) result += value.slice(end, start) + REDACTED
    end = Math.max(end, stop)
  }
  return result + value.slice(end)
}

/**
 * Convert ranges in the output of `maskRanges(value, masked)` back to ranges in `value`.
 * An index inside a mask becomes the end of the text it replaced.
 */
function mapMaskedRanges(maskedMatches: TextRange[], masked: TextRange[]): TextRange[] {
  if (!maskedMatches.length) return []

  const count = masked.length
  const maskedStarts = new Array<number>(count)
  const maskedEnds = new Array<number>(count)
  let shift = 0
  for (let i = 0; i < count; i++) {
    const [start, end] = masked[i]
    const ms = start + shift
    const me = ms + REDACTED.length
    maskedStarts[i] = ms
    maskedEnds[i] = me
    shift += REDACTED.length - (end - start)
  }

  const toUnmasked = (index: number): number => {
    let lo = 0
    let hi = count - 1
    let found = -1
    while (lo <= hi) {
      const mid = (lo + hi) >>> 1
      if (maskedStarts[mid] < index) {
        found = mid
        lo = mid + 1
      } else {
        hi = mid - 1
      }
    }
    if (found === -1) return index
    const end = masked[found][1]
    return index <= maskedEnds[found] ? end : end + (index - maskedEnds[found])
  }

  return maskedMatches.map(([start, end]) => [toUnmasked(start), toUnmasked(end)])
}

function isSensitiveParam(
  name: string,
  sensitiveKeysLower: Set<string>,
  inFragment: boolean
): boolean {
  if (sensitiveKeysLower.has(name.toLowerCase())) return true
  // Hash routers put a slash before the first parameter: "#/access_token=...".
  const formName = (inFragment ? name.replace(/^\//, "") : name).replace(/\+/g, " ")
  try {
    return sensitiveKeysLower.has(decodeURIComponent(formName).toLowerCase())
  } catch {
    return sensitiveKeysLower.has(formName.toLowerCase())
  }
}

/**
 * Find the values of sensitive parameters in a form body, or in the query and
 * fragment of any URL in the text.
 *
 * Whitespace must never end a masked value: "?authorization=Bearer abc" has a
 * space inside the secret, and nothing tells it apart from prose after a URL.
 */
function findParamRanges(value: string, sensitiveKeysLower: Set<string>): TextRange[] {
  const ranges: TextRange[] = []
  let position = 0
  let inQuery = false
  let inFragment = false
  let masking = false
  /** The text since the last delimiter, or null once it holds a "=". A name can contain spaces. */
  let nameStart: string | null = ""

  for (const part of value.split(/([?#&\s])/)) {
    const partStart = position
    position += part.length

    // A "#" ends a query. In a form or fragment value it is an ordinary character.
    if (part === "&" || (part === "#" && inQuery)) masking = false
    if (masking) ranges[ranges.length - 1][1] = position

    if (/^\s$/.test(part)) {
      inQuery = false
      inFragment = false
      if (nameStart !== null) nameStart += part
      continue
    }
    if (masking) continue

    if (part === "?" || part === "#") {
      inQuery = part === "?"
      inFragment = part === "#"
    }
    if (part === "?" || part === "#" || part === "&") {
      nameStart = ""
      continue
    }

    const eqIndex = part.indexOf("=")
    if (eqIndex === -1) {
      if (nameStart !== null) nameStart += part
      continue
    }
    const name = part.slice(0, eqIndex)
    masking =
      isSensitiveParam(name, sensitiveKeysLower, inFragment) ||
      (nameStart ? isSensitiveParam(nameStart + name, sensitiveKeysLower, inFragment) : false)
    nameStart = null
    if (masking) ranges.push([partStart + eqIndex + 1, position])
  }
  return ranges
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
 * Redact MMKV `display` events. The storage key sits in `payload.value.key`
 * rather than an object field name, and `payload.preview` embeds the value as
 * text, so the plain deep-walk cannot reach either one.
 */
function redactMmkvDisplay(
  payload: Record<string, any>,
  redactedPayload: Record<string, any>,
  parsed: ParsedRules
): void {
  if (payload.name !== "MMKV") return

  const { value: entry, preview } = payload
  if (!isObject(entry) || typeof entry.key !== "string") {
    if ("value" in payload) redactedPayload.value = REDACTED
    if ("preview" in payload) redactedPayload.preview = REDACTED
    return
  }

  const { key, value } = entry
  const safeEntry = redactedPayload.value
  if (
    isObject(safeEntry) &&
    value !== undefined &&
    storageKeyIsSensitive(key, parsed.sensitiveKeysLower)
  ) {
    safeEntry.value = REDACTED
  }

  if (preview == null || redactedPayload.preview === REDACTED) return

  // Only rebuild known previews from fields masked at both path roots.
  const safeKey = isObject(safeEntry) ? safeEntry.key : REDACTED
  let safePreview = REDACTED
  if (preview === `Deleted "${key}"`) {
    safePreview = `Deleted "${safeKey}"`
  } else if (preview === `Updated "${key}" (non-string value)`) {
    safePreview = `Updated "${safeKey}" (non-string value)`
  } else if (typeof preview === "string" && preview.startsWith(`Set "${key}" to `)) {
    const matchesValue =
      value !== undefined && !isObject(value) && preview === `Set "${key}" to ${value}`
    const safeValue = matchesValue && isObject(safeEntry) ? safeEntry.value : REDACTED
    safePreview = `Set "${safeKey}" to ${safeValue}`
  }

  // A pattern can span the prefix and value. Never undo a mask on the full preview.
  if (safePreview !== preview && safePreview !== redactedPayload.preview) {
    redactedPayload.preview = redactedPayload.preview === preview ? safePreview : REDACTED
  }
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

function redactAsyncStorageMutation(data: unknown, parsed: ParsedRules): unknown {
  return redactWithParsed(redactAsyncStorageWithParsed(data, parsed), parsed)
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

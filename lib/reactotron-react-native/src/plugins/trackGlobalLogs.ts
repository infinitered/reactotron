import {
  type InferFeatures,
  type LoggerPlugin,
  type ReactotronCore,
  assertHasLoggerPlugin,
  type Plugin,
} from "reactotron-core-client"

/**
 * Track calls to console.log, console.warn, and console.debug and send them to Reactotron logger
 */
const trackGlobalLogs = () => (reactotron: ReactotronCore) => {
  assertHasLoggerPlugin(reactotron)
  const client = reactotron as ReactotronCore & InferFeatures<ReactotronCore, LoggerPlugin>

  let activeState: {
    stopped: boolean
    originalLog: typeof console.log
    originalWarn: typeof console.warn
    originalDebug: typeof console.debug
    wrappedLog: typeof console.log
    wrappedWarn: typeof console.warn
    wrappedDebug: typeof console.debug
  } | null = null

  return {
    onConnect: () => {
      if (activeState) return

      const originalLog = console.log
      const originalWarn = console.warn
      const originalDebug = console.debug
      const state = {
        stopped: false,
        originalLog,
        originalWarn,
        originalDebug,
        wrappedLog: (...args: Parameters<typeof console.log>) => {
          originalLog.apply(console, args)
          if (!state.stopped) {
            client.log(...args)
          }
        },
        wrappedWarn: (...args: Parameters<typeof console.warn>) => {
          originalWarn.apply(console, args)
          if (!state.stopped) {
            client.warn(args.length <= 1 ? args[0] : args)
          }
        },
        wrappedDebug: (...args: Parameters<typeof console.debug>) => {
          originalDebug.apply(console, args)
          if (!state.stopped) {
            client.debug(args.length <= 1 ? args[0] : args)
          }
        },
      }

      console.log = state.wrappedLog
      console.warn = state.wrappedWarn
      console.debug = state.wrappedDebug
      activeState = state

      // console.error is taken care of by ./trackGlobalErrors.ts
    },
    onDisconnect: () => {
      if (!activeState) return
      activeState.stopped = true
      if (console.log === activeState.wrappedLog) {
        console.log = activeState.originalLog
      }
      if (console.warn === activeState.wrappedWarn) {
        console.warn = activeState.originalWarn
      }
      if (console.debug === activeState.wrappedDebug) {
        console.debug = activeState.originalDebug
      }
      activeState = null
    },
  } satisfies Plugin<ReactotronCore>
}

export default trackGlobalLogs

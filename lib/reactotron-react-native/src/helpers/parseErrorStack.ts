// React Native only publishes types for these behind deep imports that a consuming project can't
// resolve with default settings, so they're declared here.

/** @see https://github.com/facebook/react-native/blob/v0.72.1/packages/react-native/Libraries/Core/NativeExceptionsManager.js */
export interface StackFrame {
  column: number | null | undefined
  file: string | null | undefined
  lineNumber: number | null | undefined
  methodName: string
  collapse?: boolean
}

/** @see https://github.com/facebook/react-native/blob/v0.72.1/packages/react-native/Libraries/Core/Devtools/parseHermesStack.js */
export interface HermesParsedStack {
  message: string
  entries: readonly unknown[]
}

// Fixing react-native/Libraries/Core/Devtools/symbolicateStackTrace
// since the native type definitions are wrong lol

/** @see https://github.com/facebook/react-native/blob/v0.72.1/packages/react-native/Libraries/Core/Devtools/parseErrorStack.js#L41-L57 */
export type ParseErrorStackFn = <T extends any[]>(
  errorStack?: string | T | HermesParsedStack
) => Array<StackFrame>

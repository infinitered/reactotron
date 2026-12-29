declare const global: any

// try to find the browser-based performance timer
const nativePerformance =
  typeof window !== "undefined" &&
  window &&
  (window.performance || (window as any).msPerformance || (window as any).webkitPerformance)

// the function we're trying to assign
let performanceNow = () => Date.now()

if (global.nativePerformanceNow) {
  // react native 47
  performanceNow = global.nativePerformanceNow
} else if (nativePerformance) {
  // browsers + safely check for react native < 47
  performanceNow = () => nativePerformance.now && nativePerformance.now()
}

/**
 * Starts a lame, low-res timer.  Returns a function which when invoked,
 * gives you the number of milliseconds since passing.  ish.
 */
export const start = () => {
  //  record the start time
  const started = performanceNow()
  return () => performanceNow() - started
}

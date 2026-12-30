// The booth's lines fetch must never leave a reader on "Getting your lines…"
// forever (job #676 saw a 134s load while the prod API restarted after a
// deploy). The first attempt is aborted after `timeoutMs`; a timed-out attempt is
// retried once and given TWICE as long (cs #450: the server kept building, the retry
// joins that build, and the slowest list measured took 28 s, so 20 + 40 s outlasts it).
// A second timeout throws a LoadTimeoutError so the page can
// say "This is taking longer than usual" with a Try again button. A dropped
// connection or 502/503/504 (a restart) is retried too, below; any other HTTP
// answer (404, 403, 500) is returned as-is.
export const LOAD_TIMEOUT_MS = 20000
export const SLOW_LOAD_MESSAGE = 'This is taking longer than usual'

export class LoadTimeoutError extends Error {
  constructor() { super(SLOW_LOAD_MESSAGE); this.name = 'LoadTimeoutError' }
}

// A RESTART IS NOT A FAILURE (cs #409·AO): Popty's API restarts on every deploy, and a request
// it was answering dies as a dropped connection (fetch throws) or as a 502/503/504 from the edge
// in front of it. Those are tried again after a short pause, up to RESTART_RETRIES times, before
// the error reaches the page; any other HTTP answer is returned as it is.
export const RESTART_RETRIES = 3
export const RESTART_PAUSE_MS = 1500
const RESTART_STATUS = new Set([502, 503, 504])

const pause = (ms) => new Promise((ok) => setTimeout(ok, ms))

// `read(res)` runs inside the timed window so a hung body is cut off too.
export async function fetchWithTimeoutRetry(url, init, read, { timeoutMs = LOAD_TIMEOUT_MS, fetchImpl = fetch, pauseMs = RESTART_PAUSE_MS } = {}) {
  let timeouts = 0
  let restarts = 0
  for (;;) {
    const ctrl = new AbortController()
    const timer = setTimeout(() => ctrl.abort(), timeouts ? timeoutMs * 2 : timeoutMs)
    let res
    try {
      res = await fetchImpl(url, { ...init, signal: ctrl.signal })
      if (!(RESTART_STATUS.has(res.status) && restarts < RESTART_RETRIES)) return { res, data: await read(res) }
    } catch (err) {
      if (ctrl.signal.aborted) {
        if (++timeouts >= 2) throw new LoadTimeoutError()
        continue
      }
      if (restarts >= RESTART_RETRIES) throw err
    } finally {
      clearTimeout(timer)
    }
    restarts += 1
    await pause(pauseMs * restarts)
  }
}

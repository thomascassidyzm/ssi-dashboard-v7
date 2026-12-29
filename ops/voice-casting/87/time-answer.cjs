// Preload for the unchanged tools/agent-admin/call.cjs (cs #87): times the server's answer apart from start-up and signing.
//   ANSWER_TIMES=<file> NODE_OPTIONS="--require <this file>" node tools/agent-admin/call.cjs ...
// Appends {method,path,status,startupMs,firstByteMs,answerMs}. Sends, changes and retries nothing.
'use strict'
const out = process.env.ANSWER_TIMES
if (out && typeof globalThis.fetch === 'function') {
  const real = globalThis.fetch
  globalThis.fetch = async (url, opts) => {
    const startupMs = Math.round(process.uptime() * 1000), t = performance.now()
    const res = await real(url, opts)
    const firstByteMs = Math.round(performance.now() - t), text = res.text.bind(res)
    res.text = async () => {
      const s = await text()
      require('fs').appendFileSync(out, JSON.stringify({ method: opts.method, path: new URL(url).pathname, status: res.status, startupMs, firstByteMs, answerMs: Math.round(performance.now() - t) }) + '\n')
      return s
    }
    return res
  }
}

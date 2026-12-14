/**
 * WHO PAID AND HOW MUCH, PER SPAWN (cs #169·AV, Kai yes 14 Dec; the weekend of 13 Dec drained two accounts and
 * nobody could say which spawn spent what). Two shapes of spawn, two sources of the numbers:
 *   - lean `claude --print --output-format json` calls (claude-cli.cjs): the CLI's own result `usage`;
 *   - long headless sessions (agent-spawner.cjs: builds, redos, passes): the session is started with a known
 *     `--session-id`, and its tokens are summed from the CLI's own transcript
 *     (<CLAUDE_CONFIG_DIR>/projects/<any>/<id>.jsonl plus <id>/subagents/*.jsonl), each assistant message's
 *     message.usage. Summed by message id, so a message logged in several chunks counts once.
 * Every record is one console line ("[spend] …", the builder's journal) and one JSON line in
 * logs/claude-spawns.jsonl at the repo root — the file Kai reads. Builds also store the sum on build_jobs.metadata.
 *
 * tokens = input + output + cache_creation + cache_read. All four draw on the weekly allowance; a cap counts them all.
 */
const fs = require('fs')
const path = require('path')

const SPAWN_LOG = process.env.SSI_CLAUDE_SPAWN_LOG || path.resolve(__dirname, '..', '..', 'logs', 'claude-spawns.jsonl')

function usageNumbers(u = {}) {
  const input = Number(u.input_tokens) || 0
  const output = Number(u.output_tokens) || 0
  const cache_creation = Number(u.cache_creation_input_tokens) || 0
  const cache_read = Number(u.cache_read_input_tokens) || 0
  return { input, output, cache_creation, cache_read, total: input + output + cache_creation + cache_read }
}

/** Transcript files of one session id, anywhere under the config dir's projects/. */
function sessionFiles(sessionId, configDir) {
  if (!sessionId) return []
  if (!configDir) {
    // Config dir unknown: look in every account dir (the session id is a fresh uuid, so no false match).
    const acc = path.join(require('os').homedir(), '.cs-accounts')
    let dirs = []
    try { dirs = fs.readdirSync(acc) } catch {}
    return dirs.flatMap(d => sessionFiles(sessionId, path.join(acc, d)))
  }
  const root = path.join(configDir, 'projects')
  const out = []
  let projects = []
  try { projects = fs.readdirSync(root) } catch { return out }
  for (const p of projects) {
    const main = path.join(root, p, `${sessionId}.jsonl`)
    if (fs.existsSync(main)) out.push(main)
    const sub = path.join(root, p, sessionId, 'subagents')
    try { for (const f of fs.readdirSync(sub)) if (f.endsWith('.jsonl')) out.push(path.join(sub, f)) } catch {}
  }
  return out
}

/** Sum a session's usage. Null when no transcript was found (the caller says so; never 0). */
function sessionUsage(sessionId, configDir) {
  const files = sessionFiles(sessionId, configDir)
  if (!files.length) return null
  const seen = new Map()
  for (const f of files) {
    let text = ''
    try { text = fs.readFileSync(f, 'utf8') } catch { continue }
    for (const line of text.split('\n')) {
      if (!line.includes('"usage"')) continue
      let j
      try { j = JSON.parse(line) } catch { continue }
      const m = j && j.message
      if (!m || !m.usage) continue
      // The last chunk of a streamed message carries its final usage: keep the latest per id.
      seen.set(m.id || `${f}:${seen.size}`, m.usage)
    }
  }
  const sum = { input: 0, output: 0, cache_creation: 0, cache_read: 0, total: 0 }
  for (const u of seen.values()) { const n = usageNumbers(u); for (const k of Object.keys(sum)) sum[k] += n[k] }
  return { ...sum, messages: seen.size, files: files.length }
}

/** One record: console line + JSONL line. Never throws. */
function logSpend(rec) {
  const r = { at: new Date().toISOString(), ...rec }
  const t = r.tokens
  console.log(`[spend] ${r.kind || 'spawn'} ${r.label || ''}${r.course ? ` ${r.course}` : ''} account=${r.account || 'unknown'} ` +
    (t ? `in=${t.input} out=${t.output} cache_w=${t.cache_creation} cache_r=${t.cache_read} total=${t.total}` : 'tokens=unknown') +
    `${r.job_id ? ` job=${r.job_id}` : ''}${r.session_id ? ` session=${r.session_id}` : ''}`)
  try {
    fs.mkdirSync(path.dirname(SPAWN_LOG), { recursive: true })
    fs.appendFileSync(SPAWN_LOG, JSON.stringify(r) + '\n')
  } catch (e) { console.warn(`[spend] could not append ${SPAWN_LOG}: ${e.message}`) }
}

module.exports = { usageNumbers, sessionFiles, sessionUsage, logSpend, SPAWN_LOG }

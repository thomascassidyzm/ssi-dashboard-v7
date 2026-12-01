#!/usr/bin/env node
'use strict'
// Nightly course scan (cs #237·AL): the runner's ONE door to the surface. Builds every JSON body itself (never a hand-spliced
// curl -d, #323) and reads the conversation token from a 0600 FILE, never argv (job #801).
//   node ops/nightly-course-scan/dispatch.cjs worker <night-label> <course> [<course> ...]   the night hand-check worker
//   node ops/nightly-course-scan/dispatch.cjs notice "<text>"                               a short relay of a skip/failure
//   node ops/nightly-course-scan/dispatch.cjs judge [--dry-run]       (cs #387·AL/#675·AL) the BIG/NOT BIG judge of the 3 Italian tables; refuses loudly if any is unpublished;
//        parent JUDGE_ROOM; retries ~10 min, then exits 1 so its OnFailure unit relays; --dry-run prints the body, sends nothing
//   node ops/nightly-course-scan/dispatch.cjs judge-notice "<text>"   that relay, into JUDGE_ROOM (never toPerson: Kai is away)
// Both are dispatched with parent = Kai's room, so the report lands there. Token: $SCAN_TOK_FILE or ~/.cs-long/nightly-course-scan/.tok
// If the dispatch itself is refused, falls back to waking the arming job (cs-wake-send.cjs) so a failure is never silent.
const fs = require('fs')
const os = require('os')
const path = require('path')
const http = require('http')
const { spawnSync } = require('child_process')

// cs #453: NOT a constant. Kai's room id changes at every chat clear (9ee96cbd -> 8d774db2 -> e567576b in one week), so a
// hard-coded id strands the night's reports in an archived room. It is resolved at dispatch time from the surface's live
// room directory (GET /api/rooms/directory as the token's owner, Kai): his one live Watson ('command') room. If that read
// fails or is ambiguous we do NOT guess and do NOT fall back to an old id: Kai is told via surface-notice toPerson:"kai"
// (the surface resolves his live room itself), the arming job is woken, and we exit 1 so OnFailure relays too.
let KAI_ROOM = null
let JUDGE_ROOM = null // cs #450: judge reports where Kai reads now, same as the workers
const ARMING_JOB = '78276ec4-3d92-4870-b145-de7d178ce00e' // cs #237·AL, which armed this; its token is the one in the file
const POPTY = '/home/tomcassidy/SSi/ssi-dashboard-v7-clean'
const D = path.join(os.homedir(), '.cs-long/nightly-course-scan')
const tok = fs.readFileSync(process.env.SCAN_TOK_FILE || path.join(D, '.tok'), 'utf8').trim()
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

function post(body) {
  return new Promise((resolve) => {
    const b = JSON.stringify(body)
    const r = http.request({ host: 'localhost', port: 4317, path: '/api/dispatch', method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-cs-conv': tok, 'Content-Length': Buffer.byteLength(b) } },
    (res) => { let t = ''; res.on('data', (c) => { t += c }); res.on('end', () => resolve({ code: res.statusCode, text: t.slice(0, 600) })) })
    r.on('error', (e) => resolve({ code: 0, text: String(e.message) })); r.setTimeout(30000, () => r.destroy()); r.end(b)
  })
}

function get(p) {
  return new Promise((resolve) => {
    const r = http.request({ host: 'localhost', port: 4317, path: p, method: 'GET', headers: { 'x-cs-conv': tok } },
      (res) => { let t = ''; res.on('data', (c) => { t += c }); res.on('end', () => resolve({ code: res.statusCode, text: t })) })
    r.on('error', (e) => resolve({ code: 0, text: String(e.message) })); r.setTimeout(30000, () => r.destroy()); r.end()
  })
}

function noticeKai(text) {
  return new Promise((resolve) => {
    const b = JSON.stringify({ toPerson: 'kai', text, relay: 'nightly-course-scan' })
    const r = http.request({ host: 'localhost', port: 4317, path: '/api/surface-notice', method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-cs-conv': tok, 'Content-Length': Buffer.byteLength(b) } },
    (res) => { let t = ''; res.on('data', (c) => { t += c }); res.on('end', () => resolve({ code: res.statusCode, text: t.slice(0, 300) })) })
    r.on('error', (e) => resolve({ code: 0, text: String(e.message) })); r.setTimeout(15000, () => r.destroy()); r.end(b)
  })
}

async function resolveKaiRoom() {
  let why = ''
  for (let i = 1; i <= 6; i++) {   // ~3 minutes: rides out a surface restart
    const r = await get('/api/rooms/directory')
    if (r.code === 200) {
      let rooms = []; try { rooms = JSON.parse(r.text).rooms || [] } catch { why = 'unparseable directory'; }
      const live = rooms.filter((x) => x && x.kind === 'command' && x.live && /^[0-9a-f-]{36}$/.test(x.convId || ''))
      if (live.length === 1) return live[0].convId
      why = `${live.length} live Watson rooms in the directory (${live.map((x) => x.convId.slice(0, 8)).join(', ') || 'none'})`
      break   // a clean answer that is ambiguous will not fix itself by retrying
    }
    why = `directory ${r.code} ${r.text.slice(0, 120)}`
    await sleep(30000)
  }
  return { error: why }
}

function fallbackWake(text) {
  spawnSync(process.execPath, [path.join(os.homedir(), 'command-surface/tools/cs-wake-send.cjs'), ARMING_JOB, tok, text], { stdio: 'inherit' })
}

async function main() {
  const [mode, ...a] = process.argv.slice(2)
  const dry = a.includes('--dry-run')
  const room = await resolveKaiRoom()
  if (typeof room !== 'string') {
    const msg = `[nightly course scan] LOUD: could not resolve Kai's current Watson room at ${new Date().toISOString()} (${room.error}); ${mode} NOT dispatched — ${a.join(' ')}`
    console.error(msg)
    if (!dry) { const n = await noticeKai(msg); console.error(`surface-notice toPerson kai: ${n.code} ${n.text}`); fallbackWake(msg) }
    process.exit(1)
  }
  KAI_ROOM = JUDGE_ROOM = room
  console.log(`resolved Kai's room: ${room}`)
  let body
  if (mode === 'worker') {
    const [night, ...courses] = a.filter((x) => x !== '--dry-run')
    const st = JSON.parse(fs.readFileSync(path.join(os.homedir(), 'ssi-restore/copy-state.json'), 'utf8'))
    const dir = path.join(os.homedir(), 'ssi-evidence/ssi-dashboard-v7/ops/nightly-course-scan', st.db)
    const Q = JSON.parse(fs.readFileSync(path.join(__dirname, 'queue.json'), 'utf8'))
    const fold = courses.map((c) => Q.queue.find((q) => q.course === c)).filter((q) => q && (q.fold_in || q.note)).map((q) => `- ${q.course}: ${[q.fold_in, q.note].filter(Boolean).join(' ')}`)
    const part = process.env.SCAN_PART || '' // "1/2", "2/2" when the night is split (cs #450); only part 1 takes the 16 Nov items
    const first = !fs.existsSync(path.join(D, 'fold-16nov.done')) && !/^[2-9]/.test(part) // the worker that handles the 16 Nov items touches it
    const night1 = first ? ['', 'NIGHT 1 ONLY — the 16 Nov items, whatever their queue position. For each: first look for Kai\'s answer (his memory ~/.cs-colleague-memory/kai, DIARY.md, and anything newer than 24 Nov 17:00Z); if he answered, carry it forward and do not re-check; if not, check it as DATA ONLY and leave the ruling to him. When all are handled, run: touch ~/.cs-long/nightly-course-scan/fold-16nov.done',
      ...Object.entries(Q.not_fold_in).map(([k, v]) => `- ${k}: ${v}`),
      ...Q.queue.filter((q) => q.fold_in && !courses.includes(q.course)).map((q) => `- ${q.course}: ${q.fold_in}`)] : []
    const brief = fs.readFileSync(path.join(__dirname, 'worker-brief.md'), 'utf8')
      .replaceAll('{{NIGHT}}', night).replaceAll('{{COURSES}}', courses.join(', ')).replaceAll('{{DIR}}', dir)
      .replaceAll('{{COPY}}', `${st.db} (built ${st.built})`)
      .replaceAll('{{ROOM}}', KAI_ROOM)
      .replaceAll('{{FOLD}}', [...fold, ...night1].join('\n') || '(none tonight)')
    body = { cwd: POPTY, label: `nightly course scan ${night}${part ? ` (part ${part})` : ''}: ${courses.join(' ')}`, prompt: brief, parent: KAI_ROOM,
      when: 'night', kind: 'judgement', needs: ['db-copy'] }
  } else if (mode === 'notice') {
    body = { cwd: POPTY, label: 'nightly course scan: notice for Kai', parent: KAI_ROOM, kind: 'check',
      prompt: `Relay this notice from the nightly read-only course scan (cs #237·AL) to Kai in ONE short plain-English paragraph, then stop. Do not fix, re-run or investigate anything beyond reading the log it names, and do not dispatch anything. Notice: ${a.filter((x) => x !== '--dry-run').join(' ')}` }
  } else if (mode === 'judge') {
    // cs #675·AL: no verdict without tables. The gating courses are the first three in the queue (Italian); if any has no
    // published.tsv row the judge is NOT dispatched and Kai's room is told loudly; the runner's pause branch dispatches it
    // later, once all three are published (it checks $D/judge-dispatched, written below on a successful dispatch).
    const gate = JSON.parse(fs.readFileSync(path.join(__dirname, 'queue.json'), 'utf8')).queue.slice(0, 3).map((q) => q.course)
    const pubF = path.join(D, 'published.tsv')
    const pub = new Set((fs.existsSync(pubF) ? fs.readFileSync(pubF, 'utf8') : '').split('\n').map((l) => l.split('\t')[1]).filter(Boolean))
    const missing = gate.filter((c) => !pub.has(c))
    if (missing.length && !a.includes('--dry-run')) {
      const msg = `[nightly course scan] LOUD: the BIG/NOT BIG judge was NOT dispatched at ${new Date().toISOString()}: no published table yet for ${missing.join(', ')} (published.tsv). No verdict, the scan stays paused after ${gate.join(', ')}; the night runner dispatches the judge itself once all three are published.`
      const r = await post({ cwd: POPTY, label: 'nightly course scan: notice for Kai', parent: KAI_ROOM, kind: 'check',
        prompt: `Relay this notice from the nightly read-only course scan (cs #237·AL) to Kai in ONE short plain-English paragraph, then stop. Do not fix, re-run or investigate anything beyond reading ~/.cs-long/nightly-course-scan/published.tsv and the latest night-*.log there, and do not dispatch anything. Notice: ${msg}` })
      console.log(`judge refused, notice: ${r.code} ${r.text}`)
      if (r.code < 200 || r.code >= 300) { fallbackWake(msg); process.exit(1) }
      return
    }
    body = { cwd: POPTY, label: 'nightly course scan: BIG / NOT BIG judgement on the three Italian tables',
      prompt: fs.readFileSync(path.join(__dirname, 'judge-brief.md'), 'utf8'), parent: JUDGE_ROOM, kind: 'judgement', model: 'opus',
      requiresWatson: 'creates the scan CONTINUE flag in ~/.cs-long on watson-1' }
    if (a.includes('--dry-run')) { console.log(JSON.stringify({ ...body, prompt: body.prompt.slice(0, 400) + ` … [${body.prompt.length} chars]` }, null, 2)); console.log(`x-cs-conv: [redacted, ${tok.length} chars from file]`); return }
    for (let i = 1; i <= 20; i++) {   // ~10 minutes, then fail loudly through OnFailure (judge-notice)
      const r = await post(body); console.log(`dispatch judge try ${i}: ${r.code} ${r.text}`)
      if (r.code >= 200 && r.code < 300) { fs.writeFileSync(path.join(D, 'judge-dispatched'), `${new Date().toISOString()} ${r.text.slice(0, 200)}\n`); return }
      await sleep(30000)
    }
    process.exit(1)
  } else if (mode === 'judge-notice') {
    body = { cwd: POPTY, label: 'nightly course scan judge: failure notice', parent: JUDGE_ROOM, kind: 'check',
      prompt: `Relay this notice from the nightly course scan's judge timer (cs #387·AL/#675·AL) in ONE short plain-English paragraph into this room, then stop. No toPerson; do not fix, re-run or dispatch anything. The scan stays PAUSED (no ~/.cs-long/nightly-course-scan/CONTINUE) until someone judges the Italian tables. Notice: ${a.join(' ')}` }
  } else { console.error('usage: dispatch.cjs worker <night> <course>... | notice "<text>" | judge [--dry-run] | judge-notice "<text>"  (worker/notice also take --dry-run: print the body, send nothing)'); process.exit(2) }
  if (dry) { console.log(JSON.stringify({ ...body, prompt: body.prompt.slice(0, 300) + ` … [${body.prompt.length} chars; {{ROOM}} left unfilled: ${body.prompt.includes('{{ROOM}}')}; room id in prompt: ${body.prompt.includes(KAI_ROOM)}]` }, null, 2)); return }
  const r = await post(body)
  console.log(`dispatch ${mode}: ${r.code} ${r.text}`)
  if (r.code < 200 || r.code >= 300) { fallbackWake(`[nightly course scan] dispatch of ${mode} REFUSED (${r.code}): ${r.text.slice(0, 200)} — ${mode === 'notice' ? a.join(' ') : 'courses ' + a.slice(1).join(' ')}`); process.exit(1) }
}
main()

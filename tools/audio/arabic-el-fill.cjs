#!/usr/bin/env node
'use strict'
/**
 * arabic-el-fill.cjs — cs #479 (Kai GO 2026-12-26 12:27Z / 12:30Z "Use turbo"). From ara-eg-t1-fill.cjs, for several lanes
 * (course + role + voice) sharing ONE queue of at most five requests (Kai's ElevenLabs plan), longest texts first.
 * Lanes live in LANES_FILE and are re-read while rendering, so a lane whose `voiceId` arrives later joins the running queue;
 * a lane without a voiceId, or with "hold": true, never renders. Lanes render in `priority` order (1 first). A lane whose voice is
 * not cast yet, or whose course config does not name it on v4 Turbo / stability 1 / speed 1 (the route would then use the full
 * price model), is BLOCKED: skipped, re-asked once a minute with a free dry run, and never a reason to stop the others.
 * `slotsFrom` borrows another lane's slots; `onlyVoice` keeps the slots that voice speaks today, `speaker` (man / woman) first sends a gendered "I" line to its own voice; skip.json leaves rows out. Popty HTTP only. Files per lane: <EVIDENCE>/<name>/
 *   slots  <lane>            [kind, id, text, current clip] from /seeds + /script-view (components skipped)
 *   plan   <lane>            distinct texts and characters
 *   fill   [--parallel 5] [--limit N] [--idle-min M]   one render call per text; M = how long to wait on blocked lanes with nothing else
 *                            to do. Each lane opens with 12 lines of mixed length (the listening sample), then longest first. With
 *                            CS_WAKE_TO set, that conversation is told when a lane's first 40 are in and when a lane finishes.
 *   census <lane>            who speaks each current clip (dry-run link-clip; no write) — link holds anything unread
 *   link   <lane> [--dry]    replace + expectCurrent, never an approval; human clips held; link.jsonl = the rollback file
 *   ready                    which lanes the render door accepts now, and why not (dry runs only)
 *   status
 */
const fs = require('fs')
const path = require('path')
const { normalizeForAudio, audioKeyCandidates } = require('../../services/shared/text-normalize.cjs')
const { waitForEmail } = require('../../services/shared/db-memory-floor.cjs')
const LANES_FILE = process.env.LANES_FILE || path.join(__dirname, '../../ops/arabic-el-fill-479/lanes.json')
const POPTY = (process.env.POPTY_URL || 'http://localhost:3470').replace(/\/$/, '')
const AGENT = 'kai-479'
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
const readJsonl = (f) => (fs.existsSync(f) ? fs.readFileSync(f, 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l)) : [])
const append = (f, o) => fs.appendFileSync(f, JSON.stringify({ at: new Date().toISOString(), ...o }) + '\n')
const arg = (n, d) => { const i = process.argv.indexOf(n); return i > 0 ? process.argv[i + 1] : d }
const conf = () => JSON.parse(fs.readFileSync(LANES_FILE, 'utf8'))
const file = (lane, f) => path.join(conf().evidence, lane.name, f)
const laneOf = (name) => { const l = conf().lanes.find((x) => x.name === name); if (!l) throw new Error(`no lane "${name}"`); fs.mkdirSync(path.dirname(file(l, 'x')), { recursive: true }); return l }
const len = (t) => [...t].length
const slotsFile = (lane) => file({ name: lane.slotsFrom || lane.name }, 'slots.json')
const censusFile = (lane) => file({ name: lane.slotsFrom || lane.name }, 'census.jsonl')
const bareId = (v) => String(v || '').replace(/^elevenlabs_/, '')
const slotField = ([kind, id]) => (kind === 'seed' ? { seedNumber: id } : kind === 'lego' ? { legoId: id } : { phraseId: id })
const isHuman = (v) => /^human_/.test(String(v || ''))

async function http(method, p, body) {
  const r = await fetch(POPTY + p, { method, headers: { 'Content-Type': 'application/json', 'x-agent-id': AGENT }, body: body ? JSON.stringify(body) : undefined, signal: AbortSignal.timeout(600000) })
  return { status: r.status, json: await r.json().catch(() => null) }
}
function tell(msg) {
  console.log(new Date().toISOString(), msg)
  if (process.env.CS_WAKE_TO) require('child_process').execFile('node', [path.join('/home/tomcassidy/command-surface/tools/cs-wake-send.cjs'), process.env.CS_WAKE_TO, 'WAKE: ' + msg], (e) => { if (e) console.log('wake not sent:', e.message.slice(0, 200)) })
}
/** Twelve texts spread evenly over a lane's lengths, 4 characters and up. */
function sampleOf(texts) {
  const t = texts.filter((x) => len(x) > 3).sort((a, b) => len(a) - len(b))
  return new Set(Array.from({ length: Math.min(12, t.length) }, (_, i) => t[Math.floor((i + 0.5) * t.length / 12)] || t[i]))
}
/** #528·BC's conditions for bulk work on the live database (26 Dec), kept in lanes.json "db": opening hours, free memory, waiting reads.
 * Resolves when work may go on; throws when the run must end. Every command that touches the database passes through waitGate. */
let memPaused = true, waitingSeen = null
function inHours() { const t = Date.now(); return conf().db.hours.some(([a, b]) => t >= Date.parse(a) && t < Date.parse(b)) }
function dbHold(health) {
  const db = conf().db
  if (!inHours()) return 'outside the agreed database hours'
  let m = null
  try { m = readJsonl(path.join(db.memoryDir, new Date().toISOString().slice(0, 10) + '.jsonl')).pop() } catch {}
  if (!m || !Number.isFinite(m.freeMB) || Date.now() - Date.parse(m.at) > 300000) return 'no fresh memory reading'
  if (m.freeMB < db.stopMB) throw new Error(`DATABASE MEMORY ${m.freeMB} MB, under ${db.stopMB}`)
  if (m.freeMB < (memPaused ? db.startMB : db.pauseMB)) { memPaused = true; return `database memory ${m.freeMB} MB` }
  memPaused = false
  const sig = health.dbLoadGate.signal || {}
  if (!sig.ok) return 'no reading of waiting queries'
  if (!(sig.allWaiting > 0)) { waitingSeen = null; return null }
  if (!waitingSeen) waitingSeen = Date.now()
  else if (Date.now() - waitingSeen >= 30000) throw new Error(`READS WAITING on a second look (${sig.allWaiting})`)
  return 'reads waiting, looking again'
}
/** Link updates never run beside clip rows (#528·BC): each side leaves its pid and refuses while the other lives. */
function alone(me, other) {
  const p = (n) => path.join(conf().evidence, n + '.pid')
  let pid = 0; try { pid = Number(fs.readFileSync(p(other), 'utf8')) } catch {}
  if (pid) { let live = true; try { process.kill(pid, 0) } catch { live = false } if (live) throw new Error(`${other} is running (pid ${pid}); never both at once`) }
  fs.writeFileSync(p(me), String(process.pid))
}
let gate = null
/** Red (or an unreadable /health) holds; the answer is shared for 5 s so five workers do not each ask. */
async function waitGate() {
  for (let i = 0; ; i++) {
    if (gate && Date.now() - gate < 5000) return
    await waitForEmail()
    let h = null, why = 'red or unreadable'
    try { h = (await http('GET', '/health')).json } catch {}
    if (h && h.dbLoadGate && h.dbLoadGate.level !== 'red') { why = dbHold(h); if (!why) { gate = Date.now(); return } }
    if (i % 40 === 0) console.log(new Date().toISOString(), `[gate] ${why}, waiting`)
    await sleep(15000)
  }
}
async function usage() {
  try { const u = (await http('GET', '/api/audio/provider-usage/elevenlabs')).json; return Number.isFinite(u.usedChars) ? u : null } catch { return null }
}

/** Seeds first (one quick call, and the longest texts), then script-view in small ranges, each kept in slots-parts/ so a
 * stopped read resumes. slots.json is rewritten after every range, so a running fill starts on what is known already. */
async function slots(lane) {
  if (lane.role === 'presentation') return presentationSlots(lane)
  const side = lane.role === 'known' ? 'known_text' : 'target_text'
  const dir = file(lane, 'slots-parts'), step = 10, par = Math.min(3, Number(arg('--parallel', 2)))
  fs.mkdirSync(dir, { recursive: true })
  const seeds = (await http('GET', `/api/production/${lane.course}/seeds`)).json.seeds
  const seedSlots = seeds.map((s) => ['seed', s.seed_number, s[side], s[`${lane.role}_audio_id`] || null, s.known_text])
  const max = Math.max(...seeds.map((s) => s.seed_number)), ranges = []
  for (let a = 1; a <= max; a += step) ranges.push(a)
  const part = (a) => path.join(dir, `${a}.json`)
  const save = () => {
    const seen = new Set(), out = [...seedSlots]
    for (const a of ranges) if (fs.existsSync(part(a))) for (const s of JSON.parse(fs.readFileSync(part(a), 'utf8'))) { const k = `${s[0]}:${s[1]}`; if (!seen.has(k)) { seen.add(k); out.push(s) } }
    fs.writeFileSync(file(lane, 'slots.json.tmp'), JSON.stringify(out)); fs.renameSync(file(lane, 'slots.json.tmp'), file(lane, 'slots.json'))
  }
  save()
  const todo = ranges.filter((a) => !fs.existsSync(part(a))), total = todo.length
  await Promise.all(Array.from({ length: par }, async () => {
    for (let a; (a = todo.shift()) !== undefined;) {
      await waitGate()
      const t0 = Date.now(), r = await http('GET', `/api/production/${lane.course}/script-view?seedStart=${a}&seedEnd=${Math.min(a + step - 1, max)}`)
      if (!r.json || !r.json.seeds) throw new Error(`script-view ${a}: ${r.status}`)
      const out = []
      for (const sd of r.json.seeds) for (const l of sd.legos || []) for (const p of l.phrases || []) {
        if (p.type === 'component' || !p[side]) continue
        const lego = p.type === 'lego_debut'
        out.push([lego ? 'lego' : 'phrase', lego ? l.lego_id : p.id, p[side], p[`${lane.role}_audio_uuid`] || null, p.known_text])
      }
      fs.writeFileSync(part(a), JSON.stringify(out)); save()
      console.log(new Date().toISOString(), `slots ${lane.name} seed ${a}: ${out.length} rows ${Date.now() - t0}ms, ${todo.length}/${total} ranges left`)
    }
  }))
  fs.writeFileSync(file(lane, 'slots-complete.txt'), new Date().toISOString())
  plan(lane)
}
/** An intro is one stored line per LEGO, spoken whole in the known language: its words and clip come from the presentation read. */
async function presentationSlots(lane) {
  const f = file(lane, 'intros.jsonl'), done = new Set(readJsonl(f).map((r) => r.legoId))
  const todo = (await http('GET', `/api/production/${lane.course}/introductions`)).json.legoIds.filter((id) => !done.has(id))
  await Promise.all(Array.from({ length: Math.min(3, Number(arg('--parallel', 2))) }, async () => {
    for (let id; (id = todo.shift());) {
      await waitGate()
      const { status, json: j } = await http('GET', `/api/production/${lane.course}/presentation/${id}`)
      if (!j || !j.success) throw new Error(`presentation ${id}: ${status}`)
      append(f, { legoId: id, text: j.exists ? j.text : null, audioId: j.audio_id, voiceId: j.voice_id, spliced: !!j.spliced_from, human: !!j.human_authored })
      if (todo.length % 100 === 0) console.log(new Date().toISOString(), `slots ${lane.name}: ${todo.length} left`)
    }
  }))
  const rows = readJsonl(f), latin = rows.filter((r) => /[A-Za-z]/.test(r.text || ''))
  fs.writeFileSync(slotsFile(lane), JSON.stringify(rows.filter((r) => r.text && !r.spliced).map((r) => ['lego', r.legoId, r.text, r.audioId, null])))
  fs.writeFileSync(censusFile(lane), rows.filter((r) => r.audioId).map((r) => JSON.stringify({ audioId: r.audioId, voiceId: r.voiceId })).join('\n') + '\n')
  fs.writeFileSync(file(lane, 'slots-complete.txt'), new Date().toISOString())
  console.log(JSON.stringify({ intros: rows.length, noText: rows.filter((r) => !r.text).length, spliced: rows.filter((r) => r.spliced).length, withLatinLetters: latin.length, humanAuthored: rows.filter((r) => r.human).length }))
  plan(lane)
}
/** Rows an open, unapplied text plan would change or delete: never planned, rendered or linked until the plan is settled.
 * skip.json beside the lanes file = { course: { reason: ["phrase:<id>", "seed:<n>", …] } }. */
function skipOf(course) {
  const f = path.join(path.dirname(LANES_FILE), 'skip.json')
  return new Set(fs.existsSync(f) ? Object.values(JSON.parse(fs.readFileSync(f, 'utf8'))[course] || {}).flat() : [])
}
/** Whose words an Urdu line is, by its "I" verb: 'man', 'woman', 'both' (nobody may say it) or null (either may). میں is also "in", so
 * the loose past-tense patterns catch some lines about others; a man or woman may say those, so that costs nothing. */
function speakerOf(text) {
  const end = '(?![\\u0600-\\u06ff])', has = (p) => new RegExp(p + end).test(text)
  const man = has('ا ہوں') || has('وں گا'), woman = has('ی ہوں') || has('وں گی')
  if (man && woman) return 'both'
  if (man || woman) return man ? 'man' : 'woman'
  if (has('(^|\\s)میں .*(ا تھا|گیا|آیا|سکا|ملا|پایا|لگا)')) return 'man'
  return has('(^|\\s)میں .*ی تھی') ? 'woman' : null
}
function slotsOf(lane) {
  const f = slotsFile(lane)
  if (!fs.existsSync(f)) return []
  const skip = skipOf(lane.course), all = JSON.parse(fs.readFileSync(f, 'utf8')).filter((s) => !skip.has(`${s[0]}:${s[1]}`))
  if (!lane.onlyVoice) return all
  // The words decide first; a line either may say stays with whoever speaks it today, and one with no clip goes to the woman.
  const voiceOf = new Map(readJsonl(censusFile(lane)).map((r) => [r.audioId, r.voiceId]))
  return all.filter((s) => {
    const who = lane.speaker ? speakerOf(s[2]) : null
    return who ? who === lane.speaker : s[3] ? voiceOf.get(s[3]) === lane.onlyVoice : lane.speaker === 'woman'
  })
}
/** A lane with "leaveOutEmpty" records no words an empty slot holds: the render route fills an empty slot live by itself, before the voice is approved. */
function textsOf(lane) {
  const slots = slotsOf(lane)
  if (!lane.leaveOutEmpty) return [...new Set(slots.map((s) => s[2]))]
  const norm = (t) => audioKeyCandidates(normalizeForAudio(t)), empty = new Set(slots.filter((s) => !s[3]).flatMap((s) => norm(s[2])))
  return [...new Set(slots.map((s) => s[2]))].filter((t) => !norm(t).some((k) => empty.has(k)))
}
/** The English lines a text is paired with, so the route's gender prep can place the speaker. */
function knownOf(lane, text) {
  if (!/^target/.test(lane.role)) return undefined
  if (!pairs.has(lane.name) || !pairs.get(lane.name).has(text)) {
    const m = new Map()
    for (const s of slotsOf(lane)) if (s[4]) m.set(s[2], (m.get(s[2]) || new Set()).add(s[4]))
    pairs.set(lane.name, m)
  }
  return [...(pairs.get(lane.name).get(text) || [])].slice(0, 10)
}
const pairs = new Map()
const bodyFor = (lane, text) => ({ courseCode: lane.course, role: lane.role, text, voiceId: lane.voiceId, voiceBound: true, purpose: lane.purpose, knownText: knownOf(lane, text) })
/** Why this lane may not render now, or null. The config is asked first: a cast voice whose settings are missing would render on another model. */
async function whyBlocked(lane) {
  const text = textsOf(lane)[0]
  if (!text) return 'no slots read yet'
  try {
    const c = (await http('GET', `/api/courses/${lane.course}/voice-config`)).json || {}
    const v = (((c.voice_config || c.voiceConfig || c.config || c).voices) || {})[lane.role] || {}, names = [v, ...Object.values(v.byGender || {})]
    const st = v.settings || {}
    if (!names.some((x) => x && bareId(x.voiceId) === bareId(lane.voiceId))) return `config: ${lane.role} does not name ${lane.voiceId}`
    if (st.model !== 'eleven_v4_turbo' || Number(st.stability) !== 1 || Number(st.speed) !== 1) return `config: ${lane.role} settings ${JSON.stringify(st)}`
    const r = await http('POST', '/api/audio/render', { ...bodyFor(lane, text), dryRun: true })
    return r.status === 200 ? null : `${r.status} ${(r.json && (r.json.code || r.json.error)) || ''}`
  } catch (e) { return e.message }
}
function plan(lane) {
  const t = textsOf(lane)
  console.log(JSON.stringify({ lane: lane.name, voice: lane.voiceId || null, slots: slotsOf(lane).length, texts: t.length, chars: t.reduce((a, x) => a + len(x), 0) }))
}

async function fill() {
  alone('fill', 'link')
  const par = Math.min(5, Number(arg('--parallel', 5))), limit = Number(arg('--limit', Infinity)), idleMin = Number(arg('--idle-min', 0))
  const taken = new Set()
  let queue = [], n = 0, chars = 0, stop = null, code = 2, idleSince = null, lastUsed = null
  const laneCount = {}
  // Tom's Watson 26 Dec: the 1,000,000 combined daily cap is shared and the nightly Welsh run and new-phrase recordings come first,
  // so this fill counts its own UTC day (over restarts too) and rests at dayMaxChars; prepaid credits only, so it ends creditFloor short of the plan.
  const { dayMaxChars, creditFloor } = conf()
  if (!(dayMaxChars > 0) || !(creditFloor > 0)) throw new Error('lanes.json needs dayMaxChars and creditFloor')
  const utcDay = () => new Date().toISOString().slice(0, 10)
  let day = utcDay(), resting = false, usageAt = 0
  let dayChars = conf().lanes.flatMap((l) => readJsonl(file(l, 'render.jsonl'))).filter((x) => x.at.startsWith(day)).reduce((a, x) => a + (x.charsSpent || 0), 0)
  let dayRows = conf().lanes.flatMap((l) => readJsonl(file(l, 'render.jsonl'))).filter((x) => x.at.startsWith(day)).length, nextStart = 0
  /** At most rowsPerHour attempts, retries counted. */
  const pace = async () => { const gap = 3600000 / conf().db.rowsPerHour, at = Math.max(Date.now(), nextStart); nextStart = at + gap; await sleep(at - Date.now()) }
  const mayspend = () => {
    if (utcDay() !== day) { day = utcDay(); dayChars = 0; dayRows = 0 }
    const why = !inHours() ? 'outside the agreed database hours' : dayChars >= dayMaxChars ? `own daily limit ${dayMaxChars} reached, rest until 00:00Z` : Date.now() - usageAt > 600000 ? 'no credit reading for 10 min' : null
    if (why && !resting && dayRows) tell(`fill resting: ${why}; ${dayRows} rows today`)
    if (!why && resting) console.log(new Date().toISOString(), 'fill goes on')
    resting = !!why
    return !why
  }
  const key = (l, t) => l.name + '\u0000' + t
  const blocked = new Map()
  // #528-BC 27 Dec: opening lanes counts as recording work. Only the next lane to record is opened, the one after it when that
  // lane has nothing left to start; each check waits for the gate and takes one of the `par` places (see worker).
  const recheck = async () => {
    if (!inHours()) return
    for (const lane of [...conf().lanes].sort((a, b) => (a.priority || 9) - (b.priority || 9))) {
      if (!lane.voiceId || lane.hold) continue
      if (blocked.get(lane.name) === null) { if (queue.some((q) => q.lane.name === lane.name)) return; continue }
      while (inFlight >= par && !stop) await sleep(500)
      if (stop) return
      inFlight++
      let why
      try { await waitGate(); why = await whyBlocked(lane) } catch (e) { stop = e.message; code = 6; return } finally { inFlight-- }
      if (blocked.get(lane.name) !== why) console.log(new Date().toISOString(), why ? `BLOCKED ${lane.name}: ${why}` : `OPEN ${lane.name}`)
      blocked.set(lane.name, why)
      if (!why) { refresh(); if (queue.some((q) => q.lane.name === lane.name)) return }
    }
  }
  const refresh = () => {
    const next = []
    for (const lane of conf().lanes) {
      if (!lane.voiceId || lane.hold || blocked.get(lane.name) !== null) continue
      const have = new Set([...readJsonl(file(lane, 'render.jsonl')), ...readJsonl(file(lane, 'held.jsonl'))].map((r) => r.text))
      const texts = textsOf(lane), sample = have.size < 12 ? sampleOf(texts) : new Set()
      for (const text of texts) if (!have.has(text) && !taken.has(key(lane, text))) next.push({ lane, text, first: sample.has(text) ? 0 : 1 })
      if (texts.length && texts.every((x) => have.has(x)) && fs.existsSync(file({ name: lane.slotsFrom || lane.name }, 'slots-complete.txt')) && !fs.existsSync(file(lane, 'finished.txt'))) {
        fs.writeFileSync(file(lane, 'finished.txt'), new Date().toISOString())
        tell(`lane ${lane.name} has every text rendered or held (${texts.length} texts)`)
      }
    }
    queue = next.sort((a, b) => (a.lane.priority || 9) - (b.lane.priority || 9) || a.first - b.first || len(b.text) - len(a.text))
  }
  // The billing cycle turning over (usage falling) ends the run: the credits this run is for are gone, the new month's are not ours.
  // Its clock is known (resetAt), so the run stops 20 s short of it rather than up to a minute after.
  let resetTimer = null
  const checkUsage = async () => {
    const u = await usage(); if (!u || !(u.limitChars > 0)) return
    usageAt = Date.now()
    if (u.limitChars - u.usedChars < creditFloor) { stop = `PREPAID CREDITS NEARLY USED: ${u.usedChars}/${u.limitChars}`; code = 4 }
    const left = u.resetAt ? Date.parse(u.resetAt) - Date.now() - 20000 : null
    if (left !== null && left < 3600000 * 24 && !resetTimer) resetTimer = setTimeout(() => { stop = `RENEWAL DUE ${u.resetAt}`; code = 3 }, Math.max(0, left))
    append(path.join(conf().evidence, 'usage.jsonl'), { used: u.usedChars, limit: u.limitChars, runChars: chars, runTexts: n })
    console.log(new Date().toISOString(), `used ${u.usedChars}/${u.limitChars} | run ${n} texts ${chars} chars | queue ${queue.length}`)
    if (lastUsed !== null && u.usedChars < lastUsed - 1000) { stop = `RENEWED: usage fell ${lastUsed} -> ${u.usedChars}`; code = 3 }
    lastUsed = u.usedChars
  }
  // Kai's Watson 26 Dec: measure the real credits per character on the first batch (balance before and after, nothing in flight)
  // and stop above rateMax, because the three courses may then not fit the balance. rate.json keeps it over restarts;
  // "go": true in it is the parent's word to carry on after a stop. Anyone else's use in the window only pushes the rate up.
  const { rateBatch, rateMax } = conf(), rateFile = path.join(conf().evidence, 'rate.json')
  if (!(rateBatch > 0) || !(rateMax > 0)) throw new Error('lanes.json needs rateBatch and rateMax')
  let rate = fs.existsSync(rateFile) ? JSON.parse(fs.readFileSync(rateFile, 'utf8')) : null
  let inFlight = 0, probing = false
  const saveRate = () => fs.writeFileSync(rateFile, JSON.stringify(rate, null, 1))
  const batchRows = () => conf().lanes.flatMap((l) => readJsonl(file(l, 'render.jsonl'))).filter((x) => x.at >= rate.at && x.charsSpent > 0)
  const rateOpen = () => !!rate && (rate.go === true || rate.perChar <= rateMax)
  /** True when a worker may take a text now; the first worker to find the batch full measures it. */
  const mayStart = async () => {
    if (rateOpen()) return true
    if (rate && rate.perChar !== undefined) { stop = `RATE TOO HIGH: ${rate.perChar} credits per character over ${rate.texts} clips (limit ${rateMax})`; code = 5; return false }
    if (probing) return false
    if (!rate) {
      if (inFlight) return false
      probing = true
      try { const u = await usage(); if (u) { rate = { at: new Date().toISOString(), before: u.usedChars }; saveRate() } } finally { probing = false }
      return !!rate
    }
    if (batchRows().length + inFlight < rateBatch) return true
    if (inFlight) return false
    probing = true
    try {
      // The balance can trail the renders: take it once it has stood still for two minutes.
      let last = null, same = 0
      while (same < 4 && !stop) { await sleep(30000); const u = await usage(); if (!u) continue; same = u.usedChars === last ? same + 1 : 0; last = u.usedChars }
      if (stop) return false
      const rows = batchRows(), spent = rows.reduce((a, x) => a + x.charsSpent, 0), used = last - rate.before
      const mins = (Date.parse(rows[rows.length - 1].at) - Date.parse(rate.at)) / 60000
      // Nothing billed is not a cheap rate, it is no reading.
      if (!(used > 0)) { stop = `NO RATE: balance did not move over ${rows.length} clips`; code = 5; return false }
      Object.assign(rate, { after: last, texts: rows.length, chars: spent, perChar: Math.round(used / spent * 10000) / 10000, clipsPerHour: Math.round(rows.length / mins * 60) }); saveRate()
      if (rate.perChar <= rateMax) tell(`first ${rate.texts} clips: ${rate.perChar} credits per character (${used} credits, ${spent} characters), ${rate.clipsPerHour} clips an hour; under ${rateMax}, fill goes on`)
    } finally { probing = false }
    return false
  }
  const one = async ({ lane, text }) => {
    const body = bodyFor(lane, text)
    const t0 = Date.now()
    for (let i = 0; !stop; i++) {
      let r = null, err = null
      await pace()
      const c0 = Date.now()
      try { r = await http('POST', '/api/audio/render', body) } catch (e) { err = e.message }
      if (Date.now() - c0 > 60000) { stop = `CALL TOOK ${Math.round((Date.now() - c0) / 1000)} s`; code = 6 }
      const j = (r && r.json) || {}
      if (r && r.status < 300 && j.ok) {
        // An unexpected voice is a wrong cast: stop rather than fill a course with it.
        if (j.voiceId && String(j.voiceId).replace(/^elevenlabs_/, '') !== lane.voiceId.replace(/^elevenlabs_/, '')) { stop = `voice ${j.voiceId} came back for ${lane.name}`; return }
        if (++dayRows === 1) tell('first clip row of the day is in')
        n++; chars += j.charsSpent || 0; dayChars += j.charsSpent || 0
        laneCount[lane.name] = (laneCount[lane.name] || 0) + 1
        if (laneCount[lane.name] === 40 && !fs.existsSync(file(lane, 'started.txt'))) { fs.writeFileSync(file(lane, 'started.txt'), new Date().toISOString()); tell(`first 40 clips of lane ${lane.name} are rendered`) }
        append(file(lane, 'render.jsonl'), { text, audioId: j.audioId, source: j.source, charsSpent: j.charsSpent || 0, voiceId: j.voiceId || null, durationMs: j.durationMs || null, ms: Date.now() - t0 }); return
      }
      const msg = `${r ? r.status : 'network'} ${j.code || ''} ${String(j.error || err || '').slice(0, 400)}`
      append(file(lane, 'errors.jsonl'), { text, msg })
      if (/quota_exceeded/i.test(msg)) { stop = `ELEVENLABS EMPTY: ${msg}`; code = 4; return }
      if (j.code === 'GENDER_PREP_MISSING') { append(file(lane, 'held.jsonl'), { text, msg }); return }
      if (['VOICE_POLICY', 'VOICE_NOT_CAST'].includes(j.code)) {
        if (!blocked.get(lane.name)) console.log(new Date().toISOString(), `BLOCKED ${lane.name}: ${msg}`)
        blocked.set(lane.name, j.code); taken.delete(key(lane, text)); queue = queue.filter((q) => q.lane.name !== lane.name); return
      }
      const transient = err || [429, 502, 503, 504].includes(r.status) || /re-record gate|schema cache/.test(msg)
      if (!transient || i >= 60) { stop = `${msg} on "${text}" (${lane.name})`; return }
      await sleep(Math.min(60000, 5000 * (i + 1)))
      await waitGate()
    }
  }
  const worker = async (_, w) => {
    while (!stop && n < limit) {
      if (!mayspend()) { idleSince = null; await sleep(15000); continue }
      // Each day opens with 200 rows at two at once.
      if (queue.length && w >= 2 && dayRows < 200) { idleSince = null; await sleep(5000); continue }
      if (queue.length && !await mayStart()) { idleSince = null; await sleep(1000); continue }
      if (inFlight >= par) { await sleep(500); continue }
      const item = queue.shift()
      if (!item) {
        if (!idleSince) idleSince = Date.now()
        if (Date.now() - idleSince > ([...blocked.values()].some(Boolean) || conf().lanes.some((l) => l.hold) ? idleMin : 2.5) * 60000) return
        await sleep(5000); continue
      }
      idleSince = null
      if (taken.has(key(item.lane, item.text))) continue
      taken.add(key(item.lane, item.text))
      inFlight++
      try { await waitGate(); if (!stop && inHours()) await one(item); else taken.delete(key(item.lane, item.text)) } catch (e) { stop = e.message; code = 6 } finally { inFlight-- }
    }
  }
  await recheck(); refresh(); await checkUsage()
  let ticking = false
  const tick = setInterval(async () => {
    if (ticking) return
    ticking = true
    try { await recheck(); refresh() } catch (e) { console.log('lanes:', e.message) }
    await checkUsage(); ticking = false
  }, 60000)
  await Promise.all(Array.from({ length: par }, (_, w) => worker(_, w)))
  clearInterval(tick); await checkUsage(); clearTimeout(resetTimer)
  console.log(stop ? `STOPPED: ${stop}` : 'fill finished', `| ${n} texts, ${chars} chars this run`)
  fs.writeFileSync(path.join(conf().evidence, 'last-stop.txt'), stop || 'fill finished')
  if (stop) process.exitCode = code
}

async function ready() {
  for (const lane of conf().lanes) {
    const shut = !lane.voiceId ? 'no voice' : lane.hold ? 'hold' : null
    if (!shut) await waitGate()
    console.log(lane.name, shut || (await whyBlocked(lane)) || 'open')
  }
}

async function census(lane) {
  const f = censusFile(lane), done = new Set(readJsonl(f).map((r) => r.audioId)), one = new Map()
  for (const s of slotsOf({ ...lane, onlyVoice: null })) if (s[3] && !done.has(s[3])) one.set(s[3], s)
  const todo = [...one.values()]
  for (let i = 0; i < todo.length; i += 200) {
    await waitGate()
    const b = todo.slice(i, i + 200)
    const r = await http('POST', `/api/production/${lane.course}/link-clip`, { dryRun: true, links: b.map((s) => ({ ...slotField(s), role: lane.role, audioId: s[3] })) })
    if (!r.json || !Array.isArray(r.json.results)) throw new Error(`census ${i}: ${r.status} ${JSON.stringify(r.json).slice(0, 300)}`)
    r.json.results.forEach((x, k) => append(f, { audioId: b[k][3], voiceId: x.voiceId || null, code: x.code || null }))
    console.log(`census ${lane.name} ${i + b.length}/${todo.length}`)
  }
  const v = {}; for (const r of readJsonl(f)) v[r.voiceId] = (v[r.voiceId] || 0) + 1
  console.log(JSON.stringify(v))
}

/** Pure: which slots to repoint. A slot whose current clip is human, or whose voice was not read, is held. */
function linksFor(lane, slotRows, renderRows, voiceOf) {
  const clip = new Map(renderRows.map((r) => [r.text, r.audioId])), links = [], held = {}
  const hold = (w) => { held[w] = (held[w] || 0) + 1 }
  for (const s of slotRows) {
    const to = clip.get(s[2]), base = { ...slotField(s), role: lane.role, audioId: to }
    if (!to) { hold('not-rendered'); continue }
    if (s[3] === to) { hold('already-linked'); continue }
    if (!s[3]) { links.push({ s, l: base }); continue }
    const v = voiceOf.get(s[3])
    if (!v) { hold('current-voice-unknown'); continue }
    if (isHuman(v)) { hold('human'); continue }
    links.push({ s, l: { ...base, replace: true, expectCurrent: s[3] } })
  }
  return { links, held }
}
async function link(lane) {
  const dry = process.argv.includes('--dry'), f = file(lane, 'link.jsonl'), B = 200, maxBatches = Number(arg('--max-batches', Infinity))
  alone('link', 'fill')
  if (!dry && !fs.existsSync(file(lane, 'finished.txt'))) throw new Error('not every text of this lane is rendered or held yet')
  const last = new Map(readJsonl(f).map((r) => [r.key, r])), done = new Set([...last.values()].filter((r) => r.ok && !r.undone).map((r) => r.key))
  const voiceOf = new Map(readJsonl(censusFile(lane)).filter((r) => r.voiceId).map((r) => [r.audioId, r.voiceId]))
  const { links: all, held } = linksFor(lane, slotsOf(lane), readJsonl(file(lane, 'render.jsonl')), voiceOf)
  // Slots that hold a clip already go first, so the first batch is one that can be undone.
  const links = all.filter((x) => !done.has(`${x.s[0]}:${x.s[1]}`)).sort((a, b) => !a.s[3] - !b.s[3]), codes = {}
  console.log(`link ${lane.name}: ${links.length} slots${dry ? ' (dry)' : ''}; held ${JSON.stringify(held)}`)
  for (let i = 0, k = 0, size; i < links.length && k < maxBatches; i += size, k++) {
    size = !dry && !last.size && k === 0 ? 50 : B
    if (k && !dry) await sleep(5000)
    const b = links.slice(i, i + size); let r, took = 0
    if (!dry) for (const x of b) append(file(lane, 'undo.jsonl'), { slot: `${x.s[0]}:${x.s[1]}`, old: x.s[3], new: x.l.audioId })
    for (let t = 0; t < 60; t++) {
      await waitGate()
      const t0 = Date.now()
      try { r = await http('POST', `/api/production/${lane.course}/link-clip`, { dryRun: dry, links: b.map((x) => x.l) }) } catch (e) { r = { status: 0, json: { error: e.message } } }
      took = Date.now() - t0
      if (took > (dry ? 60000 : 5000)) break // a slow write is never sent again
      if (![0, 429, 502, 503, 504].includes(r.status)) break
      await sleep(30000)
    }
    if (!r.json || !Array.isArray(r.json.results)) throw new Error(`link ${i}: ${r.status} ${JSON.stringify(r.json).slice(0, 300)}`)
    r.json.results.forEach((x, k) => {
      const c = x.ok ? (x.changed ? 'changed' : 'same') : x.code; codes[c] = (codes[c] || 0) + 1
      if (!dry) append(f, { key: `${b[k].s[0]}:${b[k].s[1]}`, before: x.before ?? b[k].s[3], after: b[k].l.audioId, ok: !!x.ok, changed: !!x.changed, code: x.code || null, error: x.error || null, eventId: r.json.eventId || null })
    })
    console.log(`link ${i + b.length}/${links.length} event ${r.json.eventId || '-'} ${took}ms ${JSON.stringify(codes)}`)
    if (!dry && took > 5000) throw new Error(`LINK BATCH TOOK ${took} ms, over 5 s: stopped for #528·BC`)
  }
}
/** Put linked slots back to the clip they had, newest state only; a slot that had no clip cannot go back this way and is counted. */
async function undo(lane) {
  const f = file(lane, 'link.jsonl'), max = Number(arg('--max', 200)); alone('link', 'fill')
  const on = [...new Map(readJsonl(f).map((r) => [r.key, r])).values()].filter((r) => r.ok && r.changed && !r.undone), back = on.filter((r) => r.before).slice(0, max)
  const slot = new Map(slotsOf(lane).map((s) => [`${s[0]}:${s[1]}`, s]))
  console.log(`undo ${lane.name}: ${back.length} of ${on.length}; ${on.filter((r) => !r.before).length} had no clip before`)
  for (let i = 0; i < back.length; i += 200) {
    if (i) await sleep(5000)
    await waitGate()
    const b = back.slice(i, i + 200)
    const r = await http('POST', `/api/production/${lane.course}/link-clip`, { dryRun: false, links: b.map((x) => ({ ...slotField(slot.get(x.key)), role: lane.role, audioId: x.before, replace: true, expectCurrent: x.after })) })
    if (!r.json || !Array.isArray(r.json.results)) throw new Error(`undo ${i}: ${r.status} ${JSON.stringify(r.json).slice(0, 300)}`)
    r.json.results.forEach((x, k) => { if (x.ok) append(f, { ...b[k], at: new Date().toISOString(), undone: true }); else console.log(b[k].key, x.code, x.error) })
    console.log(`undone ${r.json.results.filter((x) => x.ok).length}/${b.length}`)
  }
}
async function status() {
  for (const lane of conf().lanes) {
    const r = readJsonl(file(lane, 'render.jsonl')), k = readJsonl(file(lane, 'link.jsonl'))
    console.log(JSON.stringify({ lane: lane.name, texts: textsOf(lane).length, rendered: r.length, chars: r.reduce((a, x) => a + x.charsSpent, 0), held: readJsonl(file(lane, 'held.jsonl')).length, linked: k.filter((x) => x.ok && x.changed).length, linkRefused: k.filter((x) => !x.ok).length, events: [...new Set(k.map((x) => x.eventId).filter(Boolean))].length }))
  }
  console.log(JSON.stringify(await usage()))
}
module.exports = { linksFor, speakerOf }
if (require.main === module) {
  const cmd = process.argv[2], perLane = { slots, plan, census, link, undo }[cmd], fn = perLane ? async () => perLane(laneOf(process.argv[3])) : { ready, fill, status }[cmd]
  if (!fn) { console.error('usage: arabic-el-fill.cjs slots|plan|census|link|undo <lane> | fill | status'); process.exit(64) }
  Promise.resolve().then(fn).catch((e) => { console.error(e); process.exit(1) })
}

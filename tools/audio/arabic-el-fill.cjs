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
let gate = null
/** Red (or an unreadable /health) holds; the answer is shared for 5 s so five workers do not each ask. */
async function waitGate() {
  for (let i = 0; ; i++) {
    if (gate && Date.now() - gate < 5000) return
    try { const h = await http('GET', '/health'); if (h.json && h.json.dbLoadGate && h.json.dbLoadGate.level !== 'red') { gate = Date.now(); return } } catch {}
    if (i % 10 === 0) console.log(new Date().toISOString(), '[gate] red or unreadable, waiting')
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
const textsOf = (lane) => [...new Set(slotsOf(lane).map((s) => s[2]))]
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
  const mayspend = () => {
    if (utcDay() !== day) { day = utcDay(); dayChars = 0 }
    const why = dayChars >= dayMaxChars ? `own daily limit ${dayMaxChars} reached, rest until 00:00Z` : Date.now() - usageAt > 600000 ? 'no credit reading for 10 min' : null
    if (why && !resting) tell(`fill resting: ${why}`)
    if (!why && resting) console.log(new Date().toISOString(), 'fill goes on')
    resting = !!why
    return !why
  }
  const key = (l, t) => l.name + '\u0000' + t
  const blocked = new Map()
  const recheck = async () => {
    for (const lane of conf().lanes) {
      if (!lane.voiceId || lane.hold || (blocked.has(lane.name) && !blocked.get(lane.name))) continue
      const why = await whyBlocked(lane)
      if (blocked.get(lane.name) !== why) console.log(new Date().toISOString(), why ? `BLOCKED ${lane.name}: ${why}` : `OPEN ${lane.name}`)
      blocked.set(lane.name, why)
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
  const one = async ({ lane, text }) => {
    const body = bodyFor(lane, text)
    const t0 = Date.now()
    for (let i = 0; !stop; i++) {
      let r = null, err = null
      try { r = await http('POST', '/api/audio/render', body) } catch (e) { err = e.message }
      const j = (r && r.json) || {}
      if (r && r.status < 300 && j.ok) {
        // An unexpected voice is a wrong cast: stop rather than fill a course with it.
        if (j.voiceId && String(j.voiceId).replace(/^elevenlabs_/, '') !== lane.voiceId.replace(/^elevenlabs_/, '')) { stop = `voice ${j.voiceId} came back for ${lane.name}`; return }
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
  const worker = async () => {
    while (!stop && n < limit) {
      if (!mayspend()) { idleSince = null; await sleep(15000); continue }
      const item = queue.shift()
      if (!item) {
        if (!idleSince) idleSince = Date.now()
        if (Date.now() - idleSince > ([...blocked.values()].some(Boolean) ? idleMin : 2.5) * 60000) return
        await sleep(5000); continue
      }
      idleSince = null
      if (taken.has(key(item.lane, item.text))) continue
      taken.add(key(item.lane, item.text))
      await waitGate()
      if (!stop) await one(item)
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
  await Promise.all(Array.from({ length: par }, worker))
  clearInterval(tick); await checkUsage(); clearTimeout(resetTimer)
  console.log(stop ? `STOPPED: ${stop}` : 'fill finished', `| ${n} texts, ${chars} chars this run`)
  fs.writeFileSync(path.join(conf().evidence, 'last-stop.txt'), stop || 'fill finished')
  if (stop) process.exitCode = code
}

async function ready() {
  for (const lane of conf().lanes) console.log(lane.name, !lane.voiceId ? 'no voice' : lane.hold ? 'hold' : (await whyBlocked(lane)) || 'open')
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
  const dry = process.argv.includes('--dry'), f = file(lane, 'link.jsonl'), B = Number(arg('--batch', 500))
  const done = new Set(readJsonl(f).filter((r) => r.ok).map((r) => r.key))
  const voiceOf = new Map(readJsonl(censusFile(lane)).filter((r) => r.voiceId).map((r) => [r.audioId, r.voiceId]))
  const { links: all, held } = linksFor(lane, slotsOf(lane), readJsonl(file(lane, 'render.jsonl')), voiceOf)
  const links = all.filter((x) => !done.has(`${x.s[0]}:${x.s[1]}`)), codes = {}
  console.log(`link ${lane.name}: ${links.length} slots${dry ? ' (dry)' : ''}; held ${JSON.stringify(held)}`)
  for (let i = 0; i < links.length; i += B) {
    const b = links.slice(i, i + B); let r
    for (let t = 0; t < 60; t++) {
      await waitGate()
      try { r = await http('POST', `/api/production/${lane.course}/link-clip`, { dryRun: dry, links: b.map((x) => x.l) }) } catch (e) { r = { status: 0, json: { error: e.message } } }
      if (![0, 429, 502, 503, 504].includes(r.status)) break
      await sleep(30000)
    }
    if (!r.json || !Array.isArray(r.json.results)) throw new Error(`link ${i}: ${r.status} ${JSON.stringify(r.json).slice(0, 300)}`)
    r.json.results.forEach((x, k) => {
      const c = x.ok ? (x.changed ? 'changed' : 'same') : x.code; codes[c] = (codes[c] || 0) + 1
      if (!dry) append(f, { key: `${b[k].s[0]}:${b[k].s[1]}`, before: x.before ?? b[k].s[3], after: b[k].l.audioId, ok: !!x.ok, changed: !!x.changed, code: x.code || null, error: x.error || null, eventId: r.json.eventId || null })
    })
    console.log(`link ${i + b.length}/${links.length} event ${r.json.eventId || '-'} ${JSON.stringify(codes)}`)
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
  const cmd = process.argv[2], perLane = { slots, plan, census, link }[cmd], fn = perLane ? async () => perLane(laneOf(process.argv[3])) : { ready, fill, status }[cmd]
  if (!fn) { console.error('usage: arabic-el-fill.cjs slots|plan|census|link <lane> | fill | status'); process.exit(64) }
  Promise.resolve().then(fn).catch((e) => { console.error(e); process.exit(1) })
}

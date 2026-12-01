#!/usr/bin/env node
// cs #229 — eng_for_ben known-side gap (canon L35, Kai 1 Dec 13:21Z): the 9 Bengali-only-gap LEGOs of d/7e4d8a25 item 3.
// Reads go through Popty's script-view; renders through tools/audio/render.cjs (the one audio route); writes through
// tools/changeset/apply-changeset.cjs (the edit door). Steps, each resumable:
//   plan      live pre-check against what the doc expects → plan.json (edits + renders) and held rows
//   render    [--dry]  one render per distinct (role, text), library first, no retries → renders.jsonl
//   changeset text edits + explicit audio.link of every new clip, in one file → gap.changeset.jsonl
//   readback  live script-view: every touched row's text and slots → readback.json
'use strict'
const fs = require('fs'), path = require('path'), { execFileSync } = require('child_process')
const DIR = path.resolve(__dirname, '..'), ROOT = path.resolve(DIR, '../..')
const cs = require(path.join(ROOT, 'services/shared/changeset.cjs'))
const COURSE = 'eng_for_ben', AGENT = 'kai-229', POPTY = 'http://localhost:3470'
const PURPOSE = 'cs #229 eng_for_ben known-side gap fix (canon L35, Kai 1 Dec 13:21Z): 9 LEGOs re-voiced without the "…"'
const STOP_RE = /402|CAP|QUOTA|STOP|NOT_IN_CHAIN|BUDGET|LIMIT|REPEAT/i
const F = { plan: path.join(DIR, 'plan.json'), renders: path.join(DIR, 'renders.jsonl'), cs: path.join(DIR, 'gap.changeset.jsonl'), rb: path.join(DIR, 'readback.json') }
// voices eng_for_ben serves on each English slot (nightly copy 30 Nov, seeds 500+: t1 bedd6226, t2 cartesia_d293d509; xai_gfzdpspr5fdp is the t2 voice of the eng_for_* siblings)
const PREF = { target1: ['xai_bedd6226', 'bedd6226'], target2: ['cartesia_d293d509-eb96-4df4-8cfd-80a693aa49a9', 'xai_gfzdpspr5fdp', 'gfzdpspr5fdp'] }
const TEMPLATE = (x) => `ইংরেজিে — '${x}' — হয়:`   // the course's own presentation line (as #714·AM re-rendered S0608L03/S0615L02)
const norm = (t) => String(t == null ? '' : t).normalize('NFC').trim()
const readJsonl = (f) => fs.existsSync(f) ? fs.readFileSync(f, 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l)) : []

// What d/7e4d8a25 (and the live read of 1 Dec 13:23Z) expects each LEGO to be, and what it becomes.
const LEGOS = [
  ['S0534L02', 'চলো ... বাইরে না যাই', "let's not go outside", 'চলো বাইরে না যাই'],
  ['S0547L02', 'কারণ সে ... খেলছিল', 'because he has been playing', 'কারণ সে খেলছিল'],
  ['S0549L02', 'আমাকে ... থাকতে হবে', 'I have got to be', 'আমাকে থাকতে হবে'],
  ['S0557L02', 'চাই তারা ... না বাজাক', "wish they wouldn't play", 'চাই তারা না বাজাক'],
  ['S0589L02', 'আমাকে বলল সে এইমাত্র ... দেখেছে', "told me she'd just seen", 'আমাকে বলল সে এইমাত্র দেখেছে'],
  ['S0599L02', 'খুশিমনে ... চালাতাম', "I'd have been happy to", 'খুশিমনে গাড়ি চালাতাম', "I'd have been happy to drive"],
  ['S0616L01', 'তুমি ... মনে করেছিলে', 'you thought', 'তুমি মনে করেছিলে'],
  ['S0626L02', 'না, ... ধন্যবাদ', 'no thank you', 'না, ধন্যবাদ'],
  // TASTE: lowercase "can I have" — every LEGO in the course is lowercase; the seed's capital is sentence-initial.
  ['S0630L01', 'আমি কি ... পারি', 'could I have', 'আমি কি পারি', 'can I have'],
]
// Phrase rows beyond debut + B01: [id, from known, from target, to known, to target]
const EXTRA = [
  ['S0630L01C03', 'কি ... পারি', 'could have', 'কি পারি', 'can have'],
  ['S0630L01B02', 'এখন আমি কি পারি?', 'could I have now?', 'এখন আমি কি পারি?', 'can I have now?'],
  ['S0630L01B03', 'আজ আমি কি পারি?', 'could I have today?', 'আজ আমি কি পারি?', 'can I have today?'],
  ['S0599L02B02', 'এখন খুশিমনে চালাতাম', "I'd have been happy to now", 'এখন খুশিমনে গাড়ি চালাতাম', "I'd have been happy to drive now"],
  ['S0599L02B03', 'আজ খুশিমনে চালাতাম', "I'd have been happy to today", 'আজ খুশিমনে গাড়ি চালাতাম', "I'd have been happy to drive today"],
  ['S0599L02U02', 'আমরা জানি খুশিমনে চালাতাম।', "we know I'd have been happy to", 'আমরা জানি খুশিমনে গাড়ি চালাতাম।', "we know I'd have been happy to drive"],
  ['S0599L02U03', 'সে বলেছিল খুশিমনে চালাতাম।', "she said I'd have been happy to", 'সে বলেছিল খুশিমনে গাড়ি চালাতাম।', "she said I'd have been happy to drive"],
  ['S0599L02U04', 'আমার বাবা জানেন খুশিমনে চালাতাম।', "my father knows I'd have been happy to", 'আমার বাবা জানেন খুশিমনে গাড়ি চালাতাম।', "my father knows I'd have been happy to drive"],
  ['S0599L02U05', 'আমি জানি খুশিমনে চালাতাম।', "I know I'd have been happy to", 'আমি জানি খুশিমনে গাড়ি চালাতাম।', "I know I'd have been happy to drive"],
]

async function scriptView(seeds) {
  const out = new Map()
  for (const n of [...new Set(seeds)]) {
    const r = await fetch(`${POPTY}/api/production/${COURSE}/script-view?seedStart=S${String(n).padStart(4, '0')}&seedEnd=S${String(n).padStart(4, '0')}`, { headers: { 'x-agent-id': `${AGENT}-read` }, signal: AbortSignal.timeout(60000) })
    if (!r.ok) throw new Error(`script-view ${n} → HTTP ${r.status}`)
    for (const s of (await r.json()).seeds || []) out.set(s.seed_number, s)
  }
  return out
}
const seedOf = (id) => Number(id.slice(1, 5))
const legoOfLive = (live, legoId) => (live.get(seedOf(legoId))?.legos || []).find((l) => l.lego_id === legoId)

async function plan() {
  const live = await scriptView(LEGOS.map(([id]) => seedOf(id)))
  const edits = [], held = [], renders = []
  const want = (role, text, slot) => { let r = renders.find((x) => x.role === role && x.text === text); if (!r) renders.push(r = { role, text, slots: [] }); r.slots.push(slot) }
  for (const [id, fk, ft, tk, tt = ft] of LEGOS) {
    const l = legoOfLive(live, id)
    if (!l) { held.push({ id, why: 'LEGO not served live' }); continue }
    if (norm(l.known_text) !== norm(fk) || norm(l.target_text) !== norm(ft)) { held.push({ id, why: `LEGO drifted: live "${l.known_text} | ${l.target_text}"` }); continue }
    const targetChanges = tt !== ft
    const g = { lego: id, edits: [] }
    g.edits.push({ kind: 'lego', id, from: { known_text: fk, target_text: ft }, to: { known_text: tk, target_text: tt } })
    want('known', tk, { lego: id, slot: 'known' }); want('presentation', TEMPLATE(tk), { lego: id, slot: 'presentation' })
    if (targetChanges) { want('target1', tt, { lego: id, slot: 'target1' }); want('target2', tt, { lego: id, slot: 'target2' }) }
    // the script-view 'lego_debut' row IS the course_legos row (its id is the LEGO uuid), covered by lego.update; only B01 is a phrase
    const rows = [(l.phrases || []).find((p) => p.id === `${COURSE}:${id}B01`)]
    for (const p of rows) {
      if (!p) { held.push({ id, why: 'debut or B01 row missing live' }); continue }
      if (!norm(p.known_text).includes('...')) { held.push({ id: p.id, why: `no "..." live: "${p.known_text}"` }); continue }
      const q = /[?？]\s*$/.test(p.known_text) ? '?' : ''
      const pk = tk + q, pt = targetChanges ? tt + (/[?？]\s*$/.test(p.target_text) ? '?' : '') : p.target_text
      if (norm(p.known_text.replace(/\s*\.\.\.\s*/, ' ')) !== norm(pk) && id !== 'S0599L02') { held.push({ id: p.id, why: `gap removal does not give the planned text: "${p.known_text}"` }); continue }
      // debut + B01 keep sharing the LEGO's own clips, as they do today (S0630L01B01 "?" included: its "can I have?" is
      // refused EXISTS_IN_LANGUAGE with no clip in the target1 voice; same words, as before the edit)
      g.edits.push({ kind: 'phrase', id: p.id, from: { known_text: p.known_text, target_text: p.target_text }, to: { known_text: pk, target_text: pt }, audio: { known: tk, target: tt } })
      want('known', tk, { phrase: p.id, slot: 'known' })
      if (pt !== p.target_text) { want('target1', tt, { phrase: p.id, slot: 'target1' }); want('target2', tt, { phrase: p.id, slot: 'target2' }) }
    }
    edits.push(g)
  }
  for (const [sid, fk, ft, tk, tt] of EXTRA) {
    const lid = sid.slice(0, 8), l = legoOfLive(live, lid), pid = `${COURSE}:${sid}`
    const p = (l?.phrases || []).find((x) => x.id === pid)
    if (!p) { held.push({ id: sid, why: 'not served live' }); continue }
    if (norm(p.known_text) !== norm(fk) || norm(p.target_text) !== norm(ft)) { held.push({ id: sid, why: `drifted: live "${p.known_text} | ${p.target_text}"` }); continue }
    const g = edits.find((x) => x.lego === lid)
    if (!g) { held.push({ id: sid, why: `its LEGO ${lid} is held` }); continue }
    g.edits.push({ kind: 'phrase', id: pid, from: { known_text: fk, target_text: ft }, to: { known_text: tk, target_text: tt } })
    if (tk !== fk) want('known', tk, { phrase: pid, slot: 'known' })
    if (tt !== ft) { want('target1', tt, { phrase: pid, slot: 'target1' }); want('target2', tt, { phrase: pid, slot: 'target2' }) }
  }
  const out = { course: COURSE, job: '#229', at: new Date().toISOString(), source: 'live script-view', edits, held, renders }
  fs.writeFileSync(F.plan, JSON.stringify(out, null, 1))
  console.log(`plan: ${edits.length} LEGO groups, ${edits.reduce((n, g) => n + g.edits.length, 0)} row edits, ${renders.length} renders, ${held.length} held`)
  for (const h of held) console.log('  held', h.id, h.why)
}

function renderCall(r, dry) {
  const args = [path.join(ROOT, 'tools/audio/render.cjs'), '--course', COURSE, '--role', r.role, '--text', r.text, '--purpose', PURPOSE]
  if (dry) args.push('--dry-run')
  let out; try { out = execFileSync('node', args, { encoding: 'utf8', env: { ...process.env, AGENT_ID: AGENT }, timeout: 180000 }) } catch (e) { out = String(e.stdout || '') + String(e.stderr || '') }
  try { return JSON.parse(out) } catch { return { ok: false, code: 'NO_JSON', error: out.slice(0, 300) } }
}
function render(dry) {
  const { renders } = JSON.parse(fs.readFileSync(F.plan, 'utf8'))
  const got = new Set(readJsonl(F.renders).filter((x) => x.ok && x.audioId).map((x) => `${x.role}|${x.text}`))
  let total = 0, byRole = {}
  for (const r of renders) {
    if (!dry && got.has(`${r.role}|${r.text}`)) continue
    let a = renderCall(r, dry)
    // EXISTS_IN_LANGUAGE: these English words are already recorded (another eng_for_* course). The guard's own answer is
    // "link an existing clip" — no second performance. Pick the one in the voice this course serves on that slot.
    if (!a.ok && a.code === 'EXISTS_IN_LANGUAGE' && Array.isArray(a.existing)) {
      const pref = PREF[r.role] || []
      const pick = pref.map((v) => a.existing.find((x) => x.voiceId === v)).find(Boolean)
      if (pick) a = { ok: true, source: `existing-in-language:${pick.courseCode}:${pick.voiceId}`, audioId: pick.audioId, charsSpent: 0, wouldSpendChars: 0 }
    }
    const n = Number(dry ? a.wouldSpendChars : a.charsSpent) || 0; total += n; byRole[r.role] = (byRole[r.role] || 0) + n
    const rec = { at: new Date().toISOString(), dry, role: r.role, text: r.text, ok: !!a.ok, source: a.source || null, audioId: a.audioId || null, s3Key: a.s3Key || null, chars: n, code: a.code || null, error: a.error ? String(a.error).slice(0, 300) : null }
    console.log(JSON.stringify(rec))
    if (!dry) fs.appendFileSync(F.renders, JSON.stringify(rec) + '\n')
    if (!a.ok && STOP_RE.test(`${a.code} ${a.error || ''}`)) { console.log(`STOPPED: ${a.code} — the refusal is the answer`); break }
  }
  console.log(`render${dry ? ' (dry)' : ''}: ${total} chars`, JSON.stringify(byRole))
}

function changeset() {
  const p = JSON.parse(fs.readFileSync(F.plan, 'utf8'))
  const clip = new Map(readJsonl(F.renders).filter((x) => x.ok && x.audioId).map((x) => [`${x.role}|${x.text}`, x.audioId]))
  const ops = [], held = []
  for (const g of p.edits) {
    const mine = []
    const rs = p.renders.filter((r) => r.slots.some((s) => s.lego === g.lego || (s.phrase && g.edits.some((e) => e.id === s.phrase))))
    const missing = rs.filter((r) => !clip.has(`${r.role}|${r.text}`))
    if (missing.length) { held.push({ lego: g.lego, why: `no clip for ${missing.map((m) => `${m.role} "${m.text}"`).join('; ')}` }); continue }
    for (const e of g.edits) mine.push(e.kind === 'lego'
      ? { op: 'lego.update', lego_id: e.id, set: e.to, expect: e.from }
      : { op: 'phrase.update', phrase_id: e.id, set: e.to, expect: e.from })
    for (const r of rs) for (const s of r.slots) mine.push(s.lego
      ? { op: 'audio.link', target: 'lego', lego_id: s.lego, slot: s.slot, audio_id: clip.get(`${r.role}|${r.text}`) }
      : { op: 'audio.link', target: 'phrase', phrase_id: s.phrase, slot: s.slot, audio_id: clip.get(`${r.role}|${r.text}`),
          // B01 shares the LEGO's clip; S0630L01B01 adds only a "?" to the same words (the door asks for this flag)
          ...(g.edits.find((e) => e.id === s.phrase)?.audio && g.edits.find((e) => e.id === s.phrase).to.target_text !== r.text && s.slot !== 'known' || (s.slot === 'known' && g.edits.find((e) => e.id === s.phrase)?.audio && g.edits.find((e) => e.id === s.phrase).to.known_text !== r.text) ? { allow_text_mismatch: true } : {}) })
    // ONE changeset per LEGO, applied as one batch: a LEGO's text edits and its clip links land in one transaction
    // (all 87 ops in one hit the 5 s statement cap, 1 Dec 13:43Z)
    const f = path.join(DIR, 'changesets', `${g.lego}.changeset.jsonl`); fs.mkdirSync(path.dirname(f), { recursive: true })
    if (!fs.existsSync(f)) cs.write(f, { course: COURSE, id: `eng_for_ben-229-${g.lego}`, job: '#229 (Kai)', why: `L35: delete the "…" from the Bengali prompt of ${g.lego}, new clips linked`, source: 'plan.json (live) + renders.jsonl' }, mine)
    ops.push(...mine)
  }
  console.log(`changeset: ${ops.length} ops in ${p.edits.length - held.length} files; held ${JSON.stringify(held)}`)
}

async function readback() {
  const p = JSON.parse(fs.readFileSync(F.plan, 'utf8'))
  const live = await scriptView(p.edits.map((g) => seedOf(g.lego)))
  const clip = new Map(readJsonl(F.renders).filter((x) => x.ok && x.audioId).map((x) => [`${x.role}|${x.text}`, x.audioId]))
  const rows = [], silent = [], wrong = []
  for (const g of p.edits) {
    const l = legoOfLive(live, g.lego)
    for (const e of g.edits) {
      const row = e.kind === 'lego' ? (l?.phrases || []).find((x) => x.type === 'lego_debut') : (l?.phrases || []).find((x) => x.id === e.id)
      const text = row ? { known: row.known_text, target: row.target_text } : null
      const ok = !!row && norm(row.known_text) === norm(e.to.known_text) && norm(row.target_text) === norm(e.to.target_text)
      const served = row ? { known: row.known_audio_uuid, target1: row.target1_audio_uuid, target2: row.target2_audio_uuid } : null
      const r = { id: e.id, kind: e.kind, text_ok: ok, text, served }
      if (served) {
        for (const [s, v] of Object.entries(served)) if (!v) silent.push(`${e.id} ${s}`)
        const ak = e.audio ? e.audio.known : e.to.known_text, at = e.audio ? e.audio.target : e.to.target_text
        if (e.to.known_text !== e.from.known_text && served.known !== clip.get(`known|${ak}`)) wrong.push(`${e.id} known not the new clip`)
        if (e.to.target_text !== e.from.target_text) for (const s of ['target1', 'target2']) if (served[s] !== clip.get(`${s}|${at}`)) wrong.push(`${e.id} ${s} not the new clip`)
      }
      if (!ok) wrong.push(`${e.id} text`)
      rows.push(r)
    }
  }
  const out = { at: new Date().toISOString(), rows_checked: rows.length, silent_slots: silent.length, silent, wrong, rows,
    note: 'LEGO rows are read from script-view\'s lego_debut row (the course_legos row itself); presentation slot is checked against the ledger, not served here.' }
  fs.writeFileSync(F.rb, JSON.stringify(out, null, 1))
  console.log(`readback: ${rows.length} rows, ${silent.length} silent, ${wrong.length} wrong`, wrong.slice(0, 20))
}

async function listen() {
  const { renders } = JSON.parse(fs.readFileSync(F.plan, 'utf8'))
  const log = readJsonl(F.renders).filter((r) => r.ok && r.source === 'rendered' && r.s3Key)
  const dir = path.join(process.env.CS_SCRATCH || require('os').tmpdir(), 'ben229-clips'); fs.mkdirSync(dir, { recursive: true })
  const clips = []
  for (const [i, r] of log.entries()) {
    const f = path.join(dir, `${i + 1}.mp3`)
    if (!fs.existsSync(f)) { const res = await fetch(`https://ssi-audio-stage.s3.eu-west-1.amazonaws.com/${r.s3Key}`); if (!res.ok) { console.log(`listen: ${r.s3Key} HTTP ${res.status}`); continue } fs.writeFileSync(f, Buffer.from(await res.arrayBuffer())) }
    const slots = (renders.find((x) => x.role === r.role && x.text === r.text) || { slots: [] }).slots.map((x) => (x.lego || x.phrase.split(':')[1])).join(', ')
    clips.push({ label: `${i + 1}. ${slots} · ${r.role} · ${r.text} · clip ${r.audioId} · UNHEARD`, file: f })
  }
  const spec = path.join(dir, 'listen-page.json')
  fs.writeFileSync(spec, JSON.stringify({ title: `eng_for_ben known-side gap (#229) — ${clips.length} new clips, UNHEARD`, review: true,
    intro: 'Every clip newly rendered for the 9 LEGOs whose Bengali prompt had a "…" (canon L35, Kai 1 Dec): the Bengali prompts and LEGO intros without the pause, and the new English for S0599L02 (happy to drive) and S0630L01 (can I have). All UNHEARD. Clips re-used from the library are not here.', clips }, null, 1))
  const out = execFileSync('node', [path.join(require('os').homedir(), 'command-surface/tools/clip-page.cjs'), spec], { encoding: 'utf8' })
  console.log(`listen: ${out.trim()}`)
  fs.writeFileSync(path.join(DIR, 'listen-page.url'), out.trim() + '\n')
}

const [cmd, flag] = process.argv.slice(2)
const run = { plan, render: () => render(flag === '--dry'), changeset, readback, listen }[cmd]
if (!run) { console.error('usage: gap.cjs plan|render [--dry]|changeset|readback'); process.exit(64) }
Promise.resolve(run()).catch((e) => { console.error(e); process.exit(1) })

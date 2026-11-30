#!/usr/bin/env node
// cs #712 (copy of apply-346): English (known) clip for every jpn_for_eng row this job re-worded (seeds 451-668), through Popty's ONE route.
// Daytime variant of #234's night-audio.cjs (its night() gate lifted per Kai's daytime brief; same two calls):
//   node tools/audio/render.cjs (POST /api/audio/render: library first, spend guard, ONE render, no retries), then
//   POST /api/production/jpn_for_eng/link-clip FILL-ONLY (never `replace`).
//   node audio.cjs --price               dry run for every op in ops-rewords.json + ops-addend.json (spends nothing)
//   node audio.cjs --render <live.json>  render (no link) for every op whose LIVE row still reads the old English
//   node audio.cjs --attach              verify each clip alive, put known_audio_id into the ops (see below)
// Any refusal (402, CAP, QUOTA, STOP, NOT_IN_CHAIN, REPEAT, …) STOPS the run: logged verbatim, never retried. Cap 3,500 charsSpent (brief: stop and report above that).
// Japanese is never asked for. Talks only to Popty HTTP; no DB.
'use strict'
const fs = require('fs'), path = require('path')
const { execFileSync } = require('child_process')
const ROOT = path.resolve(__dirname, '../../..')
const COURSE = 'jpn_for_eng', CAP = 3500, AGENT = 'kai-712-jpn-open-end', PURPOSE = 'cs #712 jpn open-end rescan apply, seeds 451-668 (Kai family approved 25 Nov; rescan #696)'
const LOG = path.join(__dirname, 'audio.jsonl')
const ops = ['rewords', 'addend'].flatMap((k) => JSON.parse(fs.readFileSync(path.join(__dirname, `ops-${k}.json`), 'utf8')))
  .sort((a, b) => a.phrase_id.localeCompare(b.phrase_id))
const render = (text, dry) => {
  const args = [path.join(ROOT, 'tools/audio/render.cjs'), '--course', COURSE, '--role', 'known', '--text', text, '--purpose', PURPOSE, '--job', '#712']
  if (dry) args.push('--dry-run')
  let out; try { out = execFileSync('node', args, { encoding: 'utf8', env: { ...process.env, AGENT_ID: AGENT } }) } catch (e) { out = String(e.stdout || '') + String(e.stderr || '') }
  try { return JSON.parse(out) } catch { return { ok: false, code: 'NO_ANSWER', error: String(out).slice(0, 400) } }
}
;(async () => {
  if (process.argv[2] === '--price') {
    const recs = []; let chars = 0, renderChars = 0; const tally = {}
    for (const o of ops) {
      const t = o.set.known_text, r = render(t, true)
      const k = r.ok ? `ok_${r.source}` : `refused_${r.code}`; tally[k] = (tally[k] || 0) + 1; chars += t.length
      if (r.ok && r.source !== 'library') renderChars += t.length
      recs.push({ id: o.phrase_id, text: t, ok: !!r.ok, source: r.source, code: r.code, voiceId: r.voiceId || null, error: r.error && String(r.error).slice(0, 200) })
    }
    fs.writeFileSync(path.join(__dirname, 'price.json'), JSON.stringify({ at: new Date().toISOString(), slots: ops.length, chars, render_chars: renderChars, tally, recs }, null, 1) + '\n')
    console.log(JSON.stringify({ slots: ops.length, chars, render_chars: renderChars, tally })); return
  }
  // cs #712 MAKE-BEFORE-BREAK (the #352 shape, not #346's link-after): `node audio.cjs --render <live.json>` makes the clip
  // for every new English line while the row still reads its OLD text (nothing linked, nothing unlinked); then
  // `node audio.cjs --attach` verifies each clip is alive (Popty audio url answers with bytes) and writes
  // ops-<kind>.json with set.known_audio_id beside set.known_text, so the text and its new clip land in ONE op.
  // A refused line (e.g. EXISTS_IN_LANGUAGE) gets no clip; --attach moves its op to precheck.json `held` (old text +
  // old clip stay live, nothing silent).
  if (process.argv[2] === '--attach') {
    const recs = new Map(fs.readFileSync(LOG, 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l)).map((r) => [r.id, r]))
    const pc = JSON.parse(fs.readFileSync(path.join(__dirname, 'precheck.json'), 'utf8')); const tally = {}
    for (const kind of ['rewords', 'addend']) {
      const f = path.join(__dirname, `ops-${kind}.json`); const keep = []
      for (const o of JSON.parse(fs.readFileSync(f, 'utf8'))) {
        const r = recs.get(o.phrase_id)
        let alive = null
        if (r && r.ok && r.audioId) {
          const u = await fetch(`http://localhost:3470/api/production/${COURSE}/audio/${r.audioId}/url`, { headers: { 'x-agent-id': AGENT } }).then((x) => x.json()).catch(() => ({}))
          if (u.url) { const b = await fetch(u.url).then((x) => x.arrayBuffer()).catch(() => null); alive = b ? b.byteLength : 0 }
          r.alive_bytes = alive
        }
        if (alive > 1000) { o.set.known_audio_id = r.audioId; keep.push(o); tally.attached = (tally.attached || 0) + 1 }
        else {
          pc.held.push({ kind, phrase_id: o.phrase_id, english_expected: o.expect.known_text, japanese_expected: o.expect.target_text, live_now: null,
            english_new: o.set.known_text, reason: r ? `no live clip for the new English: ${r.code || 'clip not alive'} ${String(r.error || '').slice(0, 300)}` : 'never rendered' })
          tally.held = (tally.held || 0) + 1
        }
      }
      fs.writeFileSync(f, JSON.stringify(keep, null, 1) + '\n')
    }
    fs.writeFileSync(path.join(__dirname, 'precheck.json'), JSON.stringify(pc, null, 1) + '\n')
    fs.writeFileSync(LOG, [...recs.values()].map((r) => JSON.stringify(r)).join('\n') + '\n')
    console.log(JSON.stringify(tally)); return
  }
  if (process.argv[2] !== '--render') { console.error('usage: --price | --render <live.json> | --attach'); process.exit(2) }
  const live = JSON.parse(fs.readFileSync(process.argv[3], 'utf8')); const P = new Map()
  for (const s of live.seeds) for (const l of s.legos) for (const p of l.basket_phrases) P.set(p.id, p)
  const prior = fs.existsSync(LOG) ? fs.readFileSync(LOG, 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l)) : []
  const logged = new Set(prior.map((r) => r.id)); let spent = prior.reduce((a, r) => a + (Number(r.charsSpent) || 0), 0)
  const tally = {}; const bump = (k) => { tally[k] = (tally[k] || 0) + 1 }; let stop = null
  for (const o of ops) {
    const p = P.get(o.phrase_id), t = o.set.known_text
    if (logged.has(o.phrase_id)) { bump('already_logged'); continue }
    if (!p || p.known_text !== o.expect.known_text) { bump('live_not_old_text'); continue }
    if (spent + t.length > CAP) { stop = `cap: ${spent} + ${t.length} > ${CAP}`; break }
    const r = render(t, false)
    const rec = { at: new Date().toISOString(), id: o.phrase_id, text: t, japanese: o.expect.target_text, old_known_audio_id: p.known_audio_id, ok: !!r.ok, source: r.source, code: r.code,
      audioId: r.audioId, s3Key: r.s3Key, durationMs: r.durationMs, editEventId: r.editEventId, charsSpent: r.charsSpent || 0, error: r.error && String(r.error).slice(0, 400) }
    fs.appendFileSync(LOG, JSON.stringify(rec) + '\n'); spent += Number(rec.charsSpent) || 0
    bump(r.ok ? `ok_${r.source}` : `refused_${r.code}`)
    // EXISTS_IN_LANGUAGE is a per-line answer (that line needs a casting call), not a spend/stop signal: log it, go on.
    if (!r.ok && r.code !== 'EXISTS_IN_LANGUAGE') { stop = `STOPPED on refusal: ${r.code} ${String(r.error || '').slice(0, 300)}`; break }
  }
  console.log(`audio cs712: ${ops.length} slot(s) ${JSON.stringify(tally)}; charsSpent total ${spent}/${CAP}${stop ? `; ${stop}` : ''}`)
  process.exit(stop && /STOPPED/.test(stop) ? 3 : 0)
})()

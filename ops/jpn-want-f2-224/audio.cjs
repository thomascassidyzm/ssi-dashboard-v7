#!/usr/bin/env node
// cs #224 (shape of apply-712/audio.cjs): clips for this job's new texts, through Popty's ONE route only
// (tools/audio/render.cjs -> POST /api/audio/render: library first, spend guard, ONE render, no retries). Nothing is linked here.
//   node audio.cjs <wants.json> --price     dry run every want (spends nothing) -> <wants>.price.json
//   node audio.cjs <wants.json> --render    render each want not yet in audio.jsonl; any refusal other than EXISTS_IN_LANGUAGE STOPS the run
//   node audio.cjs <wants.json> --verify    check each logged clip is alive (Popty url answers with bytes) -> alive_bytes in audio.jsonl
// wants.json = [{key:"S0153L02U07", role:"known"|"target1"|"target2"|"presentation", text:"…"}]. Cast voice by default (no voiceId).
'use strict'
const fs = require('fs'), path = require('path'), { execFileSync } = require('child_process')
const ROOT = path.resolve(__dirname, '../..'), COURSE = 'jpn_for_eng', AGENT = 'kai-224-jpn-want', CAP = 6000
const PURPOSE = 'cs #224 jpn_for_eng want F2 apply (Kai YES 1 Dec 13:14Z)', LOG = path.join(__dirname, 'audio.jsonl')
const [wf, mode] = process.argv.slice(2); const wants = JSON.parse(fs.readFileSync(wf, 'utf8'))
const render = (w, dry) => {
  const a = [path.join(ROOT, 'tools/audio/render.cjs'), '--course', COURSE, '--role', w.role, '--text', w.text, '--purpose', PURPOSE, '--job', '#224']
  if (w.lego) a.push('--lego', w.lego)
  if (dry) a.push('--dry-run')
  let out; try { out = execFileSync('node', a, { encoding: 'utf8', env: { ...process.env, AGENT_ID: AGENT } }) } catch (e) { out = String(e.stdout || '') + String(e.stderr || '') }
  try { return JSON.parse(out) } catch { return { ok: false, code: 'NO_ANSWER', error: String(out).slice(0, 400) } }
}
const k = (w) => `${w.key}|${w.role}|${w.text}`
const logged = () => new Map((fs.existsSync(LOG) ? fs.readFileSync(LOG, 'utf8').split('\n').filter(Boolean).map(JSON.parse) : []).map((r) => [k(r), r]))
;(async () => {
  if (mode === '--price') {
    const tally = {}; let render_chars = 0; const recs = []
    for (const w of wants) { const r = render(w, true); const t = r.ok ? `ok_${r.source}` : `refused_${r.code}`; tally[t] = (tally[t] || 0) + 1
      if (r.ok && r.source !== 'library') render_chars += w.text.length; recs.push({ ...w, ok: !!r.ok, source: r.source, code: r.code, voiceId: r.voiceId, error: r.error && String(r.error).slice(0, 200) }) }
    fs.writeFileSync(wf.replace(/\.json$/, '.price.json'), JSON.stringify({ at: new Date().toISOString(), tally, render_chars, recs }, null, 1) + '\n')
    console.log(JSON.stringify({ wants: wants.length, tally, render_chars })); return
  }
  if (mode === '--render') {
    const L = logged(); let spent = [...L.values()].reduce((a, r) => a + (Number(r.charsSpent) || 0), 0); const tally = {}; let stop = null
    for (const w of wants) {
      if (L.has(k(w)) && L.get(k(w)).ok) { tally.already = (tally.already || 0) + 1; continue }
      if (spent + w.text.length > CAP) { stop = `cap ${spent}+${w.text.length}>${CAP}`; break }
      const r = render(w, false)
      const rec = { at: new Date().toISOString(), ...w, ok: !!r.ok, source: r.source, code: r.code, audioId: r.audioId, s3Key: r.s3Key, voiceId: r.voiceId, charsSpent: r.charsSpent || 0, error: r.error && String(r.error).slice(0, 400) }
      fs.appendFileSync(LOG, JSON.stringify(rec) + '\n'); spent += rec.charsSpent; const t = r.ok ? `ok_${r.source}` : `refused_${r.code}`; tally[t] = (tally[t] || 0) + 1
      if (!r.ok && r.code !== 'EXISTS_IN_LANGUAGE') { stop = `STOPPED on refusal ${r.code}: ${String(r.error || '').slice(0, 300)}`; break }
    }
    console.log(JSON.stringify({ tally, spent_total: spent, stop })); process.exit(stop && /STOPPED/.test(stop) ? 3 : 0)
  }
  if (mode === '--verify') {
    const L = logged(); const tally = {}
    for (const w of wants) { const r = L.get(k(w)); if (!r || !r.ok || !r.audioId) { tally.none = (tally.none || 0) + 1; continue }
      const u = await fetch(`http://localhost:3470/api/production/${COURSE}/audio/${r.audioId}/url`, { headers: { 'x-agent-id': AGENT } }).then((x) => x.json()).catch(() => ({}))
      let n = 0; if (u.url) { const b = await fetch(u.url).then((x) => x.arrayBuffer()).catch(() => null); n = b ? b.byteLength : 0 }
      r.alive_bytes = n; tally[n > 1000 ? 'alive' : 'dead'] = (tally[n > 1000 ? 'alive' : 'dead'] || 0) + 1 }
    fs.writeFileSync(LOG, [...L.values()].map((r) => JSON.stringify(r)).join('\n') + '\n'); console.log(JSON.stringify(tally)); return
  }
  console.error('mode: --price | --render | --verify'); process.exit(2)
})()

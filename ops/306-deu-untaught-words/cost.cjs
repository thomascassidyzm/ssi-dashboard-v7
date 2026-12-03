#!/usr/bin/env node
'use strict'
// cs #306·AO: price every clip slot of plan.json BEFORE any row is written (dry renders only: library first, nothing spent),
// so rows that would not fit under the job cap are held whole instead of written and left silent. → cost.json
const fs = require('fs'); const path = require('path')
const P = JSON.parse(fs.readFileSync(path.join(__dirname, 'plan.json'), 'utf8'))
const VOICE = { known: 'cartesia_d293d509-eb96-4df4-8cfd-80a693aa49a9', target1: 'cartesia_b9de4a89-2257-424b-94c2-db18ba68c81a', target2: 'cartesia_afa425cf-5489-4a09-8a3f-d3cb1f82150d', presentation: '71a7ad14-091c-4e8e-a314-022ece01c121' }
const slots = []
for (const e of P.rows) if (e.after) for (const role of e.clips_needed) slots.push({ id: e.id, role, text: role === 'known' ? e.after.known : e.after.target, known: e.after.known })
for (const l of P.new_legos || []) {
  for (const role of l.clips_needed) slots.push({ id: l.lego_id, role, text: role === 'presentation' ? l.intro : role === 'known' ? l.known : l.target, known: l.known })
  for (const r of l.rows) for (const role of r.clips_needed) slots.push({ id: r.id.split(':')[1], role, text: role === 'known' ? r.known : r.target, known: r.known })
}
;(async () => {
  const seen = new Map(); const out = []
  for (const s of slots) {
    const key = `${s.role}|${s.text}`
    if (!seen.has(key)) {
      const r = await fetch('http://localhost:3470/api/audio/render', { method: 'POST', headers: { 'Content-Type': 'application/json', 'x-agent-id': 'kai-306-deu-untaught' },
        body: JSON.stringify({ courseCode: 'deu_for_eng', role: s.role, text: s.text, voiceId: VOICE[s.role], dryRun: true, purpose: 'cs #306 pricing (dry)', ...(s.role.startsWith('target') ? { knownText: s.known } : {}) }) })
      const b = await r.json().catch(() => ({}))
      let cost, how
      if (b.ok) { cost = b.wouldSpendChars ?? 0; how = b.source }
      else if (b.code === 'EXISTS_IN_LANGUAGE') { const own = String(b.error).includes(`(voice ${VOICE[s.role]},`); cost = own ? 0 : s.text.length; how = own ? 'exists-course-voice' : 'exists-other-voice→re-record' }
      else { cost = null; how = `REFUSED ${r.status} ${b.code} ${String(b.error || '').slice(0, 120)}` }
      seen.set(key, { cost, how })
    }
    out.push({ ...s, ...seen.get(key) })
  }
  const byRow = {}; for (const o of out) { (byRow[o.id] ||= { chars: 0, refused: [] }); if (o.cost == null) byRow[o.id].refused.push(o.role + ': ' + o.how); else byRow[o.id].chars += o.cost }
  const total = Object.values(byRow).reduce((n, r) => n + r.chars, 0)
  fs.writeFileSync(path.join(__dirname, 'cost.json'), JSON.stringify({ at: new Date().toISOString(), total, slots: out, byRow }, null, 1))
  const hows = {}; for (const v of seen.values()) hows[v.how.split(' ')[0]] = (hows[v.how.split(' ')[0]] || 0) + 1
  console.log('unique slots', seen.size, 'total chars', total, hows, 'refused rows', Object.entries(byRow).filter(([, r]) => r.refused.length).map(([k, r]) => k + ' ' + r.refused.join('; ')))
})()

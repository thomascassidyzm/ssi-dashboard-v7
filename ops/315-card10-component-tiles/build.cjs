// cs #315: pure builder (no network, no DB). Reads the live reads in this dir (script-view component rows + seed baskets) and
// english.json; writes mx.batch.json (spa_mx_for_eng echo tiles, seeds 600-667) and es.batch.json (spa_for_eng creo que rows).
// Each phrase.update / lego.update carries an expect of the live read, so drift aborts the batch.
'use strict'
const fs = require('fs'); const path = require('path'); const D = __dirname
const eq = (a, b) => a.trim().toLowerCase() === b.trim().toLowerCase()
const en = JSON.parse(fs.readFileSync(path.join(D, 'english.json'))); delete en._note
const E = (k) => { const v = en[k]; return v == null ? null : typeof v === 'string' ? v : v.en }
const used = new Set(); const table = []
// ---- (A) spa_mx_for_eng
const mxRows = JSON.parse(fs.readFileSync(path.join(D, 'mx-comps.json')))
const baskets = {}
for (const f of fs.readdirSync(path.join(D, 'live')).filter((f) => f.startsWith('mx-b-'))) Object.assign(baskets, JSON.parse(fs.readFileSync(path.join(D, 'live', f))).baskets)
const mx = []
for (const [lid, b] of Object.entries(baskets).sort()) {
  const rows = mxRows.filter((r) => r.l === lid)
  const comps = b.components || []
  const echoJ = comps.filter((c) => eq(c.known, c.target)); const echoR = rows.filter((r) => eq(r.k, r.t))
  if (!echoJ.length && !echoR.length) continue
  for (const r of echoR) {
    const k = `${lid}|${r.t}`; const v = E(k); if (!v) throw new Error('no English for row ' + k); used.add(k)
    mx.push({ op: 'phrase.update', phrase_id: r.id, set: { known_text: v }, expect: { known_text: r.k, target_text: r.t, phrase_role: 'component' } })
    table.push({ course: 'spa_mx_for_eng', lego: lid, lego_pair: `${b.lego.known} | ${b.lego.target}`, row: r.id, was: `${r.k} | ${r.t}`, now: `${v} | ${r.t}`, best: typeof en[k] === 'object' ? en[k].best : null })
  }
  if (echoJ.length) {
    const next = comps.map((c) => { if (!eq(c.known, c.target)) return c; const k = `${lid}|${c.target}`; const v = E(k); if (!v) throw new Error('no English for JSON ' + k); used.add(k); return { ...c, known: v } })
    mx.push({ op: 'lego.update', lego_id: lid, set: { components: next }, expect: { known_text: b.lego.known, target_text: b.lego.target, type: b.type, components: comps } })
  }
}
const unused = Object.keys(en).filter((k) => !used.has(k)); if (unused.length) throw new Error('unused English: ' + unused)
// ---- (B) spa_for_eng: component ROWS under creo LEGOs that still say pienso (the LEGOs' components JSON already says creo)
const esRows = JSON.parse(fs.readFileSync(path.join(D, 'es-comps.json')))
const es = []
for (const r of esRows.filter((r) => /creo/.test(r.lt) && /piens/i.test(r.t))) {
  const t = r.t.replace(/^Pienso/, 'Creo').replace(/^pienso/, 'creo'); if (t === r.t) throw new Error('no pienso at start: ' + r.id)
  es.push({ op: 'phrase.update', phrase_id: r.id, set: { target_text: t }, expect: { known_text: r.k, target_text: r.t, phrase_role: 'component' } })
  table.push({ course: 'spa_for_eng', lego: r.l, lego_pair: `${r.lk} | ${r.lt}`, row: r.id, was: `${r.k} | ${r.t}`, now: `${r.k} | ${t}`, best: null })
}
const sn = (o) => +(o.phrase_id || o.lego_id).match(/S(\d{4})L/)[1]  // two batches: the door caps a request at 100 ops
fs.writeFileSync(path.join(D, "mx1.batch.json"), JSON.stringify(mx.filter((o) => sn(o) <= 620), null, 1)); fs.writeFileSync(path.join(D, "mx2.batch.json"), JSON.stringify(mx.filter((o) => sn(o) > 620), null, 1))
fs.writeFileSync(path.join(D, 'es.batch.json'), JSON.stringify(es, null, 1))
fs.writeFileSync(path.join(D, 'tiles.json'), JSON.stringify(table, null, 1))
const kn = [...new Set(table.filter((t) => t.course === 'spa_mx_for_eng').map((t) => t.now.split(' | ')[0]))]
const tg = [...new Set(es.map((o) => o.set.target_text))]
console.log(`mx ops ${mx.length} (rows ${mx.filter((o) => o.op === 'phrase.update').length}, legos ${mx.filter((o) => o.op === 'lego.update').length}); es ops ${es.length}`)
console.log(`English texts ${kn.length}, ${kn.join('').length} chars max (one clip per text); Spanish texts ${tg.length} x2 voices = ${tg.join('').length * 2} chars max`)

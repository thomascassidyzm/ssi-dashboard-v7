#!/usr/bin/env node
'use strict';
// Aran 2026-10-23, reconfirmed 2026-12-02: "Intros standing on their own should always be in the unmutated form,
// and then the learner gets to discover and practise the mutated form in context."
// Mirrors ops/intro-unmutated-panad-892: the NEW LEGO's own text (and its components) loses the slip mutation.
// LEGO rows only. Seeds, triggered phrases and every phrase row (incl. C-component phrases) are NOT touched here —
// phrase text was held for the #838 comma/caps changeset window. Category A of the #765 audit, re-judged row by row;
// South S1620L03 'ddiwetha’' kept (Aran 2026-12-02 15:16Z); S1524L04 'mhen' -> 'ymhen' held, see the note in CHANGE.
// Reads each course through Popty (/seeds?status=all), asserts the old text, posts ONE edit-batch per course with
// `expect` on the old text + components. Dry run unless --apply. edit-batch unlinks the LEGO's target audio slots,
// so the booth's Re-record card shows each as text_changed (job #113 path).
const fs = require('fs');
const path = require('path');
const BASE = process.env.POPTY_URL || 'http://localhost:3470';
const AGENT = 'deborah-watson-unmutated-intros-2';
const apply = process.argv.includes('--apply');
const only = (process.argv.find((a) => a.startsWith('--course=')) || '').split('=')[1];
const out = path.dirname(__filename);
const ids = ((process.argv.find((a) => a.startsWith('--ids=')) || '').split('=')[1] || '').split(',').filter(Boolean);
const tag = (process.argv.find((a) => a.startsWith('--tag=')) || '').split('=')[1];

// lego_id: [old mutated word as taught, unmutated word]
const CHANGE = {
  cym_nv2_for_eng: {
    S0119L01: ['ddigon', 'digon'], S1046L04: ['wneud', 'gwneud'], S1065L03: ['brofi', 'profi'],
    S1095L02: ['fynd', 'mynd'], S1142L01: ['garedig', 'caredig'], S1204L03: ['ddelio', 'delio'],
    S1273L03: ['ormod', 'gormod'], S1277L02: ['gyfarfod', 'cyfarfod'], S1369L01: ['rai', 'rhai'],
    S1390L03: ['fynedfa', 'mynedfa'], S1414L02: ['botel', 'potel'], S1444L02: ['fwy', 'mwy'],
    S1450L02: ['ddal', 'dal'], S1456L03: ['debygol', 'tebygol'], S1466L02: ['daflu', 'taflu'],
    S1476L01: ['ddiwedd', 'diwedd'], S1478L02: ['galon', 'calon'], S1481L01: ['obaith', 'gobaith'],
    S1487L02: ['bont', 'pont'], S1497L03: ['gael', 'cael'], S1497L05: ['gwsg', 'cwsg'],
    S1502L02: ['fynd', 'mynd'], S1506L04: ['flynyddoedd', 'blynyddoedd'], S1509L04: ['wely', 'gwely'],
    S1510L03: ['rywle', 'rhywle'], S1528L03: ['gadw', 'cadw'], S1546L02: ['fudr', 'budr'],
    S1569L02: ['fodlon', 'bodlon'],
  },
  cym_sv2_for_eng: {
    S1271L02: ['ddod', 'dod'], S1293L04: ['gwrdd', 'cwrdd'], S1510L03: ['rywle', 'rhywle'],
    S1528L03: ['gadw', 'cadw'], S1529L02: ['roi', 'rhoi'],
    // Aran 2026-12-02 15:16Z asked for S1524L04 'mhen' -> 'ymhen' with the phrases keeping spoken 'mhen'. HELD, back to
    // Aran: the dry run's tile refresh cannot tile 'mhen' to a LEGO whose text is 'ymhen' — its 9 own phrases come back
    // needs_a_person, and three S1524L06 phrases re-point their 'mhen' tile to S0318L04 ('mhen', seed 318, not in the
    // running order). Re-enable only once he picks a way through (phrases to 'ymhen', or keep the LEGO 'mhen').
    // S1524L04: ['mhen', 'ymhen'],
  },
};
// Only the FIRST word is swapped, and only when the text starts with it (the word stands at the head of the intro).
const swapHead = (t, [o, n]) => {
  if (!t.startsWith(o) || /\p{L}/u.test(t.charAt(o.length))) throw new Error(`'${t}' does not start with '${o}'`);
  return n + t.slice(o.length);
};

async function get(c) {
  let last;
  for (let i = 1; i <= 4; i++) {
    try {
      const r = await fetch(`${BASE}/api/production/${c}/seeds?status=all`, { headers: { 'x-agent-id': AGENT } });
      const j = await r.json();
      if (Array.isArray(j.seeds)) return j;
      last = `HTTP ${r.status} ${JSON.stringify(j).slice(0, 300)}`;
    } catch (e) { last = e.message; }
    console.error(`${c}: read ${i} failed: ${last}`);
    await new Promise((res) => setTimeout(res, 20000));
  }
  throw new Error(`${c}: full read failed 4 times: ${last}`);
}

(async () => {
  for (const c of Object.keys(CHANGE)) {
    if (only && c !== only) continue;
    const sfx = tag ? `.${tag}` : '';
    const want = CHANGE[c];
    const data = await get(c);
    const legos = data.seeds.flatMap((s) => s.legos);
    const ops = [];
    if (!Object.keys(want).some((id) => !ids.length || ids.includes(id))) continue;
    for (const [id, pair] of Object.entries(want)) {
      if (ids.length && !ids.includes(id)) continue;
      const l = legos.find((x) => x.lego_id === id);
      if (!l) throw new Error(`${c} ${id} not found`);
      if (!l.is_new) throw new Error(`${c} ${id} is not a new LEGO`);
      const comps = Array.isArray(l.components)
        ? l.components.map((k, i) => (i === 0 ? { ...k, target: swapHead(k.target, pair) } : k)) : l.components;
      ops.push({ op: 'lego.update', lego_id: id, set: { target_text: swapHead(l.target_text, pair), components: comps },
        expect: { target_text: l.target_text, components: l.components } });
    }
    fs.writeFileSync(`${out}/${c}${sfx}.ops.json`, JSON.stringify({ ops }, null, 1));
    const r = await (await fetch(`${BASE}/api/production/${c}/edit-batch`, { method: 'POST',
      headers: { 'content-type': 'application/json', 'x-agent-id': AGENT }, body: JSON.stringify({ ops, apply, previewTiles: process.argv.includes('--preview-tiles') }) })).json();
    fs.writeFileSync(`${out}/${c}${sfx}.${apply ? 'applied' : 'dryrun'}.json`, JSON.stringify(r, null, 1));
    console.log(c, JSON.stringify({ ok: r.ok, dryRun: r.dryRun, applied: r.applied, error: r.error, event_id: r.event_id, undo_file: r.undo_file }));
    for (const x of r.results || []) {
      const a = x.after || {}, b = x.before || {};
      console.log(' ', b.lego_id, JSON.stringify(b.target_text), '->', JSON.stringify(a.target_text),
        ['target1_audio_id', 'target2_audio_id', 'presentation_audio_id'].map((k) => `${k.split('_')[0]}:${b[k] ? 'take' : '-'}=>${a[k] ? (a[k] === b[k] ? 'same' : 'NEW') : '-'}`).join(' '));
    }
  }
})().catch((e) => { console.error(e.message); process.exit(1); });

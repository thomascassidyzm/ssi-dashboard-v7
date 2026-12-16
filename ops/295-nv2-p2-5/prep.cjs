#!/usr/bin/env node
// cs #295 (Aran 16 Dec 12:26Z: "Add all the lines you didn't mark on North pages 2, 3, 4 and 5 to the course as accepted? Y"):
// prepare North v2 pages 2–5 (#237 drafts, ops/cs237/drafts/nv2 at 42472a455, copied to ./cs237) for
// sv2-fullbuild-apply --course cym_nv2_for_eng. Same flow as ops/260-nv2-page1/prep.cjs, plus own wording.
// Read-only: live seeds export (Popty GET /api/production/cym_nv2_for_eng/seeds). Writes:
//   drafts/<LEGO>.json   — #237 records, yn -> ’n rule applied to NEW drafted lines (not to Aran's own wording)
//   marks.<Belt>.json    — accept every page 2–5 item except Aran's rejects, exact live duplicates, dal, bare rhywben;
//                          own wording -> {choice:'own', text:'Welsh / English'} with Aran's Welsh (curly apostrophe only)
//   prep.json            — everything skipped and why
// usage: node prep.cjs <nv2-seeds.json>
const fs = require('fs'), path = require('path');
const { exact, near, tokens } = require('../260-nv2-page1/norm.cjs');
const here = __dirname, dir = path.join(here, 'cs237/drafts/nv2');
const d = JSON.parse(fs.readFileSync(process.argv[2], 'utf8'));
const VOW = /[aeiouwyâêîôûŵŷáéíóúẃýàèìòùẁỳäëïöüẅÿ]$/i;
const KEEP_NEXT = new Set(['gymraeg', 'ôl', 'ystod', 'lle', 'hytrach', 'rhywle', 'fan', 'anffodus', 'y', 'yr', "'r", 'ei', 'eu', 'ein', 'fy', 'dy']);
function ynRule(t, legoTarget) { // same as #260: never inside the LEGO itself
  const w = t.split(' '), lego = legoTarget.split(' '), legoAt = (i) => lego.every((x, k) => w[i + k] === x), out = [];
  for (let i = 0; i < w.length; i++) {
    const prev = out[out.length - 1], next = (w[i + 1] || '').toLowerCase().replace(/[’‘]/g, "'").replace(/[.,!?]+$/, '');
    if (w[i] === 'yn' && prev && VOW.test(prev) && next && !KEEP_NEXT.has(next) && !(lego[0] === 'yn' && legoAt(i))) { out[out.length - 1] = prev + '’n'; continue; }
    out.push(w[i]);
  }
  return out.join(' ');
}
// English for Aran's own Welsh: derived per line and checked by hand (cs #295). Each matches the drafted English
// because his Welsh changes only contraction/mutation, not meaning (e.g. "ches i ddim" = "ges i ddim" = "I didn’t get").
const OWN_EN = {
  S0274L06U1: 'I love you', S0274L06U2: 'they love the holidays', S0274L06U3: 'we love speaking Welsh',
  S0274L06U4: 'she loves her sister', S0274L06U5: 'do you love him?', S0277L04U3: 'the start of the show',
  S0279L06U5: 'I didn’t get any sleep last night', S0292L04U3: 'run up and down', S0292L04U4: 'the children are running up and down',
  S0293L03U2: 'that’s the first day', S0293L03U3: 'the first day of the holidays', S0293L03U5: 'the first day of the show',
  S0296L03U1: 'they’re having a new baby', S0299L04U2: 'I feel stupid', S0300L01U4: 'will you call me?',
  S0301L07U1: 'I remember that funny story', S0302L02U1: 'I want somewhere to keep the keys', S0302L02U2: 'somewhere safe to keep the car',
  S0302L02U3: 'I need somewhere to keep the car', S0302L03U1: 'I don’t want those things', S0302L03U2: 'where are those things?',
  S0302L03U3: 'I remember those things', S0302L03U4: 'those things aren’t true', S0303L02U3: 'you’ve got big hands', S0304L06U4: 'I feel lucky',
};
const pageOf = new Map(), rejected = new Set(), own = new Map();
for (const k of [2, 3, 4, 5]) {
  for (const it of require(`./pages/page-${k}.json`).items) pageOf.set(it.id, k);
  const m = require(`./marks/page${k}.json`);
  for (const id of m.rejected || []) rejected.add(id);
  for (const [id, cy] of Object.entries(m.own_wording_welsh || {})) own.set(id, cy.replace(/'/g, '’'));
}
for (const id of own.keys()) if (!OWN_EN[id]) throw new Error(`no English for own wording ${id}`);
const ex = new Map();
const add = (kind, id, t) => { if (!t) return; const k = exact(t); if (!ex.has(k)) ex.set(k, []); ex.get(k).push(`${kind} ${id}: ${t}`); };
const nr = new Map(); const addN = (kind, id, t) => { if (!t) return; const k = near(t); if (!nr.has(k)) nr.set(k, []); nr.get(k).push(`${kind} ${id}: ${t}`); };
for (const s of d.seeds) { const sn = `S${String(s.seed_number).padStart(4, '0')}`; add('seed', sn, s.target_text); addN('seed', sn, s.target_text);
  for (const l of s.legos || []) { add('lego', l.lego_id, l.target_text); addN('lego', l.lego_id, l.target_text);
    for (const c of l.components || []) { add('component', `${l.lego_id}/c`, c.target); addN('component', `${l.lego_id}/c`, c.target); }
    for (const p of l.basket_phrases || []) { add(p.phrase_role, p.id.split(':')[1], p.target_text); addN(p.phrase_role, p.id.split(':')[1], p.target_text); } } }
fs.mkdirSync(path.join(here, 'drafts'), { recursive: true });
const { contains } = require('../../tools/course-optimization/sv2-fullbuild-apply.cjs');
const out = { ynKeptForLego: [], englishDupInLego: [], dalMoves: [], ynChanged: [], dups: [], nearOnly: [], dal: [], rhywben: [], ownLacksLego: [], rejectedByAran: [...rejected] }, marks = {}, seenDraft = new Map();
for (const f of fs.readdirSync(dir).filter((x) => x.endsWith('.json')).sort()) {
  const r = JSON.parse(fs.readFileSync(path.join(dir, f))); let nb = 0, nu = 0, touched = false;
  for (const m of r.moves || []) if (!m.id && /:/.test(m.from)) { m.id = m.from; m.from = m.from.split(':')[1].replace(/[BU]\d+$/, ''); }
  (r.moves || []).forEach((m, i) => { const id = `${r.lego_id}M${i + 1}`; if (!pageOf.has(id)) return; touched = true;
    const dalM = tokens(m.target).some((x) => x === 'dal' || x === 'ddal'); if (dalM && !rejected.has(id)) out.dalMoves.push(`${id}: ${m.target} (from ${m.id || m.from})`);
    (marks[r.belt] ||= []).push(rejected.has(id) ? { id, choice: 'reject' } : dalM ? { id, choice: 'reject', why: 'dal' } : { id, choice: 'accept' }); });
  const enSeen = new Map();
  for (const dr of r.drafts || []) { const id = `${r.lego_id}${dr.role === 'build' ? 'B' + ++nb : 'U' + ++nu}`; if (!pageOf.has(id)) continue; touched = true;
    if (rejected.has(id)) { (marks[r.belt] ||= []).push({ id, choice: 'reject' }); continue; }
    let text = dr.target, mk;
    if (own.has(id)) { text = own.get(id); mk = { id, choice: 'own', text: `${text} / ${OWN_EN[id]}` };
      const w = tokens(text), lw = tokens(r.target); if (!lw.every((x) => w.includes(x))) out.ownLacksLego.push(`${id}: "${text}" lacks ${r.lego_id} "${r.target}"`); }
    else { dr.target = dr.target.replace(/'/g, '’'); if (/'/.test(r.target)) dr.target = dr.target.split(r.target.replace(/'/g, '’')).join(r.target); // the LEGO keeps its live spelling so it still tiles dr.known = dr.known.replace(/'/g, '’'); // rule 8: the course's curly apostrophe
      let t2 = ynRule(dr.target, r.target);
      // a contraction onto the LEGO's own last word would break the LEGO (e.g. "tyfu i fyny’n"): keep "yn" there
      if (t2 !== dr.target && !contains(t2, r.target)) { out.ynKeptForLego.push(`${id}: ${dr.target}`); t2 = dr.target; } if (t2 !== dr.target) { out.ynChanged.push({ id, before: dr.target, after: t2 }); dr.yn_rule_from = dr.target; dr.target = t2; } text = dr.target; mk = { id, choice: 'accept' }; }
    if (!own.has(id) && tokens(text).some((x) => x === 'dal' || x === 'ddal')) { out.dal.push(`${id}: ${text}`); mk = { id, choice: 'reject', why: 'dal' }; }
    if (r.lego_id === 'S0212L02' && exact(text) === 'rhywben') { out.rhywben.push(`${id}: ${text}`); mk = { id, choice: 'reject', why: 'rhywben' }; }
    if (mk.choice !== 'reject') { const e = ex.get(exact(text)); if (e) { out.dups.push({ id, page: pageOf.get(id), lego: r.lego_id, role: dr.role, target: text, matches: e }); mk = { id, choice: 'reject', why: 'duplicate' }; }
      else { const n = nr.get(near(text)); if (n) out.nearOnly.push({ id, target: text, matches: n }); } }
    if (mk.choice !== 'reject') { const k = exact(text); if (seenDraft.has(k)) { out.dups.push({ id, page: pageOf.get(id), lego: r.lego_id, role: dr.role, target: text, matches: [`draft ${seenDraft.get(k)}`] }); mk = { id, choice: 'reject', why: 'duplicate' }; } else seenDraft.set(k, id); }
    if (mk.choice !== 'reject') { const ek = (own.has(id) ? OWN_EN[id] : dr.known).toLowerCase().replace(/[’‘]/g, "'").replace(/[.,!?]+/g, '').trim();
      if (enSeen.has(ek)) { out.englishDupInLego.push(`${id}: "${dr.known}" same English as ${enSeen.get(ek)} (one known -> one target)`); mk = { id, choice: 'reject', why: 'duplicate' }; } else enSeen.set(ek, id); }
    (marks[r.belt] ||= []).push(mk); }
  if (touched) fs.writeFileSync(path.join(here, 'drafts', f), JSON.stringify(r, null, 1));
}
for (const [b, m] of Object.entries(marks)) fs.writeFileSync(path.join(here, `marks.${b}.json`), JSON.stringify(m, null, 1));
fs.writeFileSync(path.join(here, 'prep.json'), JSON.stringify(out, null, 1));
const all = Object.values(marks).flat(), per = {};
for (const m of all) { const p = pageOf.get(m.id); per[p] ||= {}; const k = m.choice === 'reject' ? (m.why || 'rejected') : m.choice; per[p][k] = (per[p][k] || 0) + 1; }
console.log(`items ${all.length} (pages ${pageOf.size}); yn->’n ${out.ynChanged.length}; dups ${out.dups.length}; near-only ${out.nearOnly.length}; dal ${out.dal.length}; rhywben ${out.rhywben.length}; own lacking LEGO ${out.ownLacksLego.length}`);
console.log(JSON.stringify(per)); for (const [b, m] of Object.entries(marks)) console.log(b, m.length);

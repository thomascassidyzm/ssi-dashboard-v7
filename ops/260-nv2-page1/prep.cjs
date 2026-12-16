#!/usr/bin/env node
// cs #260 (Aran 16 Dec): prepare North v2 page 1 (390 items, cs #237) for sv2-fullbuild-apply --course cym_nv2_for_eng.
// Read-only: live seeds export (Popty GET /api/production/cym_nv2_for_eng/seeds) + #237 drafts. Writes:
//   drafts/<LEGO>.json  — #237 records with Aran's yn -> 'n rule applied to NEW drafts (moves are recorded, untouched)
//   marks.<Belt>.json   — accept for every page-1 item except Aran's 5 rejects and live duplicates (reject)
//   prep.json           — yn changes, duplicates now, dal hits
// usage: node prep.cjs <nv2-seeds.json> <cs237 drafts dir>
const fs = require('fs'), path = require('path');
const { exact, near, tokens } = require('./norm.cjs');
const [seedsP, dir] = process.argv.slice(2);
const here = __dirname, page = require('./review-page-1.items.json'), src = require('./page1.marks.source.json');
const rejected = new Set(src.rejected);
const VOW = /[aeiouwyâêîôûŵŷáéíóúẃýàèìòùẁỳäëïöüẅÿ]$/i;
const KEEP_NEXT = new Set(['gymraeg', 'ôl', 'ystod', 'lle', 'hytrach', 'rhywle', 'fan', 'anffodus', 'y', 'yr', "'r", 'ei', 'eu', 'ein', 'fy', 'dy']);
/** Aran 28 Oct: "yn" after a vowel-final word -> "’n" on that word, except the fixed phrases; never inside the LEGO itself. */
function ynRule(t, legoTarget) {
  const w = t.split(' '), lego = legoTarget.split(' ');
  const legoAt = (i) => lego.every((x, k) => w[i + k] === x);
  const out = [];
  for (let i = 0; i < w.length; i++) {
    const prev = out[out.length - 1], next = (w[i + 1] || '').toLowerCase().replace(/[’‘]/g, "'").replace(/[.,!?]+$/, '');
    if (w[i] === 'yn' && prev && VOW.test(prev) && next && !KEEP_NEXT.has(next) && !(lego[0] === 'yn' && legoAt(i))) { out[out.length - 1] = prev + '’n'; continue; }
    out.push(w[i]);
  }
  return out.join(' ');
}
const d = JSON.parse(fs.readFileSync(seedsP, 'utf8'));
const ex = new Map(), nr = new Map();
const add = (kind, id, t) => { if (!t) return; const r = `${kind} ${id}: ${t}`; for (const [m, k] of [[ex, exact(t)], [nr, near(t)]]) { if (!m.has(k)) m.set(k, []); m.get(k).push(r); } };
for (const s of d.seeds) { add('seed', `S${String(s.seed_number).padStart(4, '0')}`, s.target_text);
  for (const l of s.legos || []) { add('lego', l.lego_id, l.target_text); for (const c of l.components || []) add('component', `${l.lego_id}/c`, c.target);
    for (const p of l.basket_phrases || []) add(p.phrase_role, p.id.split(':')[1], p.target_text); } }
const pageIds = new Set(page.items.map((i) => i.id));
fs.mkdirSync(path.join(here, 'drafts'), { recursive: true });
const ynChanged = [], ynKeptMoves = [], dups = [], dal = [], marks = {}, seenDraft = new Map();
for (const f of fs.readdirSync(dir).filter((x) => x.endsWith('.json')).sort()) {
  const r = JSON.parse(fs.readFileSync(path.join(dir, f))); let nb = 0, nu = 0;
  const onPage = (id) => pageIds.has(id);
  // #237's duplicate-turned-move records carry {from: '<course>:<phrase id>'}; the apply tool reads {id, from: <LEGO>}.
  for (const m of r.moves || []) if (!m.id && /:/.test(m.from)) { m.id = m.from; m.from = m.from.split(':')[1].replace(/[BU]\d+$/, ''); }
  (r.moves || []).forEach((m, i) => { const id = `${r.lego_id}M${i + 1}`; if (!onPage(id)) return;
    if (ynRule(m.target, r.target) !== m.target) ynKeptMoves.push(`${id} (recorded move, not reworded): ${m.target}`);
    (marks[r.belt] ||= []).push({ id, choice: rejected.has(id) ? 'reject' : 'accept' }); });
  for (const dr of r.drafts || []) { const id = `${r.lego_id}${dr.role === 'build' ? 'B' + ++nb : 'U' + ++nu}`; if (!onPage(id)) continue;
    const t2 = ynRule(dr.target, r.target);
    if (t2 !== dr.target) { ynChanged.push({ id, before: dr.target, after: t2 }); dr.yn_rule_from = dr.target; dr.target = t2; }
    let choice = rejected.has(id) ? 'reject' : 'accept', why = null;
    if (tokens(dr.target).some((x) => x === 'dal' || x === 'ddal')) { dal.push(`${id}: ${dr.target}`); choice = 'reject'; why = 'dal'; }
    const e = ex.get(exact(dr.target)) || [], n = (nr.get(near(dr.target)) || []).filter((x) => !e.includes(x));
    if (choice === 'accept' && (e.length || n.length)) { dups.push({ id, target: dr.target, matches: e.length ? e : n, kind: e.length ? 'exact' : 'near' }); choice = 'reject'; why = 'duplicate'; }
    const k = near(dr.target);
    if (choice === 'accept') { if (seenDraft.has(k)) { dups.push({ id, target: dr.target, matches: [`draft ${seenDraft.get(k)}`], kind: 'internal' }); choice = 'reject'; why = 'duplicate'; } else seenDraft.set(k, id); }
    (marks[r.belt] ||= []).push({ id, choice, ...(why ? { why } : {}) }); }
  fs.writeFileSync(path.join(here, 'drafts', f), JSON.stringify(r, null, 1));
}
for (const [b, m] of Object.entries(marks)) fs.writeFileSync(path.join(here, `marks.${b}.json`), JSON.stringify(m, null, 1));
fs.writeFileSync(path.join(here, 'prep.json'), JSON.stringify({ export_rows: d.seeds.length, ynChanged, ynKeptMoves, dups, dal }, null, 1));
const all = Object.values(marks).flat();
console.log(`items ${all.length} (page ${pageIds.size}); accept ${all.filter((m) => m.choice === 'accept').length}; rejected-by-Aran ${rejected.size}; duplicates now ${dups.length}; dal ${dal.length}; yn->'n ${ynChanged.length}; moves with yn kept ${ynKeptMoves.length}`);
for (const [b, m] of Object.entries(marks)) console.log(b, m.length);

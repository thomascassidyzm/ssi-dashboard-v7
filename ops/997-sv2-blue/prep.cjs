#!/usr/bin/env node
// cs #997 (Aran 17 Dec): prepare Deborah's South Blue marks (review d/b3d3a78d) for sv2-fullbuild-apply.
// Read-only: live seeds export (Popty GET /api/production/cym_sv2_for_eng/seeds) + cs #197 drafts (Blue unchanged on cs/205).
// Same rules as nv2 #260 prep.cjs, South flavour: yn -> 'n after a vowel on NEW accepted drafts (Deborah 15 Dec; moves are
// recorded and untouched; her own wording applied exactly); any draft whose Welsh already exists in the course (exact or
// near key, or an earlier draft in this batch) is skipped. No dal rule (that is North's).
// usage: node prep.cjs <sv2-seeds.json> <drafts dir> <out dir>
const fs = require('fs'), path = require('path');
const { exact, near } = require('./norm.cjs');
const [seedsP, dir, out] = process.argv.slice(2);
const src = require('./blue.marks.source.json');
const accepted = new Set(src.accepted), own = src.own_wording;
const VOW = /[aeiouwyâêîôûŵŷáéíóúẃýàèìòùẁỳäëïöüẅÿ]$/i;
const KEEP_NEXT = new Set(['gymraeg', 'ôl', 'ystod', 'lle', 'hytrach', 'rhywle', 'fan', 'anffodus', 'y', 'yr', "'r", 'ei', 'eu', 'ein', 'fy', 'dy']);
function ynRule(t, legoTarget) {
  const w = t.split(' '), lego = legoTarget.split(' ');
  const legoAt = (i) => lego.every((x, k) => w[i + k] === x);
  const o = [];
  for (let i = 0; i < w.length; i++) {
    const prev = o[o.length - 1], next = (w[i + 1] || '').toLowerCase().replace(/[’‘]/g, "'").replace(/[.,!?]+$/, '');
    if (w[i] === 'yn' && prev && VOW.test(prev) && next && !KEEP_NEXT.has(next) && !(lego[0] === 'yn' && legoAt(i))) { o[o.length - 1] = prev + '’n'; continue; }
    o.push(w[i]);
  }
  return o.join(' ');
}
const d = JSON.parse(fs.readFileSync(seedsP, 'utf8'));
const ex = new Map(), nr = new Map();
const add = (kind, id, t) => { if (!t) return; const r = `${kind} ${id}: ${t}`; for (const [m, k] of [[ex, exact(t)], [nr, near(t)]]) { if (!m.has(k)) m.set(k, []); m.get(k).push(r); } };
for (const s of d.seeds) { add('seed', `S${String(s.seed_number).padStart(4, '0')}`, s.target_text);
  for (const l of s.legos || []) { add('lego', l.lego_id, l.target_text); for (const c of l.components || []) add('component', `${l.lego_id}/c`, c.target);
    for (const p of l.basket_phrases || []) add(p.phrase_role, p.id.split(':')[1], p.target_text); } }
fs.mkdirSync(path.join(out, 'drafts'), { recursive: true });
const ynChanged = [], ynKeptMoves = [], dups = [], marks = [], seenDraft = new Map();
for (const f of fs.readdirSync(dir).filter((x) => x.endsWith('.json')).sort()) {
  const r = JSON.parse(fs.readFileSync(path.join(dir, f))); if (r.belt !== 'Blue') continue; let nb = 0, nu = 0;
  (r.moves || []).forEach((m, i) => { const id = `${r.lego_id}M${i + 1}`;
    if (ynRule(m.target, r.target) !== m.target) ynKeptMoves.push(`${id} (recorded move, not reworded): ${m.target}`);
    marks.push({ id, choice: accepted.has(id) ? 'accept' : 'unmarked' }); });
  for (const dr of r.drafts || []) { const id = `${r.lego_id}${dr.role === 'build' ? 'B' + ++nb : 'U' + ++nu}`;
    let choice, text;
    if (own[id]) { choice = 'own'; text = `${own[id]} / ${dr.known}`; dr.reviewer_target = own[id]; }
    else if (accepted.has(id)) { choice = 'accept'; const t2 = ynRule(dr.target, r.target); if (t2 !== dr.target) { ynChanged.push({ id, before: dr.target, after: t2 }); dr.yn_rule_from = dr.target; dr.target = t2; } }
    else choice = 'unmarked';
    const tgt = own[id] || dr.target; let why = null;
    const e = ex.get(exact(tgt)) || [], n = (nr.get(near(tgt)) || []).filter((x) => !e.includes(x));
    if (choice !== 'unmarked' && (e.length || n.length)) { dups.push({ id, target: tgt, matches: e.length ? e : n, kind: e.length ? 'exact' : 'near' }); why = 'duplicate'; }
    const k = near(tgt);
    if (choice !== 'unmarked' && !why) { if (seenDraft.has(k)) { dups.push({ id, target: tgt, matches: [`draft ${seenDraft.get(k)}`], kind: 'internal' }); why = 'duplicate'; } else seenDraft.set(k, id); }
    marks.push(why ? { id, choice: 'reject', why } : { id, choice, ...(text ? { text } : {}) }); }
  fs.writeFileSync(path.join(out, 'drafts', f), JSON.stringify(r, null, 1));
}
fs.writeFileSync(path.join(out, 'marks.json'), JSON.stringify(marks, null, 1));
fs.writeFileSync(path.join(out, 'prep.json'), JSON.stringify({ export_rows: d.seeds.length, ynChanged, ynKeptMoves, dups }, null, 1));
const c = (x) => marks.filter((m) => m.choice === x).length;
console.log(`items ${marks.length}; accept ${c('accept')}; own ${c('own')}; skipped-dup ${dups.length} (exact ${dups.filter((x) => x.kind === 'exact').length}, near ${dups.filter((x) => x.kind === 'near').length}, internal ${dups.filter((x) => x.kind === 'internal').length}); unmarked ${c('unmarked')}; yn->'n ${ynChanged.length}; moves with yn kept ${ynKeptMoves.length}`);

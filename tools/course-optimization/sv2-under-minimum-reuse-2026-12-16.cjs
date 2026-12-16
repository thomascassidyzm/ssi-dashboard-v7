#!/usr/bin/env node
// READ-ONLY (cs #179, Aran 2026-12-16): where sv2's under-minimum LEGOs sit, how many reuse
// of already-recorded later phrases could fix, and the booth cost of the rest. No writes.
// Input: curl -s http://localhost:3470/api/production/cym_sv2_for_eng/seeds > seeds.json
// Usage: node this.cjs seeds.json out.json
// Rule (#933): a NEW LEGO needs >=3 build + >=5 use phrases.
// Reuse candidate for LEGO X: phrase P under another new LEGO Y with seed(Y) >= seed(X);
//  P.target contains X.target as whole words (checkWordContainment); P recorded (known, t1, t2
//  clip ids all set); every LEGO in P.decomposition taught at or before X (seed, lego_index);
//  every P target word in the vocab of LEGOs taught at or before X (phrase-gate vocab rule);
//  P's known side not already in X's basket; moving it keeps Y's role count at minimum.
const fs = require('fs');
const { normalizeForContainment: N, checkWordContainment } = require('../../services/course-builder/lib/text-normalization.cjs');
const MIN = { build: 3, use: 5 };
const BELTS = [['White',1,7],['Yellow',8,19],['Orange',20,39],['Green',40,79],['Blue',80,149],['Purple',150,279],['Brown',280,399],['Black',400,1e9]];
const d = JSON.parse(fs.readFileSync(process.argv[2], 'utf8'));
const legos = [];
for (const s of d.seeds) for (const l of s.legos || []) legos.push({ ...l, seed_number: l.seed_number ?? s.seed_number });
const key = (l) => l.seed_number * 1000 + (l.lego_index || 0);
const byId = new Map(legos.map((l) => [l.lego_id, l]));
const newL = legos.filter((l) => l.is_new).sort((a, b) => key(a) - key(b));
const cnt = (l, r) => l.basket_phrases.filter((p) => p.phrase_role === r).length;
const rec = (p) => !!(p.known_audio_id && p.target1_audio_id && p.target2_audio_id);
// vocab at each position: words of all LEGO targets (new or not) with key <= k
const words = (t) => N(t).split(/\s+/).filter(Boolean);
const sorted = [...legos].sort((a, b) => key(a) - key(b));
const firstKey = new Map(); for (const l of sorted) for (const w of words(l.target_text)) if (!firstKey.has(w)) firstKey.set(w, key(l));
const knownClip = new Set(); for (const l of legos) { if (l.known_audio_id) knownClip.add(N(l.known_text)); for (const p of l.basket_phrases) if (p.known_audio_id) knownClip.add(N(p.known_text)); }
for (const s of d.seeds) if (s.known_audio_id) knownClip.add(N(s.known_text));
const short = newL.filter((l) => cnt(l, 'build') < MIN.build || cnt(l, 'use') < MIN.use);
const pool = [];
for (const y of newL) for (const p of y.basket_phrases) if (p.phrase_role !== 'component' && rec(p)) pool.push({ p, y });
const taken = new Set(), drawn = new Map(); // donor lego -> role -> n removed
const out = [];
for (const x of short) {
  const kx = key(x);
  const needB = Math.max(0, MIN.build - cnt(x, 'build')), needU = Math.max(0, MIN.use - cnt(x, 'use'));
  const ownKnown = new Set(x.basket_phrases.map((p) => N(p.known_text)));
  const cands = [];
  for (const { p, y } of pool) {
    if (y.lego_id === x.lego_id || key(y) < kx || y.seed_number < x.seed_number) continue;
    if (!checkWordContainment(x.target_text, p.target_text)) continue;
    if (ownKnown.has(N(p.known_text))) continue;
    const dec = (p.decomposition || []).map((s) => byId.get(s.legoId)).filter(Boolean);
    if (dec.some((l) => key(l) > kx)) continue;
    if (words(p.target_text).some((w) => !firstKey.has(w) || firstKey.get(w) > kx)) continue;
    cands.push({ p, y });
  }
  const chosen = [];
  for (const c of cands) {
    if (chosen.length >= needU) break;
    const id = c.p.id; if (taken.has(id)) continue;
    const r = c.p.phrase_role, dr = drawn.get(c.y.lego_id) || { build: 0, use: 0 };
    if (cnt(c.y, r) - dr[r] - 1 < MIN[r]) continue;
    dr[r]++; drawn.set(c.y.lego_id, dr); taken.add(id); ownKnown.add(N(c.p.known_text)); chosen.push(c);
  }
  out.push({ lego_id: x.lego_id, seed: x.seed_number, target: x.target_text, known: x.known_text,
    build: cnt(x, 'build'), use: cnt(x, 'use'), needB, needU, shortfall: needB + needU,
    candidates: cands.length, reused: chosen.map((c) => ({ id: c.p.id, from: c.y.lego_id, target: c.p.target_text, known: c.p.known_text })),
    remain: needB + needU - chosen.length });
}
const band = (n) => BELTS.find(([, a, b]) => n >= a && n <= b)[0];
const agg = (rows) => ({ legos: rows.length, missing: rows.reduce((a, r) => a + r.shortfall, 0),
  fixedByReuse: rows.filter((r) => r.remain === 0).length, reused: rows.reduce((a, r) => a + r.reused.length, 0),
  stillNeeded: rows.reduce((a, r) => a + r.remain, 0) });
const res = { totals: { newLegos: newL.length, short: short.length, shortUseOnly: short.filter((l) => cnt(l, 'build') >= 3).length, ...agg(out) },
  belts: Object.fromEntries(BELTS.map(([b]) => [b, agg(out.filter((r) => band(r.seed) === b))])),
  firstN: Object.fromEntries([100, 200, 300].map((n) => [n, agg(out.filter((r) => r.seed <= n))])),
  knownClipTexts: knownClip.size, rows: out };
fs.writeFileSync(process.argv[3], JSON.stringify(res, null, 1));
console.log(JSON.stringify({ totals: res.totals, belts: res.belts, firstN: res.firstN }, null, 1));

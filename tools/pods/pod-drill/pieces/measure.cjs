#!/usr/bin/env node
// How big is every Pod 1 piece, both sides (cs #963)? Read-only: pod text from Popty's pod-scripts route, pieces from the app's data.
//   node tools/pods/pod-drill/pieces/measure.cjs --app <ssi-learning-app checkout> --out <file.json> [--pods <dir of saved pod-scripts answers>] course [course ...]
// A turn with no pieces plays whole, so its whole text is one piece. Prints one row per course, most over-size turns first.
const fs = require('fs'), path = require('path');
const { APP_DATA_REL } = require('./paths.cjs');
const { MAX_SYLLABLES, APPROXIMATE, sizeOf, langsOf } = require('./size.cjs');
const arg = (n) => { const i = process.argv.indexOf(n); return i < 0 ? null : process.argv[i + 1]; };
const app = arg('--app'), out = arg('--out'), pods = arg('--pods');
const named = process.argv.slice(2).filter((a, i, all) => !a.startsWith('--') && !['--app', '--out', '--pods'].includes(all[i - 1]));
const API = 'http://localhost:3470/api';
(async () => {
  if (!app) throw new Error('--app <ssi-learning-app checkout> is needed');
  const courses = named, rows = [], all = {};
  if (!courses.length) throw new Error('name the courses');
  const one = async (course) => {
    const d = pods ? JSON.parse(fs.readFileSync(path.join(pods, `${course}.json`), 'utf8')) : await (await fetch(`${API}/pod-scripts/${course}`, { signal: AbortSignal.timeout(60000) })).json();
    if (d.slug !== 'pod-1') return;
    const f = path.join(app, APP_DATA_REL, `${course}.json`);
    const cut = fs.existsSync(f) ? JSON.parse(fs.readFileSync(f, 'utf8')).turns : {};
    const r = { course, turns: 0, whole: 0, overTurns: 0, pieces: 0, over: 0, over12: 0, max: 0, approx: langsOf(course).some((l) => APPROXIMATE.has(l)) };
    all[course] = [];
    for (const l of d.scenes.flatMap((s) => s.lines)) {
      const ps = cut[l.id] || [[l.target_text, l.known_text]];
      const sizes = ps.map((p) => sizeOf(course, p)), big = sizes.map((s) => Math.max(...s));
      r.turns++; if (!cut[l.id]) r.whole++;
      r.pieces += ps.length; r.over += big.filter((b) => b > MAX_SYLLABLES).length; r.over12 += big.filter((b) => b > 2 * MAX_SYLLABLES).length;
      if (big.some((b) => b > MAX_SYLLABLES)) r.overTurns++;
      r.max = Math.max(r.max, ...big);
      all[course].push({ turn: l.id.split(':').pop(), scene: l.scene_number, whole: !cut[l.id], pieces: ps.map((p, i) => ({ target: p[0], known: p[1], syllables: sizes[i] })) });
    }
    rows.push(r);
  };
  const queue = [...courses];
  await Promise.all(Array.from({ length: 6 }, async () => { while (queue.length) await one(queue.shift()); }));
  rows.sort((a, b) => b.overTurns / b.turns - a.overTurns / a.turns || b.over12 - a.over12);
  if (out) fs.writeFileSync(out, JSON.stringify({ max: MAX_SYLLABLES, rows, turns: all }));
  console.log('course\tturns\twhole\tturns over\t%\tpieces\tpieces over\tover twice\tbiggest\tapprox');
  for (const r of rows) console.log([r.course, r.turns, r.whole, r.overTurns, Math.round(100 * r.overTurns / r.turns), r.pieces, r.over, r.over12, r.max, r.approx ? '~' : ''].join('\t'));
  const t = (k) => rows.reduce((n, r) => n + r[k], 0);
  console.log(['ALL', t('turns'), t('whole'), t('overTurns'), Math.round(100 * t('overTurns') / t('turns')), t('pieces'), t('over'), t('over12')].join('\t'));
})().catch((e) => { console.error(String(e)); process.exit(1); });

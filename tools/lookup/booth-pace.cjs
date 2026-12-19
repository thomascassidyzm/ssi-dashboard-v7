#!/usr/bin/env node
'use strict';
// READ-ONLY (cs #114): a recordist's booth pace — words and lines recorded per hour of session time.
//   set -a; . ~/ssi-restore/qa-copy.env; set +a
//   node tools/lookup/booth-pace.cjs --voice 'human_aran%' [--gaps 5,10,20] [--recent-days 60]
// Takes = course_audio rows for the voice(s), stamped recorded_at (fallback created_at). A line
// (course+voice+text) counts once for words/lines; every extra take of the same line is a retake.
// Session = takes with gaps <= gap minutes; session time = first..last take + 1 min. Time includes
// retakes; words do not.
const { Client } = require('pg');
const argv = process.argv.slice(2);
const arg = (k, d) => { const i = argv.indexOf(k); return i < 0 ? d : argv[i + 1]; };
const wc = (t) => String(t || '').trim().split(/\s+/).filter(Boolean).length;
const med = (a) => { if (!a.length) return null; const s = [...a].sort((x, y) => x - y); const m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };

function analyse(takes, gapMin) {
  takes.sort((a, b) => a.t - b.t);
  const seen = new Set(); const sessions = [];
  let cur = null;
  for (const k of takes) {
    const key = `${k.course}|${k.voice}|${k.text}`;
    const first = !seen.has(key); seen.add(key);
    if (!cur || k.t - cur.last > gapMin * 60000) { cur = { first: k.t, last: k.t, words: 0, lines: 0, takes: 0, retakes: 0 }; sessions.push(cur); }
    cur.last = k.t; cur.takes++;
    if (first) { cur.lines++; cur.words += wc(k.text); } else cur.retakes++;
  }
  for (const s of sessions) { s.hours = (s.last - s.first + 60000) / 3600000; s.wph = s.words / s.hours; s.lph = s.lines / s.hours; }
  const sum = (f) => sessions.reduce((a, s) => a + s[f], 0);
  const hours = sum('hours'); const words = sum('words'); const lines = sum('lines');
  return { sessions, hours, words, lines, takes: sum('takes'), retakes: sum('retakes'),
    wph: words / hours, lph: lines / hours, medianWph: med(sessions.map((s) => s.wph)) };
}

async function main() {
  const c = new Client({ connectionString: process.env.DATABASE_URL });
  await c.connect();
  await c.query('SET SESSION CHARACTERISTICS AS TRANSACTION READ ONLY');
  const { rows } = await c.query(
    `SELECT course_code, voice_id, language, role, text, COALESCE(recorded_at, created_at) AS t
       FROM course_audio WHERE voice_id LIKE $1 AND text IS NOT NULL`, [arg('--voice', 'human_aran%')]);
  await c.end();
  const takes = rows.map((r) => ({ course: r.course_code, voice: r.voice_id, text: r.text, t: new Date(r.t).getTime() }));
  const out = { takes: takes.length, voices: [...new Set(takes.map((t) => t.voice))] };
  const fmt = (a) => ({ words: a.words, lines: a.lines, takes: a.takes, retakes: a.retakes, hours: +a.hours.toFixed(2), sessions: a.sessions.length,
    wordsPerHour: Math.round(a.wph), linesPerHour: Math.round(a.lph), medianSessionWph: a.medianWph && Math.round(a.medianWph) });
  out.byGap = {};
  for (const g of arg('--gaps', '5,10,20').split(',').map(Number)) {
    out.byGap[g] = { all: fmt(analyse(takes.slice(), g)), byVoice: {} };
    for (const v of out.voices) out.byGap[g].byVoice[v] = fmt(analyse(takes.filter((t) => t.voice === v), g));
  }
  const a10 = analyse(takes.slice(), 10);
  const since = Date.now() - Number(arg('--recent-days', 60)) * 864e5;
  const rec = a10.sessions.filter((s) => s.first >= since && s.hours >= 0.5).sort((x, y) => y.wph - x.wph)[0];
  out.bestRecentSession = rec && { start: new Date(rec.first).toISOString(), hours: +rec.hours.toFixed(2), words: rec.words, lines: rec.lines, wordsPerHour: Math.round(rec.wph) };
  out.firstTake = new Date(Math.min(...takes.map((t) => t.t))).toISOString();
  out.lastTake = new Date(Math.max(...takes.map((t) => t.t))).toISOString();
  console.log(JSON.stringify(out, null, 1));
}
if (require.main === module) main().catch((e) => { console.error(e.message); process.exit(1); });
module.exports = { analyse };

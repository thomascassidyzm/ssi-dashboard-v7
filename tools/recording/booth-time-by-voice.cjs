#!/usr/bin/env node
'use strict';
// READ-ONLY (cs #911): how long a voice spent in the booth in a window, from the NIGHTLY COPY only.
//   set -a; . ~/ssi-restore/qa-copy.env; set +a
//   node tools/recording/booth-time-by-voice.cjs --voice human_dan_cym_s --since 2026-11-21 [--until 2026-12-22] [--gaps 5,10,20] [--sessions] [--rates]
// --rates (cs #931): per session, words of DISTINCT lines (text_stripped, counted once) per booth minute, distinct lines
// per hour, takes per line with same-second burst duplicates dropped; and speaking rate = words / duration of each line's
// latest take (clips < 1 s or without duration skipped). duration_ms is the whole clip, lead-in/out silence included.
// A take = every course_audio row for the voice (re-takes and unlinked/lost takes included: they are time spent),
// stamped recorded_at, else created_at. Session = consecutive takes no more than <gap> minutes apart. Session time =
// last take - first take + the last take's duration_ms (else 1 min). Weeks are Monday-start (UTC).
// Never calls a booth route (those log a booth arrival in the consent ledger).
const { Client } = require('pg');
const argv = process.argv.slice(2);
const arg = (k, d) => { const i = argv.indexOf(k); return i < 0 ? d : argv[i + 1]; };

function assertCopy() {
  const db = process.env.QA_COPY_DB; const m = /^[a-z]+:\/\/[^/]*\/([^?#]+)/i.exec(process.env.DATABASE_URL || '');
  if (!db || !m || decodeURIComponent(m[1]) !== db) { console.error('refused: load ~/ssi-restore/qa-copy.env first (copy only)'); process.exit(2); }
  return db;
}
const words = (t) => String(t || '').split(/\s+/).filter((w) => /\p{L}/u.test(w)).length;
const median = (a) => { if (!a.length) return null; const b = [...a].sort((x, y) => x - y); const m = b.length >> 1; return +(b.length % 2 ? b[m] : (b[m - 1] + b[m]) / 2).toFixed(1); };
function rates(ts, ms) {
  const sec = new Set(); const dedup = ts.filter((k) => { const s = Math.floor(k.t / 1000); if (sec.has(s)) return false; sec.add(s); return true; });
  const latest = new Map(); for (const k of dedup) latest.set(k.line, k);
  const lines = [...latest.values()]; const w = lines.reduce((a, k) => a + k.words, 0); const min = ms / 60000;
  const spk = lines.filter((k) => k.dur >= 1000 && k.words).map((k) => k.words / (k.dur / 60000));
  return { minutes: +min.toFixed(1), distinctLines: lines.length, distinctWords: w, wordsPerBoothMin: +(w / min).toFixed(1),
    linesPerHour: +(lines.length / (min / 60)).toFixed(1), takesNoBurst: dedup.length, takesPerLine: lines.length ? +(dedup.length / lines.length).toFixed(2) : null,
    speakingWpmMedian: median(spk), speakingN: spk.length, noDurationOrUnder1s: lines.length - spk.length };
}
const weekOf = (t) => { const d = new Date(t); d.setUTCHours(0, 0, 0, 0); d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7)); return d.toISOString().slice(0, 10); };

function sessions(takes, gapMin) {
  const out = []; let cur = null;
  for (const k of takes) {
    if (!cur || k.t - cur.last.t > gapMin * 60000) { cur = { first: k.t, last: k, takes: 0 }; out.push(cur); }
    cur.last = k; cur.takes++;
  }
  for (const s of out) s.ms = s.last.t - s.first + (s.last.dur || 60000);
  return out;
}

async function main() {
  const db = assertCopy();
  if (!arg('--voice') || !arg('--since')) { console.error('usage: --voice <voice_id> --since <date> [--until <date>] [--gaps 5,10,20]'); process.exit(2); }
  const since = new Date(arg('--since')); const until = new Date(arg('--until', new Date().toISOString()));
  const c = new Client({ connectionString: process.env.DATABASE_URL }); await c.connect();
  await c.query('SET SESSION CHARACTERISTICS AS TRANSACTION READ ONLY');
  const { rows } = await c.query(`SELECT COALESCE(recorded_at, created_at) AS t, duration_ms, text, text_stripped, language FROM course_audio
     WHERE voice_id = $1 AND COALESCE(recorded_at, created_at) >= $2 AND COALESCE(recorded_at, created_at) < $3 ORDER BY 1`,
    [arg('--voice'), since, until]);
  await c.end();
  const takes = rows.map((r) => ({ t: new Date(r.t).getTime(), dur: r.duration_ms || 0, line: r.text_stripped, words: words(r.text), lang: r.language }));
  const h = (ms) => +(ms / 3600000).toFixed(2);
  const out = { copy: db, voice: arg('--voice'), since: since.toISOString(), until: until.toISOString(), takes: takes.length,
    withDuration: takes.filter((k) => k.dur).length, audioHours: h(takes.reduce((a, k) => a + k.dur, 0)),
    days: new Set(takes.map((k) => new Date(k.t).toISOString().slice(0, 10))).size,
    firstTake: takes.length ? new Date(takes[0].t).toISOString() : null,
    languages: takes.reduce((a, k) => ((a[k.lang] = (a[k.lang] || 0) + 1), a), {}),
    ...(argv.includes('--rates') ? { wholeWindowSpeakingWpmMedian: rates(takes, 1).speakingWpmMedian } : {}),
    lastTake: takes.length ? new Date(takes[takes.length - 1].t).toISOString() : null, byGap: {} };
  for (const g of arg('--gaps', '5,10,20').split(',').map(Number)) {
    const ss = sessions(takes, g); const weeks = {};
    for (const s of ss) { const w = (weeks[weekOf(s.first)] ||= { hours: 0, sessions: 0, takes: 0 }); w.hours += s.ms; w.sessions++; w.takes += s.takes; }
    for (const w of Object.values(weeks)) w.hours = h(w.hours);
    out.byGap[g] = { hours: h(ss.reduce((a, s) => a + s.ms, 0)), sessions: ss.length, weeks };
    // --sessions: each session's start, length, takes, and how many of its gaps exceed 1 / 3 min (idle inside a session)
    if (argv.includes('--sessions')) out.byGap[g].list = ss.map((s) => {
      const ts = takes.filter((k) => k.t >= s.first && k.t <= s.last.t); let idle1 = 0, idle3 = 0, idleMs = 0;
      for (let i = 1; i < ts.length; i++) { const d = ts[i].t - ts[i - 1].t; if (d > 60000) { idle1++; idleMs += d; } if (d > 180000) idle3++; }
      return { start: new Date(s.first).toISOString(), hours: h(s.ms), takes: s.takes, gapsOver1min: idle1, gapsOver3min: idle3, idleHoursInGapsOver1min: h(idleMs),
        sameSecondTakes: ts.length - new Set(ts.map((k) => Math.floor(k.t / 1000))).size, ...(argv.includes('--rates') ? rates(ts, s.ms) : {}) };
    });
  }
  console.log(JSON.stringify(out, null, 1));
}
main().catch((e) => { console.error(e.message); process.exit(1); });

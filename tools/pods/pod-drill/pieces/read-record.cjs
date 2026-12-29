#!/usr/bin/env node
// Keep an independent reader's verdicts on small-pieces cuts (cs #963), for record.cjs and wire-staging.cjs to ask.
//   node tools/pods/pod-drill/pieces/read-record.cjs --in=<what the reader was given> --out=<what they answered> --reader="<who, when>"
// The reader's paper: a turn heading ("fra_for_eng SC01-S002", or "SC01-S002" under a "Course fra_for_eng, ..." line), then
// " 1. target = known" lines. The answer: FAULT / WORDING / OK lines naming the turn, and a last READ line. Each verdict is
// kept against the pieces ON THE PAPER, never against today's plan, so a cut changed since is unread. Verdicts are only added.
const fs = require('fs'), path = require('path');
const { piecesSha, READ_DIR } = require('./splits-match.cjs');
const arg = (n) => (process.argv.find((a) => a.startsWith(`--${n}=`)) || '').slice(n.length + 3);
const paper = fs.readFileSync(arg('in'), 'utf8').split('\n'), answer = fs.readFileSync(arg('out'), 'utf8'), reader = arg('reader');
if (!reader) throw new Error('--reader is needed');
if (!/^READ\s+\d+/m.test(answer)) throw new Error('the answer has no READ line: the reader did not finish');
const turns = new Map(); let course = null, cur = null;
for (const l of paper) {
  const c = l.match(/^Course (\w+_for_\w+), \d+ turns/); if (c) { course = c[1]; continue; }
  const h = l.match(/^(?:(\w+_for_\w+) )?(SC\d+-S\d+\S*)\s*$/);
  if (h) { cur = []; turns.set(`${h[1] || course} ${h[2]}`, cur); continue; }
  const p = l.match(/^\s*\d+\. (.*?) = (.*?)(?:\s{2,}LONG:.*)?$/); if (p && cur) cur.push([p[1], p[2]]);
}
const said = new Map(), each = /^OK\s/m.test(answer);
for (const m of answer.matchAll(/^(OK|WORDING|FAULT)\s+(?:(\w+_for_\w+)\s+)?(SC\d+-S\d+[^\s:,]*)(.*)$/gm)) {
  const id = `${m[2] || course} ${m[3]}`, was = said.get(id);
  if (!turns.has(id)) throw new Error(`the answer names ${id}, which is not on the paper`);
  if (!was || m[1] === 'FAULT') said.set(id, { verdict: m[1].toLowerCase(), ...(m[1] === 'OK' ? {} : { note: m[4].trim() }) });
}
const n = {}, files = new Map();
for (const [id, pieces] of turns) {
  // A paper that asked for a line per turn passes only the turns it names; the first papers asked for faults alone.
  const v = said.get(id) || (each ? null : { verdict: 'ok' });
  if (!v) { console.log(`no verdict on ${id}: still unread`); continue; }
  const [c, sid] = id.split(' '), f = path.join(READ_DIR, `${c}.json`);
  const d = files.get(f) || files.set(f, fs.existsSync(f) ? JSON.parse(fs.readFileSync(f, 'utf8')) : { note: 'WRITTEN by read-record.cjs: independent readers\' verdicts, each against the sha of the exact pieces read (cs #963)', turns: {} }).get(f);
  const sha = piecesSha(pieces), had = (d.turns[sid] = d.turns[sid] || []);
  if (!had.some((r) => r.sha === sha && r.reader === reader)) had.push({ sha, ...v, reader });
  n[v.verdict] = (n[v.verdict] || 0) + 1;
}
fs.mkdirSync(READ_DIR, { recursive: true });
for (const [f, d] of files) fs.writeFileSync(f, JSON.stringify({ ...d, turns: Object.fromEntries(Object.entries(d.turns).sort(([a], [b]) => (a < b ? -1 : 1))) }, null, 1) + '\n');
console.log(`${turns.size} turns: ${JSON.stringify(n)}`);

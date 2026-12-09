#!/usr/bin/env node
'use strict';
/**
 * paid-census.cjs — READ-ONLY census of debut LEGOs with no practice phrase across the paid,
 * learner-reachable courses with a Big-10 language on either side (#822, Aran: "check for legos
 * without practice phrases in all the other paid-for courses").
 *
 *   node tools/qa/debut-practice/paid-census.cjs [--out census.md] [--only a,b]
 *
 * Reads ONLY through Popty's API (GET /api/courses, GET /api/production/<code>/seeds?status=all),
 * one course at a time, and applies the shared rule auditDebutPractice() from
 * services/shared/debut-practice.cjs — the BLOCKING list of tools/check-debut-practice.cjs and the
 * database guard debut_practice_gaps(): a debut (is_new) LEGO with no BUILD or USE row whose
 * target differs from the bare LEGO (S0001L01 excepted by phraseFloor).
 *
 * Course set: status in LEARNER_FACING and new_app_status beta/live or legacy_app_status
 * beta/released (reachable), Big-10 code on target or known side. "Paid" (courses.pricing_tier) is
 * not exposed by Popty's /api/courses, so every reachable course counts; the page says so.
 * A course that cannot be read is a GAP row, never dropped.
 */
const fs = require('fs');
const { auditDebutPractice, LEARNER_FACING } = require('../../../services/shared/debut-practice.cjs');

const POPTY = process.env.POPTY_URL || 'http://localhost:3470';
const HDR = { 'x-agent-id': 'aran-qa-census' };
const BIG10 = ['eng', 'spa', 'fra', 'deu', 'ita', 'por', 'zho', 'jpn', 'ara', 'kor'];

async function getJson(url) {
  const r = await fetch(url, { headers: HDR, signal: AbortSignal.timeout(120000) });
  if (!r.ok) throw new Error(`HTTP ${r.status} ${url}`);
  return r.json();
}

function inSet(c) {
  const reach = ['beta', 'live'].includes(c.new_app_status) || ['beta', 'released'].includes(c.legacy_app_status);
  return LEARNER_FACING.has(String(c.status)) && reach && (BIG10.includes(c.target_lang) || BIG10.includes(c.known_lang));
}

async function censusCourse(code) {
  const { seeds } = await getJson(`${POPTY}/api/production/${encodeURIComponent(code)}/seeds?status=all`);
  const legos = [], phrases = [];
  for (const s of seeds || []) for (const l of s.legos || []) {
    legos.push({ lego_id: l.lego_id, seed_number: l.seed_number, lego_index: l.lego_index, is_new: l.is_new, known_text: l.known_text, target_text: l.target_text });
    for (const p of l.basket_phrases || []) phrases.push({ seed_number: p.seed_number ?? l.seed_number, lego_index: p.lego_index ?? l.lego_index, phrase_role: p.phrase_role, target_text: p.target_text });
  }
  const a = auditDebutPractice(legos, phrases);
  return { course: code, debuts: a.debuts, list: a.blocking, legos: legos.length };
}

async function main() {
  const argv = process.argv.slice(2);
  const opt = (k) => (argv.includes(k) ? argv[argv.indexOf(k) + 1] : null);
  const only = opt('--only') ? opt('--only').split(',') : null;
  const { courses } = await getJson(`${POPTY}/api/courses`);
  const set = courses.filter(inSet).map((c) => c.course_code).filter((c) => !only || only.includes(c)).sort();
  const rows = [], gaps = [];
  for (const code of set) {
    try {
      const r = await censusCourse(code);
      if (!r.legos) gaps.push({ course: code, why: 'no LEGOs returned' }); else rows.push(r);
      process.stderr.write(`${code} ${r.list.length}\n`);
    } catch (e) { gaps.push({ course: code, why: e.message }); process.stderr.write(`${code} GAP ${e.message}\n`); }
  }
  rows.sort((a, b) => b.list.length - a.list.length || a.course.localeCompare(b.course));
  const bad = rows.filter((r) => r.list.length);
  const esc = (s) => String(s ?? '').replace(/\|/g, '\\|').replace(/\n/g, ' ');
  const L = [];
  L.push(bad.length
    ? `${bad.length} of ${rows.length} courses have LEGOs introduced with no practice phrases; the worst is ${bad[0].course} with ${bad[0].list.length}.`
    : `None of the ${rows.length} courses has a LEGO introduced with no practice phrases.`, '');
  L.push(`Read ${new Date().toISOString().slice(0, 16)}Z through Popty (live content), one course at a time. Same rule as the database guard. Courses: learners can reach them (beta or live), a Big-10 language on either side. "Paid" is not readable through Popty, so every reachable course is counted, Welsh v1 included.`, '');
  L.push('| course | LEGOs with no practice | earliest seed | first 10 (id: known → target) |', '|---|---|---|---|');
  for (const r of rows) {
    const first = r.list.length ? Math.min(...r.list.map((b) => b.seed_number)) : '—';
    L.push(`| ${r.course} | ${r.list.length} | ${first} | ${r.list.slice(0, 10).map((b) => `${b.lego_id}: ${esc(b.known_text)} → ${esc(b.target_text)}`).join('<br>') || '—'} |`);
  }
  L.push('', '## Gaps (courses that could not be read)', '');
  L.push(gaps.length ? gaps.map((g) => `- ${g.course}: ${esc(g.why)}`).join('\n') : 'None: every course in the set was read.');
  L.push('', '## Re-run', '', '`node tools/qa/debut-practice/paid-census.cjs --out census.md` (Popty repo; reads only)', '',
    'Full list for one course: `node tools/check-debut-practice.cjs <course> --json`');
  const md = L.join('\n') + '\n';
  if (opt('--out')) fs.writeFileSync(opt('--out'), md); else process.stdout.write(md);
}
main().catch((e) => { console.error(e); process.exit(1); });

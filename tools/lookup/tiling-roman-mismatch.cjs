#!/usr/bin/env node
'use strict';
// READ-ONLY: list practice phrases whose display_tiling romaji labels (tile.r) do not spell the
// phrase's target_text_roman (cs #730, learner ticket T-544: jpn_for_eng S0051L01U03 carried another
// phrase's labels "suru / no / wa / muzukashii" for "suru no ga suki?"). Run on the NIGHTLY QA COPY:
// `set -a; . ~/ssi-restore/qa-copy.env; set +a`; the session is forced read-only.
// The comparison ignores case, whitespace, punctuation and diacritics, so only a real spelling
// difference counts. Output: JSON { scanned: {code: n}, byCourse: {code: hits}, hits: [...] }.
//
//   node tools/lookup/tiling-roman-mismatch.cjs [--courses '%']
const { Client } = require('pg');

const norm = (s) => String(s || '').normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');

function mismatch(row) {
  const tiles = Array.isArray(row.display_tiling) ? row.display_tiling : [];
  const labels = tiles.map((t) => (t && typeof t.r === 'string' ? t.r : ''));
  if (!labels.some((l) => l)) return null; // no romaji labels stored: nothing to compare
  return norm(labels.join(' ')) === norm(row.target_text_roman) ? null : labels;
}

async function main() {
  const i = process.argv.indexOf('--courses');
  const like = i > 0 ? process.argv[i + 1] : '%';
  const c = new Client({ connectionString: process.env.DATABASE_URL });
  await c.connect();
  await c.query('SET SESSION CHARACTERISTICS AS TRANSACTION READ ONLY');
  const r = await c.query(
    `SELECT id, course_code, known_text, target_text, target_text_roman, display_tiling
       FROM course_practice_phrases
      WHERE course_code LIKE $1 AND target_text_roman IS NOT NULL AND target_text_roman <> ''
        AND display_tiling IS NOT NULL ORDER BY course_code, id`, [like]);
  const scanned = {}, byCourse = {}, hits = [];
  for (const row of r.rows) {
    scanned[row.course_code] = (scanned[row.course_code] || 0) + 1;
    const labels = mismatch(row);
    if (!labels) continue;
    byCourse[row.course_code] = (byCourse[row.course_code] || 0) + 1;
    hits.push({ id: row.id, course: row.course_code, known: row.known_text, target: row.target_text,
      roman: row.target_text_roman, labels });
  }
  await c.end();
  process.stdout.write(JSON.stringify({ scanned, byCourse, hits }, null, 1));
}
if (require.main === module) main().catch((e) => { console.error(e.message); process.exit(1); });
module.exports = { norm, mismatch };

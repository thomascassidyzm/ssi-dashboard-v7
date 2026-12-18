#!/usr/bin/env node
'use strict';
// READ-ONLY: find course content rows whose known or target text matches a pattern (cs #668,
// "where does Welsh teach 'anywhere'?"). Meant for the NIGHTLY QA COPY (DATABASE_URL from
// `set -a; . ~/ssi-restore/qa-copy.env; set +a`); the session is forced read-only. Searches courses
// whose course_code matches --courses (SQL LIKE, e.g. 'cym%') across course_seeds, course_legos and
// course_practice_phrases with a case-insensitive POSIX regex on known_text (--known) and/or
// target_text (--target); rows matching EITHER are returned. Output: JSON { courses, hits }.
//
//   node tools/lookup/course-text-find.cjs --courses 'cym%' --known '\manywhere\M' --target 'rhyw ?le'
const { Client } = require('pg');

function args(argv) {
  const f = {};
  for (let i = 0; i < argv.length; i++) if (argv[i].startsWith('--')) f[argv[i].slice(2)] = argv[++i];
  if (!f.courses || (!f.known && !f.target)) {
    console.error('usage: --courses <LIKE> [--known <regex>] [--target <regex>]');
    process.exit(64);
  }
  return f;
}

async function main() {
  const f = args(process.argv.slice(2));
  const c = new Client({ connectionString: process.env.DATABASE_URL });
  await c.connect();
  await c.query('SET SESSION CHARACTERISTICS AS TRANSACTION READ ONLY');
  const courses = (await c.query(
    `SELECT to_jsonb(x) - 'voice_config' - 'quality_rules' AS row FROM courses x
      WHERE course_code LIKE $1 ORDER BY course_code`, [f.courses])).rows.map((r) => r.row);
  const hits = [];
  for (const table of ['course_seeds', 'course_legos', 'course_practice_phrases']) {
    const r = await c.query(
      `SELECT to_jsonb(t) AS row FROM ${table} t WHERE t.course_code LIKE $1
         AND (($2::text IS NOT NULL AND t.known_text ~* $2) OR ($3::text IS NOT NULL AND t.target_text ~* $3))
       LIMIT 20000`,
      [f.courses, f.known || null, f.target || null]);
    for (const { row } of r.rows) hits.push({ table, ...row });
  }
  await c.end();
  process.stdout.write(JSON.stringify({ courses, hits }, null, 1));
}
main().catch((e) => { console.error(e.message); process.exit(1); });

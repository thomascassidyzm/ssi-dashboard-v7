#!/usr/bin/env node
'use strict'
// Tries database/changes/20261227_estate_audio_dead_stubs_refresh.sql on a throwaway Postgres with made-up rows:
//   node ~/command-surface/tools/throwaway-db-check.cjs tools/migrations-20261227-estate-dead-stubs.check.cjs --pg <folder>
// NOT covered: the refusal itself. It comes from a Supabase server setting this Postgres does not have.
const fs = require('fs'), path = require('path'), assert = require('assert')
const { execFileSync } = require('child_process')
const { Client } = require(process.env.PG_MODULE)
const bin = n => path.join(process.env.PG_BIN, n)
const sql = f => fs.readFileSync(path.join(__dirname, '../database/changes', f), 'utf8')
const M = '20261227_estate_audio_dead_stubs_refresh', data = '/tmp/pgdata'
const quiet = { stdio: ['ignore', 'ignore', 'inherit'] }

;(async () => {
  execFileSync(bin('initdb'), ['-D', data, '-U', 'postgres', '-A', 'trust', '--no-sync'], quiet)
  execFileSync(bin('pg_ctl'), ['-D', data, '-w', '-l', '/tmp/pg.log', '-o', '-c listen_addresses=127.0.0.1 -c unix_socket_directories=/tmp -c fsync=off', 'start'], quiet)
  const conn = async () => { const c = new Client({ host: '127.0.0.1', user: 'postgres', database: 'postgres' }); await c.connect(); return c }
  const a = await conn(), reader = await conn()
  const one = async (c, q) => Object.values((await c.query(q)).rows[0])[0]
  const LIST = 'select count(*)::int from estate_audio_dead_stubs'
  const DEF = "select pg_get_functiondef(oid) || proacl::text from pg_proc where proname = 'refresh_estate_audio_dead_stubs'"
  const DIFF = `select count(*)::int from (select id from estate_audio_dead_stubs) d
    full join (select id from course_audio where file_size_bytes < 2000) s on s.id = d.id where d.id is null or s.id is null`
  try {
    await a.query(`create role anon; create role authenticated; create role service_role;
      create table course_audio (id uuid primary key default gen_random_uuid(), course_code text, voice_id text, origin text,
        veracity_pass boolean, file_size_bytes integer);
      insert into course_audio (course_code, voice_id, origin, file_size_bytes)
        select 'aaa_for_eng', 'v', 'tts', case when g <= 26 then 834 else 20000 end from generate_series(1, 300000) g;
      create index idx_course_audio_dead_stubs on course_audio (id) where file_size_bytes < 2000; analyze course_audio;`)
    await a.query(sql('20261030_estate_map_precomputed_totals_1_tables.sql'))
    const before = await one(a, DEF)
    await a.query('select refresh_estate_audio_dead_stubs()')

    // The list goes stale: 5 clips are repaired, 1 is removed, 3 new dead ones arrive.
    await a.query(`with t as (select id, row_number() over (order by id) r from course_audio where file_size_bytes < 2000)
        update course_audio c set file_size_bytes = 9000 from t where t.id = c.id and r <= 5;
      delete from course_audio where id = (select id from course_audio where file_size_bytes < 2000 order by id limit 1);
      insert into course_audio (course_code, voice_id, origin, file_size_bytes) select 'aaa_for_eng', 'v', 'tts', 834 from generate_series(1, 3);`)
    const listBefore = await one(a, LIST), wrong = await one(a, DIFF)
    const source = "select md5(string_agg(c::text, '' order by id)) from course_audio c", sourceBefore = await one(a, source)

    await a.query(sql(`${M}.sql`))
    await a.query('begin')
    const t0 = process.hrtime.bigint()
    const n = await one(a, 'select refresh_estate_audio_dead_stubs()')
    const ms = Number(process.hrtime.bigint() - t0) / 1e6
    assert.equal(await one(reader, LIST), listBefore)   // part-way through, another reader still has the whole old list
    await a.query('commit')
    assert.equal(await one(reader, LIST), n)
    assert.equal(n, 23)
    assert.equal(await one(a, DIFF), 0)
    assert.equal(await one(a, source), sourceBefore)
    const xmins = "select string_agg(xmin::text, ',' order by id) from estate_audio_dead_stubs", x = await one(a, xmins)
    assert.equal(await one(a, 'select refresh_estate_audio_dead_stubs()'), 23)
    assert.equal(await one(a, xmins), x)                // nothing changed, so nothing was rewritten
    await a.query('set role service_role')
    assert.equal(await one(a, 'select refresh_estate_audio_dead_stubs()'), 23)
    await a.query('reset role')

    await a.query('update course_audio set file_size_bytes = 9000 where file_size_bytes < 2000')
    assert.equal(await one(a, 'select refresh_estate_audio_dead_stubs()'), 0)

    await a.query(sql(`${M}.ROLLBACK.sql`))
    assert.equal(await one(a, DEF), before)             // definition and grants as they were
    console.log(`list before ${listBefore} (${wrong} ids wrong), after ${n} (0 wrong), ${ms.toFixed(1)} ms; reader never saw it empty; course_audio unchanged; rollback exact`)
  } finally {
    await a.end(); await reader.end()
    execFileSync(bin('pg_ctl'), ['-D', data, '-m', 'immediate', 'stop'], quiet)
  }
})().catch(e => { console.error(e); process.exit(1) })

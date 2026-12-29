#!/usr/bin/env node
/**
 * Checks tools/breakdown-fine.cjs (cs #315) on a Postgres this script starts itself, with made-up lines and a
 * fake model. It runs only inside the no-network box, never against a real database:
 *   node ~/command-surface/tools/throwaway-db-check.cjs tools/breakdown-fine.throwaway-check.cjs --pg <folder with node_modules>
 */
const fs = require('fs'), path = require('path'), assert = require('assert')
const { spawnSync, spawn } = require('child_process')
const { PG_BIN, PG_MODULE } = process.env
if (!PG_BIN || process.env.HOME !== '/tmp') { console.error('run me through throwaway-db-check.cjs'); process.exit(2) }
const { Client } = require(PG_MODULE)
const URL_ = 'postgresql://check@127.0.0.1:5499/postgres', EV = '/tmp/ev', LOG = '/tmp/model.log', POD = 'pod-1-new-voices'

const FAKE_MODEL = `#!/usr/bin/node
const fs = require('fs'), p = process.argv[process.argv.length - 1], t = p.match(/^target: (.*)$/m)[1]
const legos = (p.split('present:\\n')[1].split('\\n\\nTURN')[0].match(/^  "/gm) || []).length
fs.appendFileSync('${LOG}', '+' + legos + '\\n')
setTimeout(() => {
  fs.appendFileSync('${LOG}', '-\\n')
  if (t.includes('garbage')) return console.log('sorry, no')
  if (t.includes('mismatch')) return console.log('{"atoms":[{"target":"iets anders","gloss":"g"}]}')
  console.log(JSON.stringify({ atoms: t.split(/(?<=[.!?])\\s+/).map((x) => ({ target: x, gloss: 'g', source: 'llm' })) }))
}, 150)
`
const LINES = { 22: 'Een woord hier. Nog een.', 46: 'Twee. Drie.', 85: 'Vier. Vijf.', 90: 'garbage hier.', 91: 'mismatch hier.', 92: 'Een twee drie vier vijf zes zeven.' }
let db
const q = async (sql, v) => (await db.query(sql, v)).rows
const maps = async (pod = POD) => Object.fromEntries((await q('select global_order o, atom_map_fine m from listening_pod_sentences where pod_id=$1 order by 1', [`nld_for_eng:${pod}`])).map((r) => [r.o, r.m]))
const backups = () => { try { return fs.readdirSync(EV, { recursive: true }).filter((f) => f.endsWith('.json')).map((f) => path.join(EV, f)).sort() } catch { return [] } }

async function reset() {
  fs.rmSync(EV, { recursive: true, force: true })
  await q("delete from hook; truncate writes, listening_pod_sentences")
  for (const pod of ['pod-1', POD, 'pod-10']) {
    for (const [o, t] of Object.entries(LINES)) {
      await q('insert into listening_pod_sentences values ($1,$2,$3,$4,$5,$6)', [`${pod}-${o}`, `nld_for_eng:${pod}`, o, t, 'x', o === '46' ? null : JSON.stringify([{ old: +o }])])
    }
  }
}
function tool(args, env = {}) {
  fs.writeFileSync(LOG, '')
  const r = spawnSync(process.execPath, [path.join(__dirname, 'breakdown-fine.cjs'), 'nld_for_eng', ...args], {
    encoding: 'utf8', env: { PATH: '/usr/bin', HOME: '/tmp', NODE_PATH: '/pg/node_modules', DATABASE_URL: URL_, SSI_EVIDENCE_ROOT: EV, ...env } })
  let now = 0, most = 0, calls = 0
  const log = fs.readFileSync(LOG, 'utf8').trim().split('\n')
  for (const l of log) if (l[0] === '+') { calls++; most = Math.max(most, ++now) } else if (l === '-') now--
  return { code: r.status, out: r.stdout + r.stderr, calls, most, legos: Number((log[0] || '').slice(1)) }
}
const failures = []
async function check(name, fn) {
  await reset()
  try { await fn(); console.log(`ok   ${name}`) } catch (e) { failures.push(name); console.log(`FAIL ${name}\n     ${e.message.split('\n').slice(0, 12).join('\n     ')}`) }
}
const P = `--pod=${POD}`

async function main() {
  const run = (bin, a) => { const r = spawnSync(path.join(PG_BIN, bin), a, { encoding: 'utf8' }); if (r.status) throw new Error(bin + r.stderr) }
  run('initdb', ['-D', '/tmp/pg', '-U', 'check', '-A', 'trust', '--no-sync'])
  const server = spawn(path.join(PG_BIN, 'postgres'), ['-D', '/tmp/pg', '-p', '5499', '-c', 'listen_addresses=127.0.0.1', '-k', '/tmp', '-F'], { stdio: 'ignore' })
  for (let i = 0; ; i++) {
    db = new Client({ connectionString: URL_ })
    try { await db.connect(); break } catch (e) { if (i > 100) throw e; await new Promise((r) => setTimeout(r, 100)) }
  }
  await q(`create table listening_pod_sentences (id text primary key, pod_id text, global_order int, target_text text, known_text text, atom_map_fine jsonb);
    create table course_legos (id uuid primary key default gen_random_uuid(), course_code text, target_text text, known_text text);
    create table writes (n serial, id text, at timestamptz, only_map boolean);
    create table hook (id text, act text);
    create function on_write() returns trigger language plpgsql as $f$
    declare a text; begin
      select act into a from hook where hook.id = new.id;
      if a = 'refuse' then raise exception 'made-up refusal'; end if;
      if a = 'gone' then return null; end if;
      insert into writes (id, at, only_map) values (new.id, clock_timestamp(), to_jsonb(new) - 'atom_map_fine' = to_jsonb(old) - 'atom_map_fine');
      if a = 'lost' then new.atom_map_fine := old.atom_map_fine; end if;
      return new; end $f$;
    create trigger w before update on listening_pod_sentences for each row execute function on_write();
    insert into course_legos (course_code, target_text, known_text) select 'nld_for_eng', 'woord', 'k' || g from generate_series(1, 3) g`)
  fs.mkdirSync('/tmp/.local/bin', { recursive: true })
  fs.writeFileSync('/tmp/.local/bin/claude', FAKE_MODEL, { mode: 0o755 })

  for (const [why, args] of [
    ['no line numbers', [P]], ['a line number that is not a number', ['22,x', P]], ['line 0', ['0', P]],
    ['no --pod', ['22']], ['an empty --pod', ['22', '--pod=']], ['a mistyped --dry', ['22', P, '--dry-run']], ['--restore with no file', ['22', P, '--restore']],
  ]) await check(`refused: ${why}`, async () => {
    const before = await maps(), r = tool(args)
    assert.match(r.out, /REFUSED, nothing saved/); assert.deepStrictEqual([r.code, r.calls, backups().length], [1, 0, 0]); assert.deepStrictEqual(await maps(), before)
  })

  await check('--dry works without lines or --pod, writes nothing, no backup', async () => {
    const r = tool(['--dry'])
    assert.strictEqual(r.calls, 6, r.out); assert.strictEqual(tool(['22,85', '--dry']).code, 0)
    assert.deepStrictEqual([(await q('select 1 from writes')).length, backups().length], [0, 0])
  })
  await check('save: backup first, only the named lines and only the map, two at once, read back', async () => {
    const before = await maps(), r = tool(['22,46,85', P])
    assert.strictEqual(r.code, 0, r.out); assert.match(r.out, /READ BACK: 3 of 3/); assert.deepStrictEqual([r.calls, r.most], [3, 2])
    const w = await q('select * from writes order by at')
    assert.deepStrictEqual(w.map((x) => x.id).sort(), [`${POD}-22`, `${POD}-46`, `${POD}-85`]); assert.ok(w.every((x) => x.only_map))
    const [file] = backups(); assert.ok(r.out.includes(file)); assert.ok(fs.statSync(file).mtimeMs <= w[0].at.getTime() + 1, 'backup is older than the first save')
    assert.deepStrictEqual(JSON.parse(fs.readFileSync(file)).rows.map((x) => x.atom_map_fine), [before[22], before[46], before[85]])
    const after = await maps(); assert.strictEqual(after[22].length, 2); assert.deepStrictEqual(after[90], before[90])
  })
  await check('two at once even when BD_CONC is nonsense', async () => { const r = tool(['22,46,85', P], { BD_CONC: 'junk' }); assert.deepStrictEqual([r.code, r.most], [0, 2], r.out) })
  await check('backup cannot be written: nothing saved, no model call', async () => {
    fs.writeFileSync('/tmp/afile', ''); const before = await maps(), r = tool(['22', P], { SSI_EVIDENCE_ROOT: '/tmp/afile/x' })
    assert.deepStrictEqual([r.code, r.calls], [1, 0], r.out); assert.deepStrictEqual(await maps(), before)
  })
  await check('skipped and missing lines are listed and the run fails', async () => {
    const r = tool(['22,90,91,999', P])
    assert.strictEqual(r.code, 1); assert.match(r.out, /NOT DONE \(3\):\n  S90: PARSE FAIL.*\n  S91: TILING.*\n  S999: no such line/); assert.match(r.out, /READ BACK: 1 of 1/)
  })
  for (const [act, says] of [['refuse', /S22: made-up refusal/], ['gone', /S22: nothing written/], ['lost', /S22: saved, but not confirmed/]]) {
    await check(`a save that is ${act}: listed, run fails`, async () => {
      await q('insert into hook values ($1,$2)', [`${POD}-22`, act]); const r = tool(['22,46,85', P])
      assert.strictEqual(r.code, 1); assert.match(r.out, says)
      if (act !== 'lost') assert.match(r.out, /S85: not (reached|saved)/)
    })
  }
  await check('restore: preview writes nothing, restore puts every old map back, with its own backup', async () => {
    const before = await maps(); tool(['22,46,85', P]); const [file] = backups(), saved = await maps()
    const d = tool(['22,46,85', P, `--restore=${file}`, '--dry']); assert.strictEqual(d.code, 0, d.out); assert.deepStrictEqual(await maps(), saved)
    const r = tool(['22,46,85', P, `--restore=${file}`]); assert.deepStrictEqual([r.code, r.calls, backups().length], [0, 0, 2], r.out)
    assert.deepStrictEqual(await maps(), before)
  })
  await check('restore refuses another pod, a line not in the file, and a line whose words changed', async () => {
    tool(['22,46', P]); const [file] = backups(); await q('update listening_pod_sentences set target_text = $1 where id = $2', ['Twee. Tien.', `${POD}-46`]); const saved = await maps()
    assert.match(tool(['22', '--pod=pod-1', `--restore=${file}`]).out, /REFUSED/)
    const r = tool(['46,85', P, `--restore=${file}`]); assert.strictEqual(r.code, 1); assert.match(r.out, /S46: its words have changed[^]*S85: not in the backup/); assert.deepStrictEqual(await maps(), saved)
  })
  await check('over-long warning: 7 words warns on pod-1 and its copy, not on pod-10', async () => {
    const warns = (pod) => /OVERLONG/.test(tool(['92', '--dry', `--pod=${pod}`]).out)
    assert.deepStrictEqual([warns('pod-1'), warns(POD), warns('pod-10')], [true, true, false])
  })
  await check('LEGO list: all of 1,210 read (the last one, on page two, reaches the prompt), and of exactly 1,000', async () => {
    for (const n of [1210, 1000]) {
      await q(`truncate course_legos`)
      await q(`insert into course_legos select lpad(to_hex(g), 32, '0')::uuid, 'nld_for_eng', case when g = ${n} then 'woord' else 'zzz' end, 'k' from generate_series(1, ${n}) g`)
      const r = tool(['22', '--dry']); assert.deepStrictEqual([r.code, r.legos], [0, 1], r.out)
    }
  })
  await check('a failed read stops the run before any model call or save', async () => {
    await q('alter table course_legos rename to away'); const r = tool(['22', P]); await q('alter table away rename to course_legos')
    assert.deepStrictEqual([r.code, r.calls, backups().length], [1, 0, 0], r.out)
  })

  await db.end(); server.kill('SIGINT')
  console.log(failures.length ? `${failures.length} FAILED` : 'all passed'); process.exit(failures.length ? 1 : 0)
}
main().catch((e) => { console.error(e); process.exit(1) })

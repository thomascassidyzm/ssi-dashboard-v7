#!/usr/bin/env node
/**
 * RETIRED AS A GATE (Tom 2026-12-09, job #102: "lose the notion of a grant - we need to be more flexible here").
 * Re-records need NO grant: the door logs them and runs them for anyone working on the course; a run past ~£20 sends
 * Tom one FYI (services/shared/tts-run-fyi.cjs). `grant` now writes nothing and says so. `status`, `refused` and
 * `revoke` stay as read/tidy history of the old tts_rerecord_permissions rows. Everything below is history.
 *
 * TOM'S PERMISSION TO RE-RECORD — grant, revoke, status, and what the door refused.
 *
 * Tom, 2026-10-11: "there shouldn't be any re-recording done without express
 * permission by me." The TTS door refuses any render that would replace a
 * working clip (services/shared/rerecord-gate.cjs) unless a row this tool wrote
 * covers the course. Filling a slot that has NO clip never needs this.
 *
 *   node tools/audio/rerecord-permission.cjs status [course]
 *   node tools/audio/rerecord-permission.cjs refused [course] [hours=24]
 *   TOM_SAID_RERECORD=yes node tools/audio/rerecord-permission.cjs grant   (Tom at a terminal only) <course> <days 1..31> "<why, in Tom's words>" [--roles target1,target2] [--max N]
 *   node tools/audio/rerecord-permission.cjs revoke <id>
 *
 * Only Tom grants. FROM AN AGENT SESSION `grant` IS REFUSED, before any
 * connection is opened (job #772, 13 Nov 2026): TOM_SAID_RERECORD=yes was the
 * only check, and any agent can type it. An agent's grant goes through the
 * attested door instead: Tom's Watson calls the Command Surface
 * POST /api/rerecord-grant quoting Tom's own message, the surface checks its
 * stored author stamp says Tom typed it, and Popty's
 * /api/rerecord-permission/attested writes the row
 * (services/shared/rerecord-grant-door.cjs). `grant` here stays for Tom himself
 * at a terminal. Anyone may revoke (it only tightens).
 *
 * @db-live-write: revoke (and Tom's own terminal grant) write one tts_rerecord_permissions row on live; a grant on the read-only copy is no grant (job #766)
 */
const db = require('../../services/shared/agent-db.cjs')

async function main() {
  if (process.argv[2] === 'grant') {
    console.log('No grant needed: re-records run for anyone working on the course (Tom 2026-12-09, job #102). Nothing was written — just run the re-record.')
    return
  }
  const client = await db.connect()
  try {
    async function queryScalar(sql) {
      const { rows } = await client.query(sql)
      return rows.map(row => Object.values(row).map(value => value == null ? '' : String(value)).join('|')).join('\n')
    }
    const quote = (s) => `'${String(s).replace(/'/g, "''")}'`
    const COURSE = /^[a-z]{2,3}(_[a-z0-9]{2,3})?_for_[a-z]{2,3}(_[a-z0-9]{2,3})?$/   // digits: cym_nv2_for_eng (job #740)

    function flag(name) {
      const i = process.argv.indexOf(name)
      return i > 0 ? process.argv[i + 1] : null
    }
    function die(msg) { const err = new Error(msg); err.exitCode = 2; throw err }

    const [cmd = 'status', a1, a2, a3] = process.argv.slice(2)
    if (cmd === 'revoke') {
      if (!/^\d+$/.test(a1 || '')) die('usage: revoke <permission id>')
      await queryScalar(`update tts_rerecord_permissions set revoked_at = now() where id = ${Number(a1)} and revoked_at is null`)
      console.log(`permission #${a1} revoked`)
    } else if (cmd === 'refused') {
      const hours = Number(a2) > 0 ? Number(a2) : 24
      console.log(await queryScalar(`select coalesce(string_agg(to_char(at at time zone 'UTC','MM-DD HH24:MI') || 'Z ' || coalesce(course_code,'?') || ' ' || coalesce(role,'?') || ' ' || coalesce(voice_id,'?') || ' "' || left(coalesce(text,''),50) || '" via ' || coalesce(origin,'?') || coalesce(' ' || job, '') || case when dry_run then ' (dry run)' else '' end, E'\\n' order by at), 'nothing refused') from tts_rerecord_log where kind = 'refused' and at > now() - interval '${hours} hours'${a1 ? ` and course_code = ${quote(a1)}` : ''}`))
    } else if (cmd !== 'status') {
      die('commands: status [course] | refused [course] [hours] | revoke <id> (no grant is needed any more)')
    }
    if (cmd !== 'refused') {
      const where = cmd === 'status' && a1 ? ` and p.course_code = ${quote(a1)}` : ''
      console.log(await queryScalar(`select coalesce(string_agg('#' || p.id || ' ' || p.course_code || coalesce(' [' || array_to_string(p.roles, ',') || ']', '') || ' until ' || to_char(p.until at time zone 'UTC','YYYY-MM-DD HH24:MI') || 'Z, used ' || (select count(*) from tts_rerecord_log l where l.permission_id = p.id and l.kind = 'permitted') || coalesce('/' || p.max_clips, '') || ' — ' || p.why, E'\\n' order by p.id), 'no old re-record permission rows in force (none are needed since 2026-12-09)') from tts_rerecord_permissions p where p.revoked_at is null and p.until > now() and p.by ~* '^\\s*tom\\M' and p.until <= p.at + interval '31 days'${where}`))
    }

  } finally {
    await client.end()
  }
}

main().catch(err => { console.error(err.message); process.exitCode = err.exitCode || 1 })

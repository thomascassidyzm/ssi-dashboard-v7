#!/usr/bin/env node
/**
 * THE DAILY TOTAL CAP — status, Tom's raise, and Tom's approval of one run (jobs #692, #913).
 *
 * The cap IN FORCE: 1,000,000 chars per UTC day summed over every provider (Tom 2026-10-07,
 * job #147, r-2026-10-07-tts-daily-cap-is-a-runaway), enforced in tts_spend_reserve (last
 * defined in ops/sql/20261025-tts-spend-daily-rollup.sql); hard ceiling 3,000,000 over a
 * Tom-signed run. History: 50,000 (Tom 2026-09-29 00:25Z, "limit it to 50,000 characters per
 * day TOTAL without my express approval") → 100,000 → 260,000 → 1,000,000.
 *
 * Tom, 2026-09-30 11:38Z (job #913): "If other people want to generate audio, we still
 * have 100,000 character cap. But if I am approving a run, we can just go ahead and do
 * it. It would probably be sensible to have a cap at something like maybe 300,000."
 * So an APPROVAL names one job; that job's renders (POST /api/audio/render with
 * job "#NNN", or tools/audio/render.cjs --job) spend from their own allowance, the
 * automatic cap (1,000,000 since 2026-10-07) is counted without them, and nothing takes a day
 * past the 3,000,000 ceiling.
 * Pair it with a jobRaises entry for the same job in ops/tts-spend-budgets.json, which
 * lifts the per-provider daily caps for that job alone.
 *
 *   node tools/tts-cap.cjs status
 *   TOM_SAID_RAISE=yes node tools/tts-cap.cjs raise <capChars> <days<=31> "<why, in Tom's words>"
 *   TOM_SAID_APPROVE=yes node tools/tts-cap.cjs approve "#NNN" <capChars<=3000000> <days<=31> "<why, in Tom's words>"
 */
const db = require('../services/shared/agent-db.cjs')
const { DEFAULT_BUDGETS, loadLimits } = require('../services/shared/tts-spend-guard.cjs')

const CEILING = 3000000
const signed = (t = '') => `${t}by ~* '^\\s*tom\\M' and nullif(btrim(${t}why), '') is not null and ${t}until > now() and ${t}until <= ${t}at + interval '31 days'`

async function main() {
  const client = await db.connect()
  try {
    async function queryScalar(sql) {
      const { rows } = await client.query(sql)
      return rows.map(row => Object.values(row).map(value => value == null ? '' : String(value)).join('|')).join('\n')
    }
    const quote = (s) => `'${String(s).replace(/'/g, "''")}'`
    const DAY = `date_trunc('day', now() at time zone 'UTC') at time zone 'UTC'`
    const status = async () => {
      const raises = loadLimits({ budgetPath: require('path').join(__dirname, '../ops/tts-spend-budgets.json'), nowMs: Date.now() }).notes.filter(n => n.kind === 'raise')
      console.log(raises.length ? raises.map(n => `limit raised: ${n.label}.${n.field} = ${n.value}, by ${n.by}, until ${n.until}`).join('\n') : 'no limits raised')
      console.log(await queryScalar(`select 'UTC day ' || to_char(now() at time zone 'UTC','YYYY-MM-DD') || ': ' || coalesce(sum(chars),0) || ' chars spent across all providers; automatic cap ' || least(${CEILING}, greatest(1000000, (select coalesce(max(cap_chars),0) from tts_spend_total_cap_raises where job is null and ${signed()}))) || ', hard ceiling ${CEILING}' from tts_spend_ledger where kind='call' and at >= ${DAY}`))
      console.log(await queryScalar(`select coalesce(string_agg(provider || ' ' || chars_sum, ', ' order by provider), 'nothing rendered yet') from (select provider, sum(chars) chars_sum from tts_spend_ledger where kind='call' and at >= ${DAY} group by 1) x`))
      console.log(await queryScalar(`select coalesce(string_agg('Tom-approved run ' || r.job || ': ' || coalesce((select sum(chars) from tts_spend_ledger l where l.kind='call' and l.at >= ${DAY} and l.job ~ (r.job || '(?![0-9])')),0) || ' of ' || least(r.cap_chars, ${CEILING}) || ' chars today, until ' || to_char(r.until at time zone 'UTC','YYYY-MM-DD HH24:MI') || 'Z (' || r.why || ')', E'\\n'), 'no Tom-approved run in force') from tts_spend_total_cap_raises r where r.job is not null and ${signed('r.')}`))
      // The Cartesia billing cycle, summed as tts_spend_totals sums it (the rollup, 'seed' rows included): the guard never stops at the plan (overageAllowed), so this is the only figure.
      const { cycleStartDay, monthlyPoolChars } = DEFAULT_BUDGETS.cartesia
      const CYCLE = `(public.tts_spend_cycle_start(now(), ${cycleStartDay}) at time zone 'UTC')::date`
      console.log(await queryScalar(`select 'cartesia cycle from ' || ${CYCLE} || ': ' || coalesce(sum(chars),0) || ' chars of the ${monthlyPoolChars} plan, ' || (${monthlyPoolChars} - coalesce(sum(chars),0)) || ' left; ledger as of ' || (select to_char(max(at) at time zone 'UTC','YYYY-MM-DD HH24:MI') from tts_spend_ledger) || 'Z' from tts_spend_daily where provider='cartesia' and day >= ${CYCLE}`))
    }
    const cmd = process.argv[2] || 'status'
    if (cmd === 'raise') {
      if (process.env.TOM_SAID_RAISE !== 'yes') { console.error('Only Tom raises the cap. Run with TOM_SAID_RAISE=yes once he has said so, in chat.'); process.exitCode = 2; return }
      const [cap, days, why] = [Number(process.argv[3]), Number(process.argv[4]), process.argv[5]]
      if (!(cap > 1000000 && cap <= CEILING) || !(days > 0 && days <= 31) || !why) { console.error(`usage: raise <capChars 1000001..${CEILING}> <days 1..31> "<why>"`); process.exitCode = 2; return }
      await queryScalar(`insert into tts_spend_total_cap_raises (cap_chars, by, why, until) values (${cap}, 'Tom (in chat)', ${quote(why)}, now() + interval '${days} days')`)
      console.log(`cap raised to ${cap} for ${days} day(s)`)
    } else if (cmd === 'approve') {
      if (process.env.TOM_SAID_APPROVE !== 'yes') { console.error('Only Tom approves a run. Run with TOM_SAID_APPROVE=yes once he has said so, in chat.'); process.exitCode = 2; return }
      const [job, cap, days, why] = [process.argv[3], Number(process.argv[4]), Number(process.argv[5]), process.argv[6]]
      if (!/^#\d+$/.test(job || '') || !(cap > 0 && cap <= CEILING) || !(days > 0 && days <= 31) || !why) { console.error(`usage: approve "#NNN" <capChars 1..${CEILING}> <days 1..31> "<why>"`); process.exitCode = 2; return }
      await queryScalar(`insert into tts_spend_total_cap_raises (cap_chars, by, why, until, job) values (${cap}, 'Tom (in chat)', ${quote(why)}, now() + interval '${days} days', ${quote(job)})`)
      console.log(`run ${job} approved to ${cap} chars/day for ${days} day(s)`)
    }
    await status()

  } finally {
    await client.end()
  }
}

main().catch(err => { console.error(err.message); process.exitCode = err.exitCode || 1 })

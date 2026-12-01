#!/usr/bin/env node
/**
 * pod-draft-approval-census.cjs — READ-ONLY. For each named pod: how many lines are drafts,
 * how many of those carry an approval and from whom, and how many approvals were given to
 * words the row no longer holds.
 *
 * WHY (cs #382·AN, 2026-12-01). Two gates read the draft flag differently:
 *   - the render gate (services/pod-text-approval.cjs) lets a draft through once
 *     target_text_approved_at is set;
 *   - pod-switchover.cjs refuses on `target_text_draft` alone, approved or not.
 * So "109 staged sentences are still marked draft" can mean unread machine text OR text a
 * verifier already approved. The verifier's own dry run only selects UNAPPROVED drafts, so it
 * answers "0 to verify" on a pod the switchover still refuses. This census says which it is,
 * and whose approval it is (`verifier:<model>` vs anything else), so nobody clears a flag on
 * an approval that was never independent.
 *
 *   node tools/pods/pod-draft-approval-census.cjs nep_for_eng:unrecorded cat_for_spa:pod-1-231 …
 *
 * Prints one JSON object per pod. Writes nothing, and declares no live-write marker, so the guard runs it on the
 * nightly QA copy.
 */
'use strict'

const agentDb = require('../../services/shared/agent-db.cjs')

const SQL = `
  select s.pod_id,
         count(*)                                                          as lines,
         count(*) filter (where s.target_text_draft)                       as draft,
         count(*) filter (where s.target_text_draft and s.target_text_approved_at is null) as draft_unapproved,
         count(*) filter (where s.target_text_draft and s.target_text_approved_at is not null) as draft_approved,
         count(*) filter (where s.target_text_draft and s.target_text_approved_at is not null
                            and coalesce(s.target_text_review->>'target_text_at_check', '') <> coalesce(s.target_text, '')) as approved_on_other_words,
         count(*) filter (where s.target_text_draft and coalesce(s.target_text_review->>'verdict', '') = 'flagged') as flagged
    from listening_pod_sentences s
   where s.pod_id = any($1::text[])
   group by s.pod_id`

const BY_SQL = `
  select pod_id, coalesce(target_text_approved_by, '(none)') as by, count(*) as n
    from listening_pod_sentences
   where pod_id = any($1::text[]) and target_text_draft and target_text_approved_at is not null
   group by 1, 2`

async function main () {
  const pods = process.argv.slice(2).filter((a) => !a.startsWith('-'))
  if (!pods.length) { console.error('usage: pod-draft-approval-census.cjs <pod_id>...'); process.exit(2) }
  const pg = await agentDb.connect()
  try {
    const { rows } = await pg.query(SQL, [pods])
    const { rows: byRows } = await pg.query(BY_SQL, [pods])
    const by = {}
    for (const r of byRows) (by[r.pod_id] ||= {})[r.by] = Number(r.n)
    for (const id of pods) {
      const r = rows.find((x) => x.pod_id === id)
      if (!r) { console.log(JSON.stringify({ pod_id: id, missing: true })); continue }
      console.log(JSON.stringify({
        pod_id: id,
        lines: Number(r.lines),
        draft: Number(r.draft),
        draft_unapproved: Number(r.draft_unapproved),
        draft_approved: Number(r.draft_approved),
        approved_on_other_words: Number(r.approved_on_other_words),
        flagged: Number(r.flagged),
        approved_by: by[id] || {},
      }))
    }
  } finally { await pg.end() }
}

main().catch((e) => { console.error('FAILED:', e.message); process.exit(1) })

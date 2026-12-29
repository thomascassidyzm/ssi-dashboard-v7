// pod.line.respell on a pod bound to its language's master text (cs #97): canon:true only, only while no other pod
// uses that master text, and the master line must move with the row. A fake client stands in for the database.

import { describe, it, expect } from 'vitest'

const { planPodOp, runPodOp } = require('./pod-edit-ops.cjs')

const COURSE = 'cym_s_for_eng'
const LINE = `${COURSE}:pod-1:SC14-S009`
const CLIP = '11111111-1111-4111-8111-111111111111'
class OpError extends Error { constructor(i, m, code) { super(m); this.code = code } }
const fail = (i, m, code) => { throw new OpError(i, m, code) }

function fakeClient({ others = [], master = 'jyst fan hyn.', triggerWorks = true } = {}) {
  const line = { id: LINE, pod_id: `${COURSE}:pod-1`, global_order: 9, target_text: 'jyst fan hyn.', target_audio_id: CLIP, canonical_lang_text: true }
  const clip = { id: CLIP, course_code: COURSE, text: 'jyst fan hyn.', voice_id: 'human_x', role: 'target1', language: 'cym_s' }
  const state = { line, clip, master }
  return {
    state,
    async query(sql, p) {
      if (sql.includes('FROM canonical_pod_target_text')) return { rows: [{ target_text: state.master }] }
      if (sql.includes('SELECT id FROM listening_pods')) return { rows: others.map(id => ({ id })) }
      if (sql.startsWith('UPDATE course_audio')) { clip.text = p[1]; return { rows: [] } }
      if (sql.startsWith('UPDATE listening_pod_sentences')) { line.target_text = p[1]; if (triggerWorks) state.master = p[1]; return { rows: [] } }
      if (sql.includes('normalize_text($2) AND language')) return { rows: [] }
      if (sql.includes('FROM course_audio')) return { rows: [{ ...clip }] }
      if (sql.includes('s.id <> $2')) return { rows: [] }
      return { rows: [{ ...line }] }
    },
  }
}
const run = (client, extra = {}) => runPodOp(client,
  planPodOp({ op: 'pod.line.respell', line_id: LINE, from: 'jyst', to: 'jesd', ...extra }, 0, COURSE, OpError), COURSE, { fail })

describe('pod.line.respell on a canon-bound pod', () => {
  it('refuses without canon:true', async () => {
    await expect(run(fakeClient())).rejects.toMatchObject({ code: 'CANON_BOUND' })
  })
  it('refuses while another pod uses the master text', async () => {
    await expect(run(fakeClient({ others: ['cym_s_for_fra:pod-1'] }), { canon: true })).rejects.toMatchObject({ code: 'CANON_SHARED' })
  })
  it('refuses when the master text differs, or does not move with the line', async () => {
    await expect(run(fakeClient({ master: 'something else' }), { canon: true })).rejects.toMatchObject({ code: 'CANON_DRIFT' })
    await expect(run(fakeClient({ triggerWorks: false }), { canon: true })).rejects.toMatchObject({ code: 'CANON_DRIFT' })
  })
  it('respells the clip, the line and the master text, keeps the link, and undoes with canon:true', async () => {
    const c = fakeClient()
    const r = await run(c, { canon: true })
    expect([c.state.clip.text, c.state.line.target_text, c.state.master]).toEqual(Array(3).fill('jesd fan hyn.'))
    expect(c.state.line.target_audio_id).toBe(CLIP)
    expect(r.undo_ops[0]).toMatchObject({ from: 'jesd', to: 'jyst', canon: true })
  })
})

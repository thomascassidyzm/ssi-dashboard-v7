// Every clip on every line in the voice approved for THAT line, not merely in some voice of the cast (cs #149).
import { describe, it, expect } from 'vitest'
import { createRequire } from 'module'
const require = createRequire(import.meta.url)
const { checkApprovedCast } = require('./check-approved-cast.cjs')

const approved = {
  voices: { target: { m: 'cartesia_man', f: 'cartesia_woman' }, known: { m: 'cartesia_tom', f: 'cartesia_charlotte' } },
  lines: { 'SC01-S001': { target: 'm', known: 'm' } },
}
const clips = {
  t: { text: 'Hoi. Kom mee.', voice_id: 'man' }, t1: { text: 'Hoi.', voice_id: 'cartesia_man' }, t2: { text: 'Kom mee.', voice_id: 'cartesia_man' },
  k: { text: 'Hi. Come along.', voice_id: 'cartesia_tom' }, k1: { text: 'Hi.', voice_id: 'cartesia_tom' }, k2: { text: 'Come along.', voice_id: 'cartesia_tom' },
  w: { text: 'Hoi. Kom mee.', voice_id: 'cartesia_woman' }, old: { text: 'Hoi.', voice_id: 'xai_femke' },
}
const good = {
  id: 'nld_for_eng:pod-1-new-voices:SC01-S001', global_order: 1, speaker: 'Jan', target_text: 'Hoi. Kom mee.', known_text: 'Hi. Come along.',
  target_audio_id: 't', known_audio_id: 'k', sentence_audio_ids: ['t1', 't2'], sentence_known_audio_ids: ['k1', 'k2'], takeg_audio_ids: null,
}
const kinds = (change, left) => checkApprovedCast({ rows: [{ ...good, ...change }], clips, approved, left }).faults.map((f) => f.kind)

describe('checkApprovedCast', () => {
  it('passes a line wholly in its approved voices', () => expect(kinds({})).toEqual([]))
  it("fails the cast's other voice on this line", () => expect(kinds({ target_audio_id: 'w' })).toEqual(['voice']))
  it('fails an old drill piece', () => expect(kinds({ takeg_audio_ids: ['old', null] })).toEqual(['voice']))
  it('fails a joined line without its sentence clips', () => expect(kinds({ sentence_audio_ids: null })).toEqual(['sentences']))
  it('fails sentence clips out of order', () => expect(kinds({ sentence_audio_ids: ['t2', 't1'] })).toEqual(['words']))
  it('fails a missing or dangling clip', () => expect([...kinds({ target_audio_id: null }), ...kinds({ known_audio_id: 'gone' })]).toEqual(['missing', 'dangling']))
  it('fails a line the plan left behind', () => expect(kinds({}, [{ g: 1, why: 'cut refused' }])).toEqual(['left']))
  it('never passes an empty pod', () => expect(checkApprovedCast({ rows: [], clips, approved: { ...approved, lines: {} } }).ok).toBe(false))
})

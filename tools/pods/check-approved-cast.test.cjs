// Every clip on every line in the voice approved for THAT line, not merely in some voice of the cast (cs #149).
import { describe, it, expect } from 'vitest'
import { createRequire } from 'module'
const require = createRequire(import.meta.url)
const { checkApprovedCast, fromAnswer, parseArgs, podSourceOf } = require('./check-approved-cast.cjs')

const approved = {
  voices: { target: { m: 'cartesia_man', f: 'cartesia_woman' }, known: { m: 'cartesia_tom', f: 'cartesia_charlotte' } },
  lines: { 'SC01-S001': { target: 'm', known: 'm' } },
}
const clips = {
  t: { text: 'Hoi. Kom mee.', voice_id: 'man' }, t1: { text: 'Hoi.', voice_id: 'cartesia_man' }, t2: { text: 'Kom mee.', voice_id: 'cartesia_man' },
  k: { text: 'Hi. Come along.', voice_id: 'cartesia_tom' }, k1: { text: 'Hi.', voice_id: 'cartesia_tom' }, k2: { text: 'Come along.', voice_id: 'cartesia_tom' },
  w: { text: 'Hoi. Kom mee.', voice_id: 'cartesia_woman' }, old: { text: 'Hoi.', voice_id: 'xai_femke' },
  blank: { text: ' ', voice_id: 'cartesia_man' }, c1: { text: 'Hoi. Kom', voice_id: 'cartesia_man' }, c2: { text: 'mee.', voice_id: 'cartesia_man' },
}
const good = {
  id: 'nld_for_eng:pod-1-new-voices:SC01-S001', global_order: 1, speaker: 'Jan', target_text: 'Hoi. Kom mee.', known_text: 'Hi. Come along.',
  target_audio_id: 't', known_audio_id: 'k', sentence_audio_ids: ['t1', 't2'], sentence_known_audio_ids: ['k1', 'k2'], takeg_audio_ids: null,
  explainer_audio_id: null, note_audio_id: null,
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
  it('fails a clip with no words, even among good ones', () => expect(kinds({ sentence_audio_ids: ['t1', 't2', 'blank'] })).toEqual(['sentences', 'words']))
  it('fails sentence clips cut in the wrong place', () => expect(kinds({ sentence_audio_ids: ['c1', 'c2'] })).toEqual(['words']))
  it('fails drill pieces out of order', () => expect(kinds({ takeg_audio_ids: ['t2', 't1'] })).toEqual(['words']))
  it('fails a line that is in the pod twice', () => expect(checkApprovedCast({ rows: [good, good], clips, approved }).faults.map((f) => f.kind)).toEqual(['cast']))
  it('fails a course the app has a drill file for', () => expect(checkApprovedCast({ rows: [good], clips, approved, drillFiles: ['x.json'] }).ok).toBe(false))
  it('refuses an approved voice that is only a prefix', () => expect(() => checkApprovedCast({ rows: [good], clips, approved: { ...approved, voices: { ...approved.voices, target: { m: 'cartesia_', f: 'x' } } } })).toThrow(/no target voice/))
  it('lists a line approved to play whole', () => {
    const r = checkApprovedCast({ rows: [{ ...good, sentence_audio_ids: null, sentence_known_audio_ids: null }], clips, approved: { ...approved, lines: { 'SC01-S001': { target: 'm', known: 'm', sentences: 1 } } } })
    expect([r.ok, r.byApproval.length]).toEqual([true, 1])
  })
  it('refuses a reading that is not live, or lacks the stored clips', () => {
    expect(() => fromAnswer({ pod_id: 'a:b', live_database: false }, 'a:b')).toThrow(/live/)
    expect(() => fromAnswer({ pod_id: 'a:b', live_database: true, scenes: [{ lines: [{ id: 'l', audio: { loaded: true } }] }] }, 'a:b')).toThrow(/not read/)
  })
  it('fails a clip in a field nothing plays', () => expect([...kinds({ explainer_audio_id: 'old' }), ...kinds({ note_audio_id: 'old' })]).toEqual(['unread', 'unread']))
  it('fails different accents, lists different punctuation', () => {
    const one = (said) => checkApprovedCast({ rows: [{ ...good, target_text: 'Å gå.', known_text: 'Go.', sentence_audio_ids: null, sentence_known_audio_ids: null }], approved,
      clips: { t: { text: said, voice_id: 'cartesia_man' }, k: { text: 'Go.', voice_id: 'cartesia_tom' } } })
    expect(one('A ga.').tally).toEqual({ words: 1 })
    expect([one('Å gå?').ok, one('Å gå?').toHear.length, one('å gå.').toHear.length]).toEqual([true, 1, 0])
  })
  it('counts the lines for each approved voice', () => expect(checkApprovedCast({ rows: [good], clips, approved }).voiceLines).toEqual({ 'target m cartesia_man': 1, 'known m cartesia_tom': 1 }))
  it("follows the app to the pod it really serves", () => {
    const src = "export function podSourceCourse(courseCode: string): string {\n  if (courseCode === 'cym_nv2_for_eng') return 'cym_n_for_eng'\n  return courseCode\n}\n"
    expect([podSourceOf(src, 'cym_nv2_for_eng'), podSourceOf(src, 'nld_for_eng')]).toEqual(['cym_n_for_eng', 'nld_for_eng'])
    expect(() => podSourceOf('export const map = {}', 'nld_for_eng')).toThrow(/cannot be told/)
  })
  it('refuses a retired pod', () => expect(() => fromAnswer({ pod_id: 'a:b', live_database: true, retired: true, scenes: [] }, 'a:b')).toThrow(/retired/))
  it('refuses a missing, misspelt or pathless flag', () => {
    for (const a of [['a.json', '--app', 'x'], ['a.json', '--lft', 'l', '--app', 'x'], ['a.json', '--left', '--app', 'x'], ['a.json', '--no-left']]) expect(() => parseArgs(a)).toThrow()
    expect(parseArgs(['a.json', '--no-left', '--app', 'x'])).toMatchObject({ approved: 'a.json', noLeft: true })
  })
})

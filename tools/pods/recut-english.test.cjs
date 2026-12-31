// The rules for cutting English pieces again on a held copy (cs #149).
import { describe, it, expect } from 'vitest'

const { englishState, englishUpdate, pieceSource, openFlagsOf } = require('./recut-english.cjs')
const { planProblems } = require('./switch-pod-clip-pointers.cjs')
const { rowState } = require('./held-run.cjs')

const NEW = 'cartesia_new'
const OLD = 'azure_old'
const words = (t) => String(t).toLowerCase().replace(/[^a-z]/g, '')
const deps = {
  sameWords: (a, b) => words(a) === words(b),
  wrongVoice: (c, v) => (!c ? { reason: 'no_whole_turn_clip' } : c.voice_id === v ? null : { reason: 'whole_turn_clip_other_voice', clip_voice: c.voice_id }),
}
const clip = (id, text, voice_id = NEW) => [id, { id, text, voice_id, s3_key: `mastered/${id}.mp3` }]
const row = {
  id: 'r1', speaker: 'Narrator', target_text: 'Ja. Nej.', known_text: 'Yes. No.', target_audio_id: 't', known_audio_id: 'w',
  sentence_audio_ids: ['t1', 't2'], sentence_known_audio_ids: ['k1', 'k2'],
}
const state = (over = {}, clips = [], kSents = ['Yes.', 'No.']) => englishState({
  row: { ...row, ...over }, kSents, castVoice: NEW, ...deps,
  clips: new Map([clip('w', 'Yes. No.'), clip('k1', 'Yes.'), clip('k2', 'No.'), ...clips]),
}).state

describe('englishState', () => {
  it('leaves a line whose pieces are already right', () => expect(state()).toBe('already_right'))
  it('recuts for one old-voice, wrong-words or missing piece', () => {
    expect(state({}, [clip('k2', 'No.', OLD)])).toBe('recut')
    expect(state({}, [clip('k2', 'Never.')])).toBe('recut')
    expect(state({ sentence_known_audio_ids: null })).toBe('recut')
  })
  it('refuses unequal counts, and a whole recording in the old voice or with other words', () => {
    expect(state({}, [], ['Yes. No.'])).toBe('refused')
    expect(state({}, [clip('w', 'Yes. No.', OLD)])).toBe('refused')
    expect(state({}, [clip('w', 'Yes. Maybe.')])).toBe('refused')
    expect(state({ sentence_audio_ids: ['t1', null] })).toBe('refused')
  })
  it('has nothing to do for a line that plays whole, unless its English is in pieces', () => {
    expect(state({ sentence_audio_ids: null, sentence_known_audio_ids: null })).toBe('not_applicable')
    expect(state({ sentence_audio_ids: null })).toBe('refused')
  })
})

describe('pieceSource', () => {
  it('shares an exact clip by id, and refuses it when flagged', () => {
    expect(pieceSource({ text: 'Yes.', exactId: 'c1' })).toEqual({ how: 'shared c1' })
    expect(pieceSource({ text: 'Yes.', exactId: 'c1', flag: 'clipped' }).refuse).toMatch(/c1 is flagged: clipped/)
  })
  it('refuses a clip that differs in punctuation, filed before or planned by this run', () => {
    expect(pieceSource({ text: 'Hello.', filed: { id: 'c2' } }).refuse).toMatch(/c2/)
    expect(pieceSource({ text: 'Hello.', planned: { text: 'Hello!', order: 11, piece: 1 } }).refuse).toMatch(/S11/)
  })
  it('shares with an earlier piece of the same run, and otherwise cuts', () => {
    expect(pieceSource({ text: 'Hello.', planned: { text: 'Hello.', order: 11, piece: 1 } })).toEqual({ how: 'shared with piece 1 of S11' })
    expect(pieceSource({ text: 'Hello.' })).toEqual({ how: 'cut' })
  })
})

describe('openFlagsOf', () => {
  it('keeps open flags only, and drops one whose clip has new sound since', () => {
    const open = openFlagsOf({
      flags: [{ audio_uuid: 'A', status: 'flagged', reason: 'hiss' }, { audio_uuid: 'B', status: 'resolved' }],
      queue: [{ audio_id: 'c', audio_revision: 1, severity: 'bad' }, { audio_id: 'd', audio_revision: 2, reason: 'tail' }],
      revisions: new Map([['c', 2], ['d', 2]]),
    })
    expect([...open]).toEqual([['a', 'hiss'], ['d', 'tail']])
  })
})

describe('englishUpdate', () => {
  const u = englishUpdate(row, ['n1', 'n2'])
  it('writes the English pieces only, and stops if the target pieces have moved', () => {
    expect(Object.keys(u.after)).toEqual(['sentence_known_audio_ids'])
    expect(rowState(row, u)).toBe('todo')
    expect(rowState({ ...row, sentence_known_audio_ids: ['n1', 'n2'] }, u)).toBe('done')
    expect(rowState({ ...row, sentence_audio_ids: ['x', 't2'] }, u)).toMatch(/sentence_audio_ids/)
  })
  it('is undone by a file undo-clips accepts', () => {
    const undo = { podId: 'tur_for_eng:pod-1-new-voices', rollbackOf: 'recut-english', rows: [{ id: u.id, before: u.after, after: u.before }] }
    expect(planProblems(undo, null, { held: true, heldOnly: true })).toEqual([])
  })
})

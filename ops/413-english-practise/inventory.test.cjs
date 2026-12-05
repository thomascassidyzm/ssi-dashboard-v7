'use strict'
const { test } = require('node:test')
const assert = require('node:assert/strict')
const { words, inventory, aggregate } = require('./inventory.cjs')
const response = () => ({ courseCode: 'test', count: 1, seeds: [{ id: 'seed', seed_number: 1,
  known_text: 'Practise, then practise.', known_audio_id: 'shared', legos: [{ id: 'lego', lego_id: 'S0001L01',
    known_text: 'Practise, then practise.', known_audio_id: 'shared', basket_phrases: [
      { id: 'p1', known_text: 'She practises; we practised and are practising.', known_audio_id: null },
      { id: 'p2', known_text: 'practice practices practiced practicing', known_audio_id: 'us' },
    ] }] }] })

test('whole words include every inflection without matching compounds or Unicode neighbours', () => {
  assert.deepEqual(words('practise practises practised practising practice practices practiced practicing'),
    ['practise', 'practises', 'practised', 'practising', 'practice', 'practices', 'practiced', 'practicing'])
  assert.deepEqual(words('malpractice impractised practising2 épractice practiseé'), [])
  assert.deepEqual(words('(PRACTISE) practising!'), ['PRACTISE', 'practising'])
})
test('distinguishes occurrences, slots, shared clip IDs, silence and US/noun spellings', () => {
  const result = inventory('test', response())
  assert.deepEqual(result.britishVerbSpellings, { slots: 3, linkedIds: 1, silentSlots: 1 })
  assert.deepEqual(result.allSpellings, { slots: 4, linkedIds: 2, silentSlots: 1 })
  assert.equal(result.forms.practise.occurrences, 4)
  assert.equal(result.forms.practise.slots, 2)
  const total = aggregate([result, { ...result, course: 'second' }])
  assert.equal(total.distinctLinkedIds, 1)
  assert.equal(total.sharedIds[0].slots.length, 4)
  assert.equal(total.sharedIds[0].exactTextConflict, false)
  result.slots[0].text = 'Changed words'
  assert.equal(aggregate([result]).sharedIds[0].exactTextConflict, true)
})
test('refuses errors, incomplete nesting, wrong courses and duplicate slots', () => {
  assert.throws(() => inventory('test', { error: 'timeout' }))
  assert.throws(() => inventory('other', response()))
  const truncated = response(); truncated.count = 2
  assert.throws(() => inventory('test', truncated))
  const missing = response(); delete missing.seeds[0].legos[0].basket_phrases
  assert.throws(() => inventory('test', missing))
  const duplicate = response(); duplicate.seeds[0].legos[0].basket_phrases.push({ id: 'p1' })
  assert.throws(() => inventory('test', duplicate))
})

const { test } = require('node:test')
const assert = require('node:assert')
const { lookupKeys } = require('./pod-piece-clips-from-copy.cjs')

test('a piece is looked up as itself and as the old "[atom] " spelling, once each', () => {
  const keys = lookupKeys(['Hoy.', 'Hoy.'])
  assert.equal(keys.length, new Set(keys).size)
  assert.ok(keys.some((k) => k.startsWith('[atom] ')) && keys.some((k) => !k.startsWith('[atom] ')))
})

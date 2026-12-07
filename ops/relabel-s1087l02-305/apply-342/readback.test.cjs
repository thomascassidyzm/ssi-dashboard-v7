'use strict';
// Offline assertions over saved Popty API responses. No network or database access.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const read = name => JSON.parse(fs.readFileSync(path.join(__dirname, name), 'utf8'));

test('S1087L02 is relabelled with its takes retained and surrounding content unchanged', () => {
  const before = read('before.json');
  const actual = read(`${process.env.RELABEL_SNAPSHOT || 'after'}.json`);
  const lego = actual.script.seeds[0].legos.find(row => row.lego_id === 'S1087L02');
  const old = before.script.seeds[0].legos.find(row => row.lego_id === 'S1087L02');
  assert.equal(lego.known_text, 'they are');
  assert.equal(lego.target_text, 'ydyn nhw');
  const debut = lego.phrases[0];
  assert.equal(debut.known_text, 'they are');
  assert.equal(debut.target_text, 'ydyn nhw');
  assert.equal(debut.target1_audio_uuid, 'acbc3d08-575f-40c9-a61a-4b6b4da18227');
  assert.equal(debut.target2_audio_uuid, '231d88aa-b880-49db-ace2-fc788d4b617e');
  assert.deepEqual(debut, { ...old.phrases[0], known_text: 'they are', target_text: 'ydyn nhw' });
  assert.deepEqual(lego.phrases.slice(1), old.phrases.slice(1));
  assert.deepEqual(actual.question, before.question);
});

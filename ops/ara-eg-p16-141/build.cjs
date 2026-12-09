#!/usr/bin/env node
// cs #141: ara_eg_for_eng P16 collisions (table d/eeb2d0e0, Kai YES 9 Dec 22:47Z): re-gloss 11 basket rows to the
// seed English. Reads a Popty GET /api/production/ara_eg_for_eng/seeds copy (no DB); a row whose live English
// differs from the table is HELD. Usage: node ops/ara-eg-p16-141/build.cjs <live.json>
'use strict'
const path = require('path'), cs = require('../../services/shared/changeset.cjs')
const live = require(path.resolve(process.argv[2]))
const T = [
  ['S0086L01U02', "it wasn't possible, sadly", "it wasn't possible, unfortunately"],
  ['S0218L01U01', 'I did not do much on Sunday', "I didn't do much on Sunday"],
  ['S0289L03U01', 'I wonder if she is going to be there this afternoon', "I wonder if she's going to be there this afternoon"],
  ['S0293L02U01', 'I have to find out where he is going to meet me', "I have to find out where he's going to meet me"],
  ['S0308L01U01', "yes, she's a friend of my mom's", "yes, she's a friend of my mother"],
  ['S0330L01U01', "no, I don't think it's really important", "no, I don't think it's very important"],
  ['S0340L01U01', "yes, I'm sure he'll be okay", "yes, I'm sure he's going to be okay"],
  ['S0483L02B04', "this life isn't simple but it's not meant to be simple", "life isn't easy but it's not meant to be easy"],
  ['S0490L02B03', "then I'll never trust anyone ever again", 'then I will never trust anyone ever again'],
  ['S0496L03B03', "I'm not planning to lose when it actually matters", "I'm not planning to lose when it really matters"],
  ['S0540L01B03', "I don't mind if you leave minus the car", "I don't mind if you want to leave without the car"],
]
const rows = {}
for (const s of live.seeds) for (const l of s.legos || []) for (const p of l.basket_phrases || []) rows[p.id] = p
const ops = [], held = []
for (const [id, was, now] of T) {
  const p = rows['ara_eg_for_eng:' + id]
  if (!p || p.known_text !== was) { held.push({ id, live: p ? p.known_text : null, expected: was }); continue }
  ops.push(cs.op('phrase.update', { phrase_id: p.id, set: { known_text: now }, expect: { known_text: was } }))
}
cs.write(path.join(__dirname, 'regloss.changeset.jsonl'), { course: 'ara_eg_for_eng', job: '#141 (P16 table d/eeb2d0e0)', why: 'P16: basket row re-glossed to seed English (Kai YES 9 Dec 22:47Z)', computed_from: 'Popty seeds API ' + new Date().toISOString(), kai_go: true }, ops)
console.log(JSON.stringify({ ops: ops.length, held }))
